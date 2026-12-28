/**
 * /office/nvidia: whether there is a key, saving and forgetting it, and the
 * models to choose from. The key comes in and never goes out.
 */
import { listModels } from './api.js'
import { checkModels } from './check.js'

/**
 * @param {import('express').Express} app
 * @param {{
 *   requireUi: Function,
 *   keys: ReturnType<import('./key.js').createKeyStore>,
 *   models: ReturnType<import('./models.js').createModels>,
 *   baseUrl?: string, checkMs?: number,
 * }} deps
 */
export function mountNvidia(app, { requireUi, keys, models, baseUrl, checkMs }) {
  const state = () => ({ hasKey: !!keys.get(), models: models.list(), firstModel: models.first() })

  app.get('/office/nvidia', requireUi, (_req, res) => { res.json(state()) })

  app.post('/office/nvidia/key', requireUi, async (req, res) => {
    const key = keys.clean(req.body?.key)
    if (!key) return res.status(400).json({ error: 'bad-key' })
    await listModels({ key, baseUrl }).then(models.learn, () => { /* the catalog is enough */ })
    // Busy, or a model that is gone: nothing against the key
    const verdict = await checkModels({ key, models, baseUrl, ...(checkMs ? { ms: checkMs } : {}) })
    if (verdict === 'login') return res.status(400).json({ error: 'key-refused' })
    if (verdict === 'network') return res.status(502).json({ error: 'no-network' })
    try {
      keys.set(key)
    } catch (err) {
      console.error(`[nvidia] the key could not be saved (${err.code ?? err.name})`)
      return res.status(500).json({ error: 'not-saved' })
    }
    res.json(state())
  })

  app.delete('/office/nvidia/key', requireUi, (_req, res) => {
    keys.forget()
    res.json(state())
  })
}
