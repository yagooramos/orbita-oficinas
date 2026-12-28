// Gráficos originales de ambas oficinas. Cada colección incluye su licencia y sus créditos.
// Escenario de 960 × 640, personajes de 52 × 56 y archivos PNG a escala 3×.
export type Origin = 'claude' | 'nvidia'
export type Facing = 'front-left' | 'front-right'

export const rooms: Record<Origin, { day: string; night: string }> = {
  claude: { day: './art/claude/rooms/office-day.png', night: './art/claude/rooms/office-night.png' },
  nvidia: { day: './art/nvidia/rooms/office-day.png', night: './art/nvidia/rooms/office-night.png' },
}

export const consoles: Record<Origin, string> = {
  claude: './art/claude/sprites/station/console.png',
  nvidia: './art/nvidia/sprites/station/console.png',
}

export const characters: Record<string, { label: string; left: string; right: string }> = {
  'claude/builder': {
    label: 'Constructor',
    left: './art/claude/sprites/characters/builder-front-left.png',
    right: './art/claude/sprites/characters/builder-front-right.png',
  },
  'claude/captain': {
    label: 'Capitán',
    left: './art/claude/sprites/characters/captain-front-left.png',
    right: './art/claude/sprites/characters/captain-front-right.png',
  },
  'claude/claude': {
    label: 'Claude',
    left: './art/claude/sprites/characters/claude-front-left.png',
    right: './art/claude/sprites/characters/claude-front-right.png',
  },
  'claude/datakeeper': {
    label: 'Archivista',
    left: './art/claude/sprites/characters/datakeeper-front-left.png',
    right: './art/claude/sprites/characters/datakeeper-front-right.png',
  },
  'claude/debugger': {
    label: 'Depurador',
    left: './art/claude/sprites/characters/debugger-front-left.png',
    right: './art/claude/sprites/characters/debugger-front-right.png',
  },
  'claude/designer': {
    label: 'Diseñador',
    left: './art/claude/sprites/characters/designer-front-left.png',
    right: './art/claude/sprites/characters/designer-front-right.png',
  },
  'claude/explorer': {
    label: 'Explorador',
    left: './art/claude/sprites/characters/explorer-front-left.png',
    right: './art/claude/sprites/characters/explorer-front-right.png',
  },
  'claude/guard': {
    label: 'Guardián',
    left: './art/claude/sprites/characters/guard-front-left.png',
    right: './art/claude/sprites/characters/guard-front-right.png',
  },
  'claude/operator': {
    label: 'Operador',
    left: './art/claude/sprites/characters/operator-front-left.png',
    right: './art/claude/sprites/characters/operator-front-right.png',
  },
  'claude/reviewer': {
    label: 'Revisor',
    left: './art/claude/sprites/characters/reviewer-front-left.png',
    right: './art/claude/sprites/characters/reviewer-front-right.png',
  },
  'claude/tester': {
    label: 'Probador',
    left: './art/claude/sprites/characters/tester-front-left.png',
    right: './art/claude/sprites/characters/tester-front-right.png',
  },
  'claude/worker': {
    label: 'Técnico',
    left: './art/claude/sprites/characters/worker-front-left.png',
    right: './art/claude/sprites/characters/worker-front-right.png',
  },
  'nvidia/captain': {
    label: 'Comandante',
    left: './art/nvidia/sprites/characters/captain-front-left.png',
    right: './art/nvidia/sprites/characters/captain-front-right.png',
  },
  'nvidia/glm': {
    label: 'GLM',
    left: './art/nvidia/sprites/characters/glm-front-left.png',
    right: './art/nvidia/sprites/characters/glm-front-right.png',
  },
  'nvidia/glm-helper': {
    label: 'GLM mini',
    left: './art/nvidia/sprites/characters/glm-helper-front-left.png',
    right: './art/nvidia/sprites/characters/glm-helper-front-right.png',
  },
  'nvidia/inkling': {
    label: 'Inkling',
    left: './art/nvidia/sprites/characters/inkling-front-left.png',
    right: './art/nvidia/sprites/characters/inkling-front-right.png',
  },
  'nvidia/inkling-helper': {
    label: 'Inkling mini',
    left: './art/nvidia/sprites/characters/inkling-helper-front-left.png',
    right: './art/nvidia/sprites/characters/inkling-helper-front-right.png',
  },
  'nvidia/kimi': {
    label: 'Kimi',
    left: './art/nvidia/sprites/characters/kimi-front-left.png',
    right: './art/nvidia/sprites/characters/kimi-front-right.png',
  },
  'nvidia/kimi-helper': {
    label: 'Kimi mini',
    left: './art/nvidia/sprites/characters/kimi-helper-front-left.png',
    right: './art/nvidia/sprites/characters/kimi-helper-front-right.png',
  },
  'nvidia/laguna': {
    label: 'Laguna',
    left: './art/nvidia/sprites/characters/laguna-front-left.png',
    right: './art/nvidia/sprites/characters/laguna-front-right.png',
  },
  'nvidia/laguna-helper': {
    label: 'Laguna mini',
    left: './art/nvidia/sprites/characters/laguna-helper-front-left.png',
    right: './art/nvidia/sprites/characters/laguna-helper-front-right.png',
  },
  'nvidia/minimax': {
    label: 'MiniMax',
    left: './art/nvidia/sprites/characters/minimax-front-left.png',
    right: './art/nvidia/sprites/characters/minimax-front-right.png',
  },
  'nvidia/minimax-helper': {
    label: 'MiniMax mini',
    left: './art/nvidia/sprites/characters/minimax-helper-front-left.png',
    right: './art/nvidia/sprites/characters/minimax-helper-front-right.png',
  },
  'nvidia/nemotron': {
    label: 'Nemotron',
    left: './art/nvidia/sprites/characters/nemotron-front-left.png',
    right: './art/nvidia/sprites/characters/nemotron-front-right.png',
  },
  'nvidia/nemotron-helper': {
    label: 'Nemotron mini',
    left: './art/nvidia/sprites/characters/nemotron-helper-front-left.png',
    right: './art/nvidia/sprites/characters/nemotron-helper-front-right.png',
  },
  'nvidia/other': {
    label: 'Ónix',
    left: './art/nvidia/sprites/characters/other-front-left.png',
    right: './art/nvidia/sprites/characters/other-front-right.png',
  },
  'nvidia/other-helper': {
    label: 'Ónix mini',
    left: './art/nvidia/sprites/characters/other-helper-front-left.png',
    right: './art/nvidia/sprites/characters/other-helper-front-right.png',
  },
  'nvidia/qwen': {
    label: 'Qwen',
    left: './art/nvidia/sprites/characters/qwen-front-left.png',
    right: './art/nvidia/sprites/characters/qwen-front-right.png',
  },
  'nvidia/qwen-helper': {
    label: 'Qwen mini',
    left: './art/nvidia/sprites/characters/qwen-helper-front-left.png',
    right: './art/nvidia/sprites/characters/qwen-helper-front-right.png',
  },
  'nvidia/step': {
    label: 'Step',
    left: './art/nvidia/sprites/characters/step-front-left.png',
    right: './art/nvidia/sprites/characters/step-front-right.png',
  },
  'nvidia/step-helper': {
    label: 'Step mini',
    left: './art/nvidia/sprites/characters/step-helper-front-left.png',
    right: './art/nvidia/sprites/characters/step-helper-front-right.png',
  },
}
