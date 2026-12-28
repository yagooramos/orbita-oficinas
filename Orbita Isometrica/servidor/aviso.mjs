/** Un error que se le cuenta a la persona con sus palabras. `datos` acompaña al texto en la respuesta. */
export class Aviso extends Error {
  constructor(texto, datos = {}) {
    super(texto)
    this.datos = datos
  }
}
