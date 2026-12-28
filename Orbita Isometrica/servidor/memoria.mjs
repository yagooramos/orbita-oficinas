// Lo que la oficina recuerda entre un día y otro, en sesiones.json: carpetas usadas y de confianza, sesiones que
// quedaron abiertas, modelos conocidos e IAs añadidas. Las conversaciones las guarda cada IA.
const mismaCarpeta = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)

export function crearMemoria(datos) {
  const leido = datos.leer('sesiones.json', null)
  const m = {
    recientes: [],
    confiadas: [],
    abiertas: [],
    modelos: {},
    quitadas: [],
    propias: datos.leer('equipo.json', {})?.propias ?? [],
    ...leido,
  }
  const guardar = () => datos.escribir('sesiones.json', m)
  return {
    mismaCarpeta,
    recientes: () => m.recientes,
    confia: (carpeta) => m.confiadas.some((c) => mismaCarpeta(c, carpeta)),
    usar(carpeta) {
      m.recientes = [carpeta, ...m.recientes.filter((c) => !mismaCarpeta(c, carpeta))].slice(0, 12)
      if (!this.confia(carpeta)) m.confiadas.push(carpeta)
      guardar()
    },
    abiertas: () => m.abiertas,
    abierta({ sessionId, ia, mode, model }) {
      const nueva = { id: sessionId, ia, modo: mode, modelo: model }
      if (m.abiertas.some((a) => a.id === nueva.id && a.modo === nueva.modo)) return
      m.abiertas = [nueva, ...m.abiertas.filter((a) => a.id !== nueva.id)].slice(0, 50)
      guardar()
    },
    cerrada(id) {
      if (!m.abiertas.some((a) => a.id === id)) return
      m.abiertas = m.abiertas.filter((a) => a.id !== id)
      guardar()
    },
    modelos: (ia) => m.modelos[ia],
    ponerModelos(ia, lista) {
      m.modelos[ia] = lista
      guardar()
    },
    /** Las que vienen preparadas y no se quieren ver. */
    quitada: (ia) => m.quitadas.includes(ia),
    ponerQuitada(ia, si) {
      m.quitadas = [...m.quitadas.filter((x) => x !== ia), ...(si ? [ia] : [])]
      guardar()
    },
    propias: () => m.propias,
    ponerPropias(lista) {
      m.propias = lista
      guardar()
    },
  }
}
