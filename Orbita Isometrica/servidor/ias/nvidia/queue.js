/**
 * Whose turn it is to ask NVIDIA. Every robot shares one key and so one limit:
 * a request waits here for its turn instead of failing, first come first
 * served, and a model that NVIDIA told to wait holds up only its own.
 */
import { ApiError } from './api.js'

const MINUTE = 60_000

/** @param {{ perMinute?: number, now?: () => number }} [options] */
export function createQueue({ perMinute = 40, now = Date.now } = {}) {
  /** When each request of the last minute left. */
  let sent = []
  let waiting = []
  /** model -> until when it rests */
  const paused = new Map()
  let timer = null

  function serve() {
    clearTimeout(timer)
    timer = null
    const time = now()
    sent = sent.filter(at => at > time - MINUTE)
    for (const [model, until] of paused) if (until <= time) paused.delete(model)
    for (const turn of [...waiting]) {
      if (sent.length >= perMinute) break
      if (paused.has(turn.model)) continue
      sent.push(time)
      turn.go()
    }
    if (!waiting.length) return
    const next = [...(sent.length >= perMinute ? [sent[0] + MINUTE] : []), ...paused.values()]
    timer = setTimeout(serve, Math.max(10, Math.min(...next) - time))
  }

  return {
    /**
     * Resolves when it is this request's turn; `onWait` is called if that is not now.
     * @param {string} model
     * @param {{ signal?: AbortSignal, onWait?: () => void }} [options]
     */
    take(model, { signal, onWait } = {}) {
      return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(new ApiError('aborted'))
        const leave = () => {
          waiting = waiting.filter(t => t !== turn)
          signal?.removeEventListener('abort', giveUp)
        }
        const giveUp = () => { leave(); reject(new ApiError('aborted')) }
        const turn = { model, go: () => { leave(); resolve() } }
        waiting.push(turn)
        signal?.addEventListener('abort', giveUp, { once: true })
        serve()
        if (waiting.includes(turn)) onWait?.()
      })
    },
    /** NVIDIA said no for now: this model's requests rest for a while. */
    pause(model, ms) {
      paused.set(model, Math.max(paused.get(model) ?? 0, now() + ms))
      if (waiting.length) serve()
    },
  }
}
