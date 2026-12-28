/**
 * robotTypes.ts — los 20 tipos de robot personalizables del entorno de trabajo.
 *
 * Cada tipo tiene un id único, un nombre, un rol (usado en AGENT_CONFIGS),
 * un color de identidad, un emoji, una especialidad y una descripción.
 * Se pueden usar para el robot del jefe, los ayudantes o como plantilla
 * para crear nuevos personajes de oficina.
 */

export interface RobotType {
  id: string
  name: string
  role: string
  color: string
  emoji: string
  specialty: string
  description: string
}

export const ROBOT_TYPES: RobotType[] = [
  {
    id: 'dev',
    name: 'Desarrollador',
    role: 'developer',
    color: '#3b82f6',
    emoji: '💻',
    specialty: 'Código y arquitectura de software',
    description: 'Escribe, depura y mantiene aplicaciones. El todo terreno del equipo.',
  },
  {
    id: 'disenio',
    name: 'Diseñador',
    role: 'designer',
    color: '#a855f7',
    emoji: '🎨',
    specialty: 'UI/UX y experiencia de usuario',
    description: 'Crea interfaces bonitas y fáciles de usar. Cuida cada píxel.',
  },
  {
    id: 'datos',
    name: 'Analista de Datos',
    role: 'data-analyst',
    color: '#10b981',
    emoji: '📊',
    specialty: 'Datos, métricas y analítica',
    description: 'Convierte números en decisiones. Gráficos, reportes y tendencias.',
  },
  {
    id: 'devops',
    name: 'DevOps',
    role: 'devops',
    color: '#f59e0b',
    emoji: '🚀',
    specialty: 'CI/CD, despliegue e infraestructura',
    description: 'Mantiene la oficina en línea. Despliega, monitoriza y escala.',
  },
  {
    id: 'seguridad',
    name: 'Experto en Seguridad',
    role: 'security',
    color: '#ef4444',
    emoji: '🛡️',
    specialty: 'Ciberseguridad y protección',
    description: 'Vigila puertas, contraseñas y vulnerabilidades. Nada pasa desapercibido.',
  },
  {
    id: 'qa',
    name: 'QA / Tester',
    role: 'qa',
    color: '#eab308',
    emoji: '🧪',
    specialty: 'Pruebas de calidad y bugs',
    description: 'Encuentra errores antes de que lleguen al usuario. Nada se envía sin su visto bueno.',
  },
  {
    id: 'ia',
    name: 'Ingeniero de IA',
    role: 'ai-engineer',
    color: '#22d3ee',
    emoji: '🤖',
    specialty: 'Modelos de IA, machine learning',
    description: 'Entrena modelos, ajusta prompts y conecta la oficina con la IA.',
  },
  {
    id: 'movil',
    name: 'Desarrollador Móvil',
    role: 'mobile-dev',
    color: '#ec4899',
    emoji: '📱',
    specialty: 'Apps iOS y Android',
    description: 'Crea aplicaciones que caben en el bolsillo. Tacto, gestos y pantallas pequeñas.',
  },
  {
    id: 'backend',
    name: 'Backend Developer',
    role: 'backend',
    color: '#78350f',
    emoji: '🖥️',
    specialty: 'Servidores, APIs y lógica de negocio',
    description: 'Construye lo que ocurre detrás de la pantalla. Bases de datos y servicios.',
  },
  {
    id: 'frontend',
    name: 'Frontend Developer',
    role: 'frontend-developer',
    color: '#60a5fa',
    emoji: '🌐',
    specialty: 'Interfaces web y navegador',
    description: 'Todo lo que el usuario ve y toca en la web.',
  },
  {
    id: 'soporte',
    name: 'Soporte Técnico',
    role: 'support',
    color: '#3b82f6',
    emoji: '🎧',
    specialty: 'Ayuda al usuario y resolución de incidencias',
    description: 'Responde dudas, resuelve problemas y guía al equipo.',
  },
  {
    id: 'proyecto',
    name: 'Gestor de Proyecto',
    role: 'project-manager',
    color: '#4b5563',
    emoji: '📋',
    specialty: 'Planificación, plazos y entrega',
    description: 'Coordina tareas, fechas y entregables para que todo salga a tiempo.',
  },
  {
    id: 'sistemas',
    name: 'Administrador de Sistemas',
    role: 'sysadmin',
    color: '#6b7280',
    emoji: '⚙️',
    specialty: 'Servidores, redes y mantenimiento',
    description: 'Mantiene las máquinas encendidas y los cables conectados.',
  },
  {
    id: 'redes',
    name: 'Ingeniero de Redes',
    role: 'network-engineer',
    color: '#06b6d4',
    emoji: '🌐',
    specialty: 'Conectividad, routers y firewalls',
    description: 'Tende puentes entre ordenadores. Sin red, no hay oficina.',
  },
  {
    id: 'nube',
    name: 'Arquitecto Cloud',
    role: 'cloud-architect',
    color: '#3b82f6',
    emoji: '☁️',
    specialty: 'AWS, Azure, Google Cloud',
    description: 'Lleva la oficina a la nube. Escalabilidad y disponibilidad.',
  },
  {
    id: 'basededatos',
    name: 'DBA',
    role: 'database-admin',
    color: '#b45309',
    emoji: '🗄️',
    specialty: 'Bases de datos SQL y NoSQL',
    description: 'Guarda, organiza y recupera la información de la oficina.',
  },
  {
    id: 'testing',
    name: 'Testing Automatizado',
    role: 'test-automation',
    color: '#cbd5e1',
    emoji: '🤖',
    specialty: 'Pruebas automáticas y CI',
    description: 'Escribe tests que se ejecutan solos. Calidad sin esfuerzo manual.',
  },
  {
    id: 'uxwriter',
    name: 'UX Writer',
    role: 'ux-writer',
    color: '#c084fc',
    emoji: '✍️',
    specialty: 'Redacción de experiencia de usuario',
    description: 'Escribe los textos que lee el usuario. Botones, errores, guías.',
  },
  {
    id: 'investigacion',
    name: 'Investigador I+D',
    role: 'researcher',
    color: '#fbbf24',
    emoji: '🔭',
    specialty: 'Investigación, prototipos y futuro',
    description: 'Explora nuevas tecnologías antes de que lleguen a la oficina.',
  },
  {
    id: 'oficina',
    name: 'Asistente de Oficina',
    role: 'office-assistant',
    color: '#f3f4f6',
    emoji: '🤖',
    specialty: 'Apoyo general y tareas varias',
    description: 'El robot polivalente. Ayuda donde hace falta, cuando hace falta.',
  },
]

/** Busca un tipo por su id. Devuelve el de oficina si no lo encuentra. */
export function getRobotType(id: string): RobotType {
  return ROBOT_TYPES.find(r => r.id === id) ?? ROBOT_TYPES[ROBOT_TYPES.length - 1]
}

/** Devuelve todos los ids disponibles. */
export function robotTypeIds(): string[] {
  return ROBOT_TYPES.map(r => r.id)
}