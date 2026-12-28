/**
 * officeThemes.ts — los 20 temas de oficina personalizables.
 *
 * Cada tema define la paleta visual (fondo, acento, secundario, texto) y un
 * estilo de mobiliario descriptivo. Se aplican sobre la oficina actual
 * cambiando variables CSS y la imagen de fondo de la sala principal.
 */

export interface OfficeTheme {
  id: string
  name: string
  description: string
  background: string       // color o gradiente de fondo de la sala
  accent: string           // color principal (botones, detalles)
  secondary: string        // color secundario
  text: string             // color de texto principal
  muted: string            // color de texto secundario
  furniture: string        // descripción del estilo de mobiliario
}

export const OFFICE_THEMES: OfficeTheme[] = [
  {
    id: 'clasica',
    name: 'Clásica',
    description: 'Madera cálida, lámpara de escritorio y ambiente acogedor.',
    background: 'linear-gradient(180deg, #2a2520 0%, #1a1510 100%)',
    accent: '#d4a373',
    secondary: '#8b5a2b',
    text: '#e7d5c0',
    muted: '#a89274',
    furniture: 'Madera natural, sillas de cuero, lámparas de mesa',
  },
  {
    id: 'noche-oscura',
    name: 'Noche Oscura',
    description: 'Negro profundo y azul neón. Para trabajar de noche.',
    background: 'linear-gradient(180deg, #0a0a0f 0%, #1a1a2e 100%)',
    accent: '#00f2ff',
    secondary: '#0066cc',
    text: '#ffffff',
    muted: '#8892b0',
    furniture: 'Metal oscuro, pantallas iluminadas, sillas gaming',
  },
  {
    id: 'amanecer',
    name: 'Amanecer',
    description: 'Naranja y rosa suave. Energía de mañana.',
    background: 'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)',
    accent: '#ff6b6b',
    secondary: '#ffd93d',
    text: '#2d3436',
    muted: '#636e72',
    furniture: 'Colores pastel, madera clara, cojines suaves',
  },
  {
    id: 'bosque',
    name: 'Bosque',
    description: 'Verde profundo y plantas. Oficina entre árboles.',
    background: 'linear-gradient(180deg, #1b4332 0%, #2d6a4f 100%)',
    accent: '#40916c',
    secondary: '#52b788',
    text: '#d1fae5',
    muted: '#a7d3b5',
    furniture: 'Madera, plantas, fibras naturales',
  },
  {
    id: 'oceano',
    name: 'Océano',
    description: 'Azul profundo y olas. Calma y profundidad.',
    background: 'linear-gradient(180deg, #0f4c75 0%, #1b262c 100%)',
    accent: '#60a5fa',
    secondary: '#1e3a8a',
    text: '#e0f2fe',
    muted: '#7dd3fc',
    furniture: 'Azul marino, vidrio, metal pulido',
  },
  {
    id: 'desierto',
    name: 'Desierto',
    description: 'Arena y terracota. Cálido y seco.',
    background: 'linear-gradient(180deg, #e6c288 0%, #d9a566 100%)',
    accent: '#c19a6b',
    secondary: '#a67c52',
    text: '#3e2723',
    muted: '#8d6e63',
    furniture: 'Terracota, cuero, madera tosca',
  },
  {
    id: 'ciberpunk',
    name: 'Ciberpunk',
    description: 'Magenta y neón. Oficina del futuro cercano.',
    background: 'linear-gradient(180deg, #1a0b2e 0%, #2d0b4a 100%)',
    accent: '#ff00ff',
    secondary: '#bc13fe',
    text: '#00ff9f',
    muted: '#a855f7',
    furniture: 'Neón, metales cromados, superficies reflectantes',
  },
  {
    id: 'minimalista',
    name: 'Minimalista',
    description: 'Blanco y gris. Menos es más.',
    background: 'linear-gradient(180deg, #f8fafc 0%, #e2e8f0 100%)',
    accent: '#3b82f6',
    secondary: '#94a3b8',
    text: '#1e293b',
    muted: '#64748b',
    furniture: 'Líneas rectas, blanco, espacio libre',
  },
  {
    id: 'industrial',
    name: 'Industrial',
    description: 'Ladrillo visto, hormigón y metal. Estilo loft.',
    background: 'linear-gradient(180deg, #4a3a28 0%, #2a2520 100%)',
    accent: '#fbbf24',
    secondary: '#78716c',
    text: '#f3f4f6',
    muted: '#a8a29e',
    furniture: 'Hierro, madera recuperada, bombillas expuestas',
  },
  {
    id: 'retro-80s',
    name: 'Retro 80s',
    description: 'Colores pastel y neón. Oficina años ochenta.',
    background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
    accent: '#00d2ff',
    secondary: '#3a7bd5',
    text: '#ffffff',
    muted: '#ffffffcc',
    furniture: 'Formas geométricas, neón, plástico de colores',
  },
  {
    id: 'naturaleza',
    name: 'Naturaleza',
    description: 'Madera clara, plantas y luz natural.',
    background: 'linear-gradient(180deg, #d4fc79 0%, #96e6a1 100%)',
    accent: '#22c55e',
    secondary: '#16a34a',
    text: '#14532d',
    muted: '#15803d',
    furniture: 'Madera clara, plantas, textiles orgánicos',
  },
  {
    id: 'espacial',
    name: 'Espacial',
    description: 'Negro espacial y estrellas. Oficina entre galaxias.',
    background: 'linear-gradient(180deg, #020205 0%, #0a0a1a 100%)',
    accent: '#bb86fc',
    secondary: '#3700b3',
    text: '#ffffff',
    muted: '#03dac6',
    furniture: 'Acero, pantallas holográficas, diseño espacial',
  },
  {
    id: 'acuario',
    name: 'Acuario',
    description: 'Azul agua y burbujas. Oficina bajo el mar.',
    background: 'linear-gradient(180deg, #4facfe 0%, #00f2fe 100%)',
    accent: '#00c6ff',
    secondary: '#0072ff',
    text: '#00334e',
    muted: '#0099cc',
    furniture: 'Vidrio, burbujas, tonos acuáticos',
  },
  {
    id: 'biblioteca',
    name: 'Biblioteca',
    description: 'Madera oscura, libros y silencio.',
    background: 'linear-gradient(180deg, #2c1e1f 0%, #1a1213 100%)',
    accent: '#b7794f',
    secondary: '#5d4037',
    text: '#efebe9',
    muted: '#bcaa9d',
    furniture: 'Estanterías, lámparas de lectura, cuero viejo',
  },
  {
    id: 'garage',
    name: 'Garage',
    description: 'Hormigón, herramientas y aceite. Taller creativo.',
    background: 'linear-gradient(180deg, #4b5563 0%, #1f2937 100%)',
    accent: '#f59e0b',
    secondary: '#6b7280',
    text: '#f9fafb',
    muted: '#d1d5db',
    furniture: 'Bancos de trabajo, cajas de herramientas, metal',
  },
  {
    id: 'zen',
    name: 'Zen',
    description: 'Blanco, bambú y tranquilidad. Oficina serena.',
    background: 'linear-gradient(180deg, #fefefe 0%, #e6e6e6 100%)',
    accent: '#4ade80',
    secondary: '#22c55e',
    text: '#1f2937',
    muted: '#6b7280',
    furniture: 'Bambú, piedras, líneas limpias',
  },
  {
    id: 'neon',
    name: 'Neón',
    description: 'Colores fluorescentes que brillan en la oscuridad.',
    background: 'linear-gradient(180deg, #000000 0%, #1a0033 100%)',
    accent: '#ff00ff',
    secondary: '#00ffff',
    text: '#00ff00',
    muted: '#ff0055',
    furniture: 'Tubos neón, superficies negras, letras brillantes',
  },
  {
    id: 'vintage',
    name: 'Vintage',
    description: 'Sepia y papel envejecido. Oficina de otra época.',
    background: 'linear-gradient(180deg, #d2b48c 0%, #bc8f6b 100%)',
    accent: '#8b4513',
    secondary: '#a0522d',
    text: '#3e2723',
    muted: '#8d6e63',
    furniture: 'Madera oscura, lámparas de aceite, papel',
  },
  {
    id: 'futurista',
    name: 'Futurista',
    description: 'Blancos, curvas y brillo. Oficina del mañana.',
    background: 'linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)',
    accent: '#38bdf8',
    secondary: '#7dd3fc',
    text: '#0f172a',
    muted: '#475569',
    furniture: 'Curvas suaves, blanco brillante, materiales inteligentes',
  },
  {
    id: 'nvidia',
    name: 'NVIDIA',
    description: 'Verde y negro corporativo. La oficina oficial.',
    background: 'linear-gradient(180deg, #000000 0%, #1a1a1a 100%)',
    accent: '#76b900',
    secondary: '#004400',
    text: '#ffffff',
    muted: '#888888',
    furniture: 'Verde NVIDIA, negro mate, diseño tecnológico',
  },
]

/** Busca un tema por su id. Devuelve el tema clásico si no lo encuentra. */
export function getOfficeTheme(id: string): OfficeTheme {
  return OFFICE_THEMES.find(t => t.id === id) ?? OFFICE_THEMES[0]
}

/** Devuelve todos los ids disponibles. */
export function officeThemeIds(): string[] {
  return OFFICE_THEMES.map(t => t.id)
}

/** Aplica un tema como variables CSS en la raíz del documento. */
export function applyThemeToDocument(theme: OfficeTheme): void {
  const root = document.documentElement
  root.style.setProperty('--office-bg', theme.background)
  root.style.setProperty('--office-accent', theme.accent)
  root.style.setProperty('--office-secondary', theme.secondary)
  root.style.setProperty('--office-text', theme.text)
  root.style.setProperty('--office-muted', theme.muted)
  root.style.setProperty('--office-furniture', theme.furniture)
}