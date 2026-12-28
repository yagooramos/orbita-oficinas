/**
 * Which models answer today. NVIDIA lists some that do not: this account may
 * not have them, or they take the request and never say a word. Each one gets
 * the smallest question there is, all at once.
 */
import { streamChat } from './api.js'

/** One that works answers in a second or two; one that loads may need more, and gets its chance when it is hired. */
const ENOUGH_MS = 10_000

async function askOne(model, { key, baseUrl, ms }) {
  try {
    for await (const _event of streamChat({ key, model, messages: [{ role: 'user', content: 'Hi' }], maxTokens: 8, silenceMs: ms, baseUrl })) return 'answers'
    return 'answers'
  } catch (err) {
    return err.code
  }
}

/**
 * @param {{ key: string, models: ReturnType<import('./models.js').createModels>, baseUrl?: string, ms?: number }} options
 * @returns {Promise<'ok' | 'login' | 'network'>} what it says of the key
 */
export async function checkModels({ key, models, baseUrl, ms = ENOUGH_MS }) {
  const said = await Promise.all(models.list().map(async ({ value: id }) => [id, await askOne(id, { key, baseUrl, ms })]))
  const all = said.map(([, answer]) => answer)
  if (!all.includes('answers')) {
    // One model refused is that model's business; every one, the key's
    if (all.includes('login')) return 'login'
    if (all.every(answer => answer === 'network')) return 'network'
  }
  for (const [id, answer] of said) {
    if (answer === 'answers') models.answered(id)
    else if (answer === 'model') models.gone(id)
    else if (answer === 'silent' || answer === 'login') models.silent(id)
  }
  return 'ok'
}
