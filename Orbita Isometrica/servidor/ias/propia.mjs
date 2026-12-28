// Cualquier otra IA: su comando recibe la tarea donde ponga {tarea} o, si no lo pone, por la entrada.
import { randomUUID } from 'node:crypto'
import { ejecutar, porTurnos } from './por-turnos.mjs'
import { buscar, corto, limpio, partes } from './programas.mjs'

export function validarPropia({ id, nombre, comando } = {}) {
  if (typeof nombre !== 'string' || !nombre.trim() || nombre.length > 24) throw new Error('Pon un nombre de hasta 24 letras.')
  if (typeof comando !== 'string' || !comando.trim() || comando.length > 500) throw new Error('Escribe el comando que abre esa IA.')
  if (/[\r\n\0]/.test(comando) || !partes(comando)[0]) throw new Error('El comando debe ir en una sola línea.')
  const limpioId = /^propia-[\w-]{1,40}$/.test(id ?? '') ? id : 'propia-' + randomUUID().slice(0, 8)
  return { id: limpioId, nombre: nombre.trim(), comando: comando.trim() }
}

const dicho = ({ message: { content } }) =>
  typeof content === 'string' ? content : content.filter((b) => b.type === 'text').map((b) => b.text).join('\n')

export const crearPropia = ({ nombre, comando }, historia) =>
  porTurnos({
    historia,
    async turno({ texto, entradas, cwd, env, senal, decir }) {
      const [archivo, ...argumentos] = partes(comando)
      const programa = buscar(archivo)
      if (!programa) throw new Error(`No encuentro el programa de ${nombre}. Comprueba que se abre desde una terminal.`)
      // Estos comandos no recuerdan nada: se les cuenta lo último que se habló.
      const antes = entradas
        .map((m) => [m.type === 'user' ? 'Persona: ' : 'Tú: ', dicho(m)])
        .filter(([, t]) => t)
        .map((p) => p.join(''))
        .join('\n\n')
        .slice(-8000)
      const peticion = antes ? `Conversación anterior:\n${antes}\n\nMensaje nuevo:\n${texto}` : texto
      const enComando = argumentos.some((a) => a.includes('{tarea}'))
      let salida = ''
      const { codigo, errores } = await ejecutar(
        programa,
        argumentos.map((a) => a.replaceAll('{tarea}', () => peticion)),
        { cwd, env, senal, entrada: enComando ? '' : peticion, texto: (t) => (salida = (salida + t).slice(-200000)) },
      )
      const respuesta = limpio(salida).trim()
      if (respuesta) decir(respuesta)
      if (senal.aborted) return
      if (codigo) throw new Error(corto(errores || `Se cerró con el código ${codigo}.`, 600))
      if (!respuesta) throw new Error('Terminó sin responder nada.')
    },
  })
