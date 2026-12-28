// Todo lo privado vive aquí, en la carpeta de la persona y fuera del proyecto.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export function almacen(raiz = process.env.ORBITA_DATOS || join(homedir(), '.orbita')) {
  mkdirSync(join(raiz, 'conversaciones'), { recursive: true, mode: 0o700 })
  const ruta = (nombre) => join(raiz, nombre)
  return {
    raiz,
    leer(nombre, defecto) {
      let texto
      try {
        texto = readFileSync(ruta(nombre), 'utf8')
      } catch {
        return defecto
      }
      try {
        return JSON.parse(texto)
      } catch {
        // Un archivo dañado se aparta, no se pisa.
        renameSync(ruta(nombre), ruta(nombre + '.dañado-' + Date.now()))
        return defecto
      }
    },
    escribir(nombre, valor) {
      const temporal = ruta(nombre + '.tmp')
      writeFileSync(temporal, JSON.stringify(valor), { mode: 0o600 })
      renameSync(temporal, ruta(nombre))
    },
    apartar(nombre) {
      try {
        renameSync(ruta(nombre), ruta(nombre.replace(/\.json$/, '-' + Date.now() + '.json')))
      } catch {}
    },
  }
}
