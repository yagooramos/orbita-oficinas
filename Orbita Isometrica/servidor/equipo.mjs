// Qué hace cada agente: su IA, su carpeta, su conversación y lo que está esperando.
import { randomUUID } from 'node:crypto'
import { mkdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { buscar, describir, todas, validarPropia } from './ias.mjs'

export class Aviso extends Error {}
export const idValido = (id) => typeof id === 'string' && /^[\w-]{1,60}$/.test(id)
const LARGO = 20000

export function crearEquipo({ datos, cambio = () => {}, habitual = join(homedir(), 'Orbita') }) {
  const guardado = datos.leer('equipo.json', { agentes: {}, propias: [] })
  const agentes = guardado.agentes ?? {}
  let propias = guardado.propias ?? []
  let actividad = datos.leer('actividad.json', [])
  let ias = todas(propias).map(describir)
  const charlas = new Map()
  const vivos = new Map()
  const guardar = () => datos.escribir('equipo.json', { agentes, propias })
  const archivo = (id) => 'conversaciones/' + id + '.json'
  const charla = (id) => {
    if (!charlas.has(id)) charlas.set(id, datos.leer(archivo(id), []))
    return charlas.get(id)
  }
  function decir(id, de, texto) {
    const lista = charla(id)
    lista.push({ id: randomUUID(), de, texto: String(texto).slice(0, 200000), hora: Date.now() })
    if (lista.length > 600) lista.splice(0, lista.length - 600)
    datos.escribir(archivo(id), lista)
    cambio()
  }
  function anotar(id, texto, estado) {
    actividad = [{ id: randomUUID(), agente: id, texto, estado, hora: Date.now() }, ...actividad].slice(0, 200)
    datos.escribir('actividad.json', actividad)
    cambio()
  }
  // La vez anterior la oficina se cerró con trabajo a medias.
  for (const [id, a] of Object.entries(agentes))
    if (a.pendiente) {
      delete a.pendiente
      decir(id, 'error', 'La oficina se cerró antes de que terminara esta tarea. Escríbeme «sigue» para retomarla.')
      anotar(id, 'Se quedó a medias al cerrar la oficina', 'idle')
    }
  guardar()

  function carpetaBuena(texto) {
    if (typeof texto !== 'string' || !isAbsolute(texto.trim())) throw new Aviso('Elige una carpeta con su ruta completa.')
    let ruta = resolve(texto.trim())
    if (ruta === habitual) mkdirSync(ruta, { recursive: true })
    try {
      ruta = realpathSync(ruta)
      if (!statSync(ruta).isDirectory()) throw 0
    } catch {
      throw new Aviso('Esa carpeta no existe.')
    }
    // Ni el disco entero ni la carpeta personal, ni donde Órbita guarda lo suyo.
    const casa = realpathSync(homedir()),
      propia = realpathSync(datos.raiz)
    const dentro = (hijo, padre) => {
      const r = relative(padre, hijo)
      return !r.startsWith('..') && !isAbsolute(r)
    }
    if (dirname(ruta) === ruta || dentro(casa, ruta) || dentro(propia, ruta) || dentro(ruta, propia))
      throw new Aviso('Es una carpeta demasiado amplia. Elige una de un proyecto concreto.')
    return ruta
  }
  function vivoDe(id) {
    const v = vivos.get(id)
    if (!v) throw new Aviso('Ese agente no está trabajando.')
    return v
  }

  return {
    habitual,
    estado: () => ({
      habitual,
      ias,
      actividad,
      agentes: Object.fromEntries(
        Object.entries(agentes).map(([id, a]) => {
          const v = vivos.get(id)
          return [
            id,
            {
              ia: a.ia,
              carpeta: a.carpeta,
              permiso: a.permiso,
              estado: !v ? 'idle' : v.permisos.length ? 'waiting' : 'working',
              tarea: v ? (v.permisos[0]?.titulo ?? v.tarea) : (a.ultimo ?? ''),
              permisos: v?.permisos ?? [],
              mensajes: charla(id).length ? charla(id).at(-1).id : '',
            },
          ]
        }),
      ),
    }),
    charla,
    configurar(id, { ia, carpeta, permiso } = {}) {
      if (vivos.has(id)) throw new Aviso('Espera a que termine o detenlo antes de cambiarlo.')
      if (!ias.some((x) => x.id === ia)) throw new Aviso('Elige una IA.')
      if (permiso !== 'leer' && permiso !== 'editar') throw new Aviso('Elige qué puede hacer.')
      const nueva = carpetaBuena(carpeta)
      const antes = agentes[id]
      // Cada IA y cada carpeta tienen su propia memoria.
      const misma = antes?.ia === ia && antes?.carpeta === nueva
      agentes[id] = { ia, carpeta: nueva, permiso, ...(misma ? { sesion: antes.sesion, ultimo: antes.ultimo } : {}) }
      guardar()
      if (antes && !misma) decir(id, 'aviso', 'Cambió de IA o de carpeta: no recuerda lo anterior.')
      cambio()
    },
    mandar(id, { texto, nombre, rol } = {}) {
      const a = agentes[id]
      if (!a) throw new Aviso('Primero elige su IA y su carpeta.')
      if (vivos.has(id)) throw new Aviso('Todavía está con la tarea anterior.')
      if (typeof texto !== 'string' || !texto.trim()) throw new Aviso('Escribe una tarea.')
      if (texto.length > LARGO) throw new Aviso('La tarea es demasiado larga. Guárdala en un archivo de su carpeta y pídele que lo lea.')
      const ia = todas(propias).find((x) => x.id === a.ia)
      if (!ia) throw new Aviso('Esa IA ya no está en la lista. Elige otra.')
      const programa = buscar(ia.programa)
      if (!programa) throw new Aviso(ia.nombre + ' no está instalado. ' + ia.instalar)
      const carpeta = carpetaBuena(a.carpeta)
      const historial = charla(id).filter((m) => m.de === 'tu' || m.de === 'agente').slice(-12)
      const una = (t, n) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
      const presentacion = `Te llamas ${una(nombre, 22) || 'Agente'} y trabajas en la oficina Órbita. Tu papel: ${una(rol, 50) || 'Asistente'}. Responde en el idioma de la persona, con claridad y sin rodeos.`
      const vivo = { tarea: 'Pensando', permisos: [], parado: false, proceso: null }
      vivos.set(id, vivo)
      a.pendiente = true
      guardar()
      decir(id, 'tu', texto.trim())
      anotar(id, 'Empezó: ' + una(texto, 90), 'working')
      const avisar = (ev) => {
        if (vivos.get(id) !== vivo) return
        if (ev.tipo === 'sesion') {
          a.sesion = ev.id
          guardar()
        } else if (ev.tipo === 'texto') decir(id, 'agente', ev.texto)
        else if (ev.tipo === 'paso') {
          vivo.tarea = ev.texto
          decir(id, 'paso', ev.texto)
        } else if (ev.tipo === 'permiso') {
          if (vivo.parado) return vivo.proceso.responder(ev.id, false)
          vivo.permisos.push({ id: ev.id, titulo: ev.titulo, detalle: ev.detalle })
          anotar(id, 'Pide permiso: ' + ev.titulo, 'waiting')
        } else if (ev.tipo === 'permiso-fuera') {
          vivo.permisos = vivo.permisos.filter((p) => p.id !== ev.id)
          cambio()
        } else if (ev.tipo === 'fin') {
          vivos.delete(id)
          delete a.pendiente
          let final = 'Terminó su tarea'
          if (vivo.parado) final = 'Detenido'
          else if (ev.error) {
            final = 'No pudo terminar'
            if (a.sesion && /no conversation found|no rollout found|thread not found|session not found/i.test(ev.error)) {
              delete a.sesion
              ev.error = ia.nombre + ' ya no guarda la conversación anterior. Repite la tarea y empezará de nuevo.'
            }
            decir(id, 'error', ev.error)
          }
          a.ultimo = final
          guardar()
          if (vivo.parado) decir(id, 'aviso', 'Tarea detenida.')
          anotar(id, final, 'idle')
        }
      }
      try {
        vivo.proceso = ia.iniciar({ programa, texto: texto.trim(), sesion: a.sesion, historial, carpeta, permiso: a.permiso, presentacion }, avisar)
      } catch (e) {
        avisar({ tipo: 'fin', error: 'No se ha podido abrir: ' + e.message })
      }
    },
    responder(id, permisoId, permitir) {
      const v = vivoDe(id)
      const p = v.permisos.find((x) => x.id === permisoId)
      if (!p) throw new Aviso('Esa pregunta ya no está pendiente.')
      v.permisos = v.permisos.filter((x) => x !== p)
      v.proceso.responder(permisoId, permitir === true)
      decir(id, 'aviso', (permitir === true ? 'Permitido: ' : 'Denegado: ') + p.titulo)
    },
    parar(id) {
      const v = vivoDe(id)
      v.parado = true
      for (const p of v.permisos) v.proceso.responder(p.id, false)
      v.permisos = []
      v.tarea = 'Deteniéndose'
      v.proceso.parar()
      cambio()
    },
    nueva(id) {
      if (vivos.has(id)) throw new Aviso('Espera a que termine o detenlo antes.')
      if (agentes[id]) {
        delete agentes[id].sesion
        delete agentes[id].ultimo
      }
      datos.apartar(archivo(id))
      charlas.set(id, [])
      guardar()
      cambio()
    },
    /** Quien ya no está en la sala no puede seguir trabajando sin que nadie lo vea. */
    presentes(ids) {
      for (const id of [...vivos.keys()]) if (!ids.includes(id) && !vivos.get(id).parado) this.parar(id)
    },
    guardarPropia(datosIa) {
      let nueva
      try {
        nueva = validarPropia(datosIa)
      } catch (e) {
        throw new Aviso(e.message)
      }
      const i = propias.findIndex((p) => p.id === nueva.id)
      if (i < 0 && propias.length >= 20) throw new Aviso('Ya hay 20 IAs propias. Quita alguna.')
      propias = i < 0 ? [...propias, nueva] : propias.map((p, j) => (j === i ? nueva : p))
      guardar()
      this.revisar()
      return nueva.id
    },
    quitarPropia(id) {
      propias = propias.filter((p) => p.id !== id)
      guardar()
      this.revisar()
    },
    revisar() {
      ias = todas(propias).map(describir)
      cambio()
    },
    cerrar() {
      for (const v of vivos.values()) v.proceso?.matar()
    },
  }
}
