import { useEffect, useState, type ReactNode } from 'react'
import { ChevronRight, CircleAlert, CornerLeftUp, Folder } from 'lucide-react'
import { ask, type Mode } from './live'

export const modes: Record<Mode, [string, string]> = {
  ask: ['Preguntar', 'Pide permiso antes de cambiar archivos o ejecutar comandos.'],
  edits: ['Aceptar ediciones', 'Cambia archivos de su carpeta sin preguntar.'],
  plan: ['Planificar', 'Mira y prepara un plan. No cambia nada hasta que lo apruebes.'],
  auto: ['Automático', 'Claude decide qué es seguro y solo pregunta lo dudoso.'],
  read: ['Solo leer', 'Mira y responde, sin cambiar archivos.'],
  own: ['Según su comando', 'La oficina no puede limitar lo que hace: depende de las opciones de su comando.'],
}

/** Ejecuta una orden y recuerda por qué ha fallado, si falla. */
export function useOrder() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function order(what: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await what()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { error, busy, order, setError }
}
export const Problem = ({ text }: { text: string }) =>
  text ? (
    <p className="problem" role="alert">
      <CircleAlert size={17} />
      {text}
    </p>
  ) : null

/** Lo justo para leer bien una respuesta: bloques de código, `código` y negritas. Nunca HTML. */
export function Text({ children }: { children: string }) {
  const inline = (t: string): ReactNode[] =>
    // Los enlaces a archivos de este ordenador se quedan en su nombre: el navegador no puede abrirlos.
    t.replace(/\[([^\]\n]+)\]\(file:[^)\n]*\)/g, '`$1`').split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((s, i) =>
      s.length > 2 && s[0] === '`' && s.endsWith('`') ? (
        <code key={i}>{s.slice(1, -1)}</code>
      ) : s.length > 4 && s.startsWith('**') && s.endsWith('**') ? (
        <strong key={i}>{s.slice(2, -2)}</strong>
      ) : (
        s.replace(/^#{1,6} /gm, '')
      ),
    )
  return children
    .split(/```[^\n]*\n([\s\S]*?)(?:```|$)/)
    .map((s, i) => (i % 2 ? <pre key={i} tabIndex={0}>{s.trimEnd()}</pre> : s.trim() && <p key={i}>{inline(s.trim())}</p>))
}

type Places = { ruta: string; arriba: string; dentro: { nombre: string; ruta: string }[] }
export function FolderPicker({ from, pick }: { from: string; pick: (path: string) => void }) {
  const [here, setHere] = useState<Places | null>(null)
  const { error, order } = useOrder()
  const go = (ruta: string) => order(async () => setHere(await ask<Places>('POST', 'carpetas', { ruta })))
  useEffect(() => {
    // La carpeta habitual puede no existir todavía.
    go(from).then((ok) => ok || go(''))
  }, [])
  return (
    <div className="folders">
      <div className="line">
        <span className="path">{here?.ruta}</span>
        <button type="button" className="secondary" disabled={!here} onClick={() => pick(here!.ruta)}>
          Usar esta
        </button>
      </div>
      <Problem text={error} />
      <ul>
        {here?.arriba && (
          <li>
            <button type="button" onClick={() => go(here.arriba)}>
              <CornerLeftUp size={17} />
              Subir un nivel
            </button>
          </li>
        )}
        {here?.dentro.map((d) => (
          <li key={d.ruta}>
            <button type="button" onClick={() => go(d.ruta)}>
              <Folder size={17} />
              {d.nombre}
              <ChevronRight size={15} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
