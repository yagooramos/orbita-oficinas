export type ModelFamily = 'nemotron' | 'glm' | 'kimi' | 'minimax' | 'qwen' | 'step' | 'laguna' | 'inkling' | 'other'
export const FAMILY_NAMES: readonly ModelFamily[]
export function familyOf(model: string | null | undefined): ModelFamily
export function modelName(model: string): string
