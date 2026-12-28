/** Everything of NVIDIA's, put together for the server. */
import { join } from 'node:path'
import { listModels } from './api.js'
import { checkModels } from './check.js'
import { createEngine } from './engine.js'
import { createHistory } from './history.js'
import { createKeyStore } from './key.js'
import { createModels } from './models.js'
import { createQueue } from './queue.js'

/** Another address for the API, for the tests: on this computer, or behind https. */
function addressFrom(text) {
  if (!text) return undefined
  const { protocol, hostname } = new URL(text)
  if (protocol !== 'https:' && hostname !== '127.0.0.1') throw new Error('OFICINA_NVIDIA_API_URL must use https')
  return text.replace(/\/$/, '')
}

/** @param {{ home: string, env?: NodeJS.ProcessEnv }} options `home`: the office's own folder */
export function createNvidia({ home, env = process.env }) {
  const baseUrl = addressFrom(env.OFICINA_NVIDIA_API_URL)
  const keys = createKeyStore({ file: join(home, 'nvidia.key') })
  const models = createModels()
  const history = createHistory({ dir: join(home, 'conversaciones') })
  const perMinute = Number(env.OFICINA_NVIDIA_POR_MINUTO)
  const { query } = createEngine({
    getKey: keys.get, history, baseUrl,
    queue: createQueue(perMinute > 0 ? { perMinute } : {}),
    modelInfo: models.info, models: models.list, onModelGone: models.gone, onModelSilent: models.silent, onModelAnswered: models.answered,
    forbidden: [home],
  })
  return {
    keys, models, baseUrl,
    /** The four things the office uses of the Agent SDK. */
    sdk: { query, listSessions: history.listSessions, getSessionInfo: history.getSessionInfo, getSessionMessages: history.getSessionMessages },
    /** What the API has and who answers today, for a key saved some other day. */
    async refresh() {
      const key = keys.get()
      if (!key) return
      await listModels({ key, baseUrl }).then(models.learn, () => { /* the catalog is enough */ })
      await checkModels({ key, models, baseUrl })
    },
  }
}
