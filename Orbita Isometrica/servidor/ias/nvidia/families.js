/** The families of models, which is what gives a robot its colour. Shared by the server and the page. */
const FAMILIES = [
  ['nemotron', /nemotron/i], ['glm', /glm/i], ['kimi', /kimi/i], ['minimax', /minimax/i], ['qwen', /qwen/i],
  ['step', /stepfun|(^|\/)step\b/i], ['laguna', /laguna/i], ['inkling', /inkling/i],
]
const SPELLED = { glm: 'GLM', minimax: 'MiniMax', gpt: 'GPT', oss: 'OSS', vl: 'VL', xs: 'XS' }
/** Sizes and the like at the end of an id: 550b, a55b, e4b */
const NOT_A_NAME = /^([ae]?\d+(\.\d+)?b|reasoning|instruct)$/i

/**
 * What a robot is called: 'z-ai/glm-5.3-flash' -> 'GLM 5.3 Flash'.
 * @param {string} model
 */
export function modelName(model) {
  const words = model.slice(model.lastIndexOf('/') + 1).split(/[-_]/).filter(word => word && !NOT_A_NAME.test(word))
  return words.map(word => SPELLED[word.toLowerCase()] ?? word[0].toUpperCase() + word.slice(1)).join(' ') || model
}

export const FAMILY_NAMES = Object.freeze([...FAMILIES.map(([name]) => name), 'other'])

/** @param {string | null | undefined} model its id or its name @returns {string} one of FAMILY_NAMES */
export const familyOf = model => FAMILIES.find(([, re]) => re.test(model ?? ''))?.[0] ?? 'other'
