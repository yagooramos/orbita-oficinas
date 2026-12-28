export const extraFurniture: Record<string, {label: string; src: string; w: number; h: number; screens?: number[][]}> = {
  'extra/plant': {label: 'Palmera lunar', src: './art/extras/plant.svg', w: 52, h: 77},
  'extra/cherry': {label: 'Cerezo en flor', src: './art/extras/cherry.svg', w: 88, h: 105},
  'extra/arcade': {label: 'Máquina arcade', src: './art/extras/arcade.svg', w: 66, h: 101},
  'extra/aquarium': {label: 'Acuario tropical', src: './art/extras/aquarium.svg', w: 91, h: 87},
  'extra/rug': {label: 'Alfombra orbital', src: './art/extras/rug.svg', w: 137, h: 71},
  'extra/sleep': {label: 'Gatito dormido', src: './art/extras/sleep.svg', w: 55, h: 45},
  'extra/lamp': {label: 'Lámpara de miel', src: './art/extras/lamp.svg', w: 42, h: 88},
}

export const extraCharacters: Record<string, {label: string; left: string; right: string}> = {
  'extra/cat': {label: 'Astrogato', left: './art/extras/cat-left.svg', right: './art/extras/cat-right.svg'},
  'extra/bot': {label: 'Voltio', left: './art/extras/bot-left.svg', right: './art/extras/bot-right.svg'},
  'extra/fox': {label: 'Zorro solar', left: './art/extras/fox-left.svg', right: './art/extras/fox-right.svg'},
}
