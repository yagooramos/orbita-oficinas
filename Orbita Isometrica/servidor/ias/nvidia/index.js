// Los modelos de NVIDIA, con la clave de la persona. Las herramientas, los permisos y la memoria son de la oficina.
import { copyFileSync, constants, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHistory } from '../historial.mjs'
import { listModels } from './api.js'
import { checkModels } from './check.js'
import { createEngine } from './engine.js'
import { createKeyStore } from './key.js'
import { createModels } from './models.js'
import { createQueue } from './queue.js'

/** Otra dirección para la API, para las pruebas: en este ordenador o con https. */
function direccion(texto) {
  if (!texto) return undefined
  const { protocol, hostname } = new URL(texto)
  if (protocol !== 'https:' && hostname !== '127.0.0.1') throw new Error('ORBITA_NVIDIA_URL debe usar https')
  return texto.replace(/\/$/, '')
}

export function crearNvidia({ raiz, env = process.env, anterior = join(homedir(), '.oficina-nvidia') }) {
  const baseUrl = direccion(env.ORBITA_NVIDIA_URL)
  const claves = createKeyStore({ file: join(raiz, 'nvidia.key') })
  const modelos = createModels()
  const dir = join(raiz, 'conversaciones', 'nvidia')
  const historia = createHistory({ dir })
  const porMinuto = Number(env.ORBITA_NVIDIA_POR_MINUTO)
  const { query } = createEngine({
    getKey: claves.get, history: historia, baseUrl,
    queue: createQueue(porMinuto > 0 ? { perMinute: porMinuto } : {}),
    modelInfo: modelos.info, models: modelos.list, onModelGone: modelos.gone, onModelSilent: modelos.silent, onModelAnswered: modelos.answered,
    forbidden: [raiz],
  })
  /** Comprueba una clave y, de paso, qué modelos contestan hoy. */
  async function comprobar(key) {
    await listModels({ key, baseUrl }).then(modelos.learn, () => {})
    return checkModels({ key, models: modelos, baseUrl })
  }
  async function guardarClave(texto) {
    const key = claves.clean(texto)
    if (!key) throw new Error('Eso no parece una clave de NVIDIA. Cópiala entera: suele empezar por nvapi-.')
    const dice = await comprobar(key)
    if (dice === 'login') throw new Error('NVIDIA no acepta esa clave. Comprueba que esté entera y que no haya caducado.')
    if (dice === 'network') throw new Error('No se puede llegar a NVIDIA para comprobar la clave. Revisa la conexión y vuelve a intentarlo.')
    claves.set(key)
  }
  const claveAnterior = join(anterior, 'nvidia.key')
  return {
    query, historia, modelos, guardarClave,
    hayClave: () => !!claves.get(),
    olvidarClave: () => claves.forget(),
    /** ¿Hay una clave guardada por la Oficina NVIDIA de antes? */
    hayAnterior: () => !claves.get() && existsSync(claveAnterior),
    /** Trae la clave y las conversaciones de la Oficina NVIDIA. Allí se quedan como estaban. */
    async traerAnterior() {
      await guardarClave(readFileSync(claveAnterior, 'utf8'))
      const origen = join(anterior, 'conversaciones')
      if (!existsSync(origen)) return
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      for (const n of readdirSync(origen).filter((n) => /^[\w-]{1,80}\.jsonl$/.test(n)))
        try {
          copyFileSync(join(origen, n), join(dir, n), constants.COPYFILE_EXCL)
        } catch (e) {
          if (e.code !== 'EEXIST') throw e
        }
    },
    revisar: async () => void (claves.get() && (await comprobar(claves.get()))),
  }
}
