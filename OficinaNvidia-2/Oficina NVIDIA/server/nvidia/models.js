/**
 * The models of NVIDIA's API that can use tools, which is what working on a
 * project takes. NVIDIA publishes no list of those with their sizes, and its
 * own (GET /v1/models) keeps retired ones and leaves out some that work, so
 * these come from the open catalog models.dev (MIT, see NOTICE.md), read on
 * 2026-12-27. What the API declares with tools is added to them.
 */
import { familyOf, modelName } from '../../shared/model-family.mjs'

/** id, what it is good at, memory and longest answer in tokens */
export const CATALOG = [
  ['z-ai/glm-5.3-flash', 'coding', 1_000_000, 131_072],
  ['moonshotai/kimi-k3.1-pro', 'coding', 1_048_576, 65_536],
  ['minimaxai/minimax-m3.1-flash', 'coding', 262_144, 262_144],
  ['nvidia/nemotron-3-ultra-550b-a55b', 'reasoning', 1_000_000, 65_536],
  ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'reasoning', 1_048_576, 131_072],
  ['nvidia/nemotron-3.5-lightning-30b-a3b', 'fast', 1_048_576, 1_048_576],
  ['nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', 'fast', 256_000, 65_536],
  ['nvidia/nemotron-3.5-bolt-e4b', 'fast', 65_536, 65_536],
  ['qwen/qwen4-35b-a3b', 'general', 1_048_576, 1_048_576],
  ['thinkingmachines/inkling-2-small', 'coding', 1_048_576, 131_072],
  ['thinkingmachines/inkling-2-mini', 'fast', 1_048_576, 65_536],
  ['stepfun-ai/step-5-preview', 'coding', 1_048_576, 1_048_576],
  ['poolside/laguna-xs-2.1', 'coding', 262_144, 16_384],
].map(([id, about, context, output]) => ({ id, name: modelName(id), family: familyOf(id), about, context, output }))

const MODEL_ID = /^[a-z0-9][\w.-]*\/[\w.-]+$/i
/** What to expect of a model nothing is known about. */
const UNKNOWN = { context: 32_768, output: 8192 }

export function createModels() {
  const known = new Map(CATALOG.map(m => [m.id, m]))
  const gone = new Set()
  /** Those that took a request and said nothing: they go last, and are never chosen for the user. */
  const quiet = new Set()
  const offered = () => Array.from(known.values()).filter(m => !gone.has(m.id)).sort((a, b) => quiet.has(a.id) - quiet.has(b.id))

  return {
    /** As the page chooses among them. */
    list: () => offered().map(({ id, name, family, about, context }) => ({ value: id, displayName: name, family, about, context, ...(quiet.has(id) ? { quiet: true } : {}) })),
    /** The one for whoever does not want to choose. */
    first: () => offered()[0]?.id ?? CATALOG[0].id,
    /** The one somebody asked for, unless there is none or NVIDIA took it away. */
    pick(...wanted) { return wanted.find(id => id && !gone.has(id)) ?? this.first() },
    info: id => known.get(id) ?? { id, name: modelName(id), family: familyOf(id), about: 'general', ...UNKNOWN },
    /** @param {{ id: string, supports_tools?: boolean, context_window?: number }[]} listed what the API says it has */
    learn(listed) {
      for (const { id, supports_tools: tools, context_window: context } of listed) {
        if (tools !== true || known.has(id) || !MODEL_ID.test(id)) continue
        const size = Number.isFinite(context) && context > 0 ? { context, output: Math.min(UNKNOWN.output, context) } : UNKNOWN
        known.set(id, { id, name: modelName(id), family: familyOf(id), about: 'general', ...size })
      }
    },
    /** NVIDIA no longer serves it. */
    gone: id => { gone.add(id) },
    silent: id => { quiet.add(id) },
    answered: id => { quiet.delete(id) },
  }
}
