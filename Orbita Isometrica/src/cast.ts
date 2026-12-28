import { addAgent, nativeLook, type Design } from './model.ts'
import { folderName, type Session } from './live'

// Cada sesión ocupa un puesto mientras dura, con el aspecto de quien se sienta ahí en el diseño de la sala.
const seats = new Map<string, number>()

export function cast(d: Design, sessions: Session[]): Design {
  for (const { id, reemplaza } of sessions) {
    const seat = reemplaza && seats.get(reemplaza)
    if (typeof seat !== 'number' || seats.has(id)) continue
    seats.set(id, seat)
    seats.delete(reemplaza!)
  }
  for (const id of seats.keys()) if (!sessions.some((s) => s.id === id)) seats.delete(id)
  let full = d
  for (const { id } of sessions) {
    if (!seats.has(id)) {
      const taken = new Set(seats.values())
      let n = 0
      while (taken.has(n)) n++
      seats.set(id, n)
    }
    // Si vienen más que puestos hay, se montan otros sin tocar el diseño guardado.
    while (full.agents.length <= seats.get(id)!) {
      const n = full.agents.length
      full = addAgent(full, {
        id: 'extra' + n, name: 'Refuerzo ' + (n + 1), role: '', provider: 'claude', ...nativeLook(d.sky, n),
        tone: n < 10 ? 0 : 60, face: 'front-left', x: 0, y: 0, z: 0,
      })
    }
  }
  return {
    ...full,
    agents: sessions.map((s) => {
      const agent = full.agents[seats.get(s.id)!]
      return { ...agent, id: s.id, name: folderName(s.carpeta), role: agent.name }
    }),
  }
}
