import { useEffect, useState, type FormEvent } from 'react'
import { Check, FolderOpen, History, KeyRound, Play, Plus, RefreshCw, Settings2, Trash2 } from 'lucide-react'
import { ask, folderName, Refusal, useLive, type Ai, type Live, type Mode } from './live'
import { FolderPicker, modes, Problem, useOrder } from './office-ui'
import { IconButton, Modal, Toggle } from './ui'

const about: Record<string, string> = { coding: 'programar', reasoning: 'problemas difíciles', fast: 'rápido', general: 'general' }

function NvidiaKey({ live, done }: { live: Live; done?: () => void }) {
  const [clave, setKey] = useState('')
  const { error, busy, order } = useOrder()
  const save = async (path: string, value?: object) => {
    if (!(await order(() => ask('POST', path, value)))) return
    setKey('')
    done?.()
  }
  // No es un formulario: así el navegador no ofrece guardar la clave como contraseña de una web.
  return (
    <div className="key">
      <p>
        Los modelos de NVIDIA necesitan tu clave. Se consigue gratis en build.nvidia.com con tu cuenta. Se guarda solo en
        este ordenador y solo se envía a NVIDIA.
      </p>
      {live.nvidiaAnterior && (
        <button type="button" className="secondary" disabled={busy} onClick={() => save('nvidia/anterior')}>
          <History />
          Traer la clave y las conversaciones de la Oficina NVIDIA
        </button>
      )}
      <div className="folder-line">
        <input
          type="password"
          autoComplete="off"
          aria-label="Clave de NVIDIA"
          placeholder="nvapi-…"
          value={clave}
          onChange={(e) => setKey(e.target.value)}
        />
        <button type="button" className="secondary" disabled={busy || !clave.trim()} onClick={() => save('nvidia', { clave })}>
          <KeyRound />
          {busy ? 'Comprobando…' : 'Comprobar y guardar'}
        </button>
      </div>
      <Problem text={error} />
    </div>
  )
}

type Form = { ia: string; carpeta: string; tarea: string; modo: Mode; modelo: string }
type Recent = { id: string; ia: string; titulo: string; carpeta: string; hora: number; existe: boolean; abierta?: boolean; modo?: Mode; modelo?: string }
type Start = Partial<Form> & { ia: string; retomar?: string; confio?: boolean }
// La tarea escrita y sin mandar no se pierde al cerrar la ventana.
let unsent: Form | null = null

export function NewSession({ close, started, openAis }: { close: () => void; started: (id: string, shared: boolean) => void; openAis: () => void }) {
  const live = useLive()!
  const ias = live.ias.filter((a) => !a.quitada)
  const [tab, setTab] = useState<'new' | 'recent'>('new')
  const [form, setForm] = useState<Form>(() => {
    const first = ias.find((a) => a.lista) ?? ias[0]
    const begin = { ia: first?.id ?? '', modo: first?.modos[0] ?? 'ask', modelo: '' }
    if (unsent) return ias.some((a) => a.id === unsent!.ia) ? unsent : { ...unsent, ...begin }
    return { ...begin, carpeta: live.recientes[0] ?? live.habitual, tarea: '' }
  })
  const [picking, setPicking] = useState(false)
  const [recent, setRecent] = useState<Recent[] | null>(null)
  const [query, setQuery] = useState('')
  /** Lo que se iba a abrir y espera a que confíes en su carpeta */
  const [trust, setTrust] = useState<{ start: Start; folder: string } | null>(null)
  const { error, busy, order, setError } = useOrder()
  const ai = ias.find((a) => a.id === form.ia)
  const set = (next: Partial<Form>) => {
    const whole = { ...form, ...next }
    unsent = whole
    setForm(whole)
    setTrust(null)
  }
  useEffect(() => {
    ask<{ sesiones: Recent[] }>('GET', 'recientes').then((r) => setRecent(r.sesiones), () => setRecent([]))
  }, [])
  const launch = (start: Start) =>
    order(async () => {
      try {
        const r = await ask<{ id: string; compartida: boolean }>('POST', 'sesiones', { ...start, modelo: start.modelo || undefined })
        // El modo se elige cada vez: nunca se arrastra uno que pregunte menos.
        if (!start.retomar) unsent = { ...form, tarea: '', modo: ai!.modos[0] }
        started(r.id, r.compartida)
      } catch (e) {
        if (!(e instanceof Refusal) || e.data.falta !== 'confianza') throw e
        setTrust({ start, folder: e.data.carpeta! })
      }
    })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    launch(form)
  }
  const found = recent?.filter((r) => (r.titulo + ' ' + r.carpeta).toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Modal title="Nueva sesión" close={close} wide>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'new'} onClick={() => setTab('new')}>
          Empezar de cero
        </button>
        <button role="tab" aria-selected={tab === 'recent'} onClick={() => setTab('recent')}>
          Conversaciones recientes
        </button>
      </div>
      {tab === 'new' ? (
        <form className="prepare" onSubmit={submit}>
          <fieldset>
            <legend>¿Con qué IA?</legend>
            <div className="options">
              {ias.map((a) => (
                <label key={a.id} className={a.lista ? '' : 'missing'}>
                  <input type="radio" name="ia" checked={form.ia === a.id} onChange={() => set({ ia: a.id, modo: a.modos[0], modelo: '' })} />
                  <span>
                    {a.nombre}
                    {!a.lista && <small>{a.id === 'nvidia' ? 'Falta la clave' : 'No encontrada'}</small>}
                  </span>
                </label>
              ))}
              <button type="button" className="link" onClick={openAis}>
                <Plus size={15} />
                Añadir otra IA
              </button>
            </div>
            {ai && !ai.lista && (ai.id === 'nvidia' ? <NvidiaKey live={live} /> : <p className="hint">{ai.instalar}</p>)}
          </fieldset>
          <fieldset>
            <legend>¿En qué carpeta?</legend>
            <div className="folder-line">
              <input type="text" aria-label="Carpeta del proyecto" spellCheck={false} value={form.carpeta} onChange={(e) => set({ carpeta: e.target.value })} />
              <button type="button" className="secondary" aria-expanded={picking} onClick={() => setPicking(!picking)}>
                <FolderOpen />
                Buscar
              </button>
            </div>
            {!!live.recientes.length && (
              <div className="group-filters" role="group" aria-label="Carpetas ya usadas">
                {live.recientes.slice(0, 6).map((c) => (
                  <button key={c} type="button" title={c} aria-pressed={c === form.carpeta} onClick={() => set({ carpeta: c })}>
                    {folderName(c)}
                  </button>
                ))}
              </div>
            )}
            {picking && (
              <FolderPicker
                from={form.carpeta}
                pick={(p) => {
                  set({ carpeta: p })
                  setPicking(false)
                }}
              />
            )}
          </fieldset>
          <label>
            Tarea
            <textarea
              rows={3}
              placeholder="¿Qué tiene que hacer?"
              value={form.tarea}
              onChange={(e) => set({ tarea: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && form.tarea.trim()) launch(form)
              }}
            />
          </label>
          <div className="two">
            <label>
              Modo
              <select value={form.modo} onChange={(e) => set({ modo: e.target.value as Mode })}>
                {ai?.modos.map((m) => (
                  <option key={m} value={m}>
                    {modes[m][0]}
                  </option>
                ))}
              </select>
            </label>
            {!!ai?.modelos.length && (
              <label>
                Modelo
                <select value={form.modelo} onChange={(e) => set({ modelo: e.target.value })}>
                  <option value="">{ai.id === 'nvidia' ? 'El recomendado' : 'El habitual'}</option>
                  {ai.modelos
                    .filter((m) => m.value !== 'default')
                    .map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.displayName}
                        {m.quiet ? ' · no contesta ahora' : m.about ? ' · ' + about[m.about] : ''}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <p className="hint">{modes[form.modo][1]}</p>
          </div>
          {!trust && (
            <div className="modal-actions">
              <button className="primary" disabled={busy || !form.tarea.trim() || !ai?.lista}>
                <Play />
                {busy ? 'Empezando…' : 'Empezar'}
              </button>
            </div>
          )}
        </form>
      ) : (
        <div className="recent">
          <input type="search" aria-label="Buscar conversación" placeholder="Buscar" value={query} onChange={(e) => setQuery(e.target.value)} />
          {!found && <p>Buscando conversaciones…</p>}
          {found && !found.length && <p>No hay conversaciones.</p>}
          <ul>
            {found?.map((r) => {
              const a = live.ias.find((x) => x.id === r.ia)
              return (
                <li key={r.ia + r.id}>
                  <button
                    disabled={busy || !r.existe}
                    onClick={() => {
                      setTrust(null)
                      launch({ ia: r.ia, retomar: r.id, modo: a && r.modo && a.modos.includes(r.modo) ? r.modo : a?.modos[0], modelo: r.modelo })
                    }}
                  >
                    <strong>{r.titulo}</strong>
                    <small title={r.carpeta}>
                      {[a?.nombre, folderName(r.carpeta), new Date(r.hora).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })].join(' · ')}
                    </small>
                    {r.abierta && <em>Estaba abierta</em>}
                    {!r.existe && <small>Su carpeta ya no existe.</small>}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <Problem text={error} />
      {trust && (
        <div className="permission" role="alertdialog" aria-label="¿Confías en esta carpeta?">
          <strong>¿Confías en esta carpeta?</strong>
          <pre>{trust.folder}</pre>
          <p>
            {live.ias.find((a) => a.id === trust.start.ia)?.nombre} leerá sus archivos sin preguntar y enviará lo que necesite
            a su servicio para trabajar. La oficina no volverá a preguntar por esta carpeta.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setTrust(null)}>
              No
            </button>
            <button
              className="primary"
              autoFocus
              disabled={busy}
              onClick={() => {
                setError('')
                launch({ ...trust.start, confio: true })
              }}
            >
              <Check />
              Confío, empezar
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

const examples = [
  ['OpenCode', 'opencode run {tarea}'],
  ['Ollama', 'ollama run llama3.2'],
]
export function Ais({ close }: { close: () => void }) {
  const live = useLive()!
  const blank = { id: '', nombre: '', comando: '' }
  const [form, setForm] = useState(blank)
  const [key, setKey] = useState(false)
  const [leaving, setLeaving] = useState('')
  const { error, busy, order } = useOrder()
  const gone = live.ias.filter((a) => a.quitada)
  const nvidia = live.ias.find((a) => a.id === 'nvidia')
  const row = (a: Ai) =>
    a.id === leaving ? (
      <li key={a.id} className="leave" role="alertdialog" aria-label={'¿Quitar ' + a.nombre + '?'}>
        <div>
          <strong>¿Quitar {a.nombre}?</strong>
          <small>
            {a.propia
              ? 'Se borra su comando. El programa sigue en tu ordenador.'
              : 'Deja de salir en la oficina. No se borran el programa, la clave ni las conversaciones, y puedes volver a ponerla.'}
          </small>
        </div>
        <button className="secondary" onClick={() => setLeaving('')}>
          No
        </button>
        <button
          className="primary"
          autoFocus
          disabled={busy}
          onClick={async () => {
            await order(() => ask('DELETE', 'ias/' + a.id))
            setLeaving('')
            if (form.id === a.id) setForm(blank)
          }}
        >
          Quitar
        </button>
      </li>
    ) : (
    <li key={a.id}>
      <span className={'light ' + (a.lista ? 'on' : '')} />
      <div>
        <strong>{a.nombre}</strong>
        <small>{a.lista ? (a.comando ?? 'Lista para trabajar') : a.instalar}</small>
      </div>
      {a.id === 'nvidia' && (
        <IconButton label={a.lista ? 'Cambiar la clave de NVIDIA' : 'Poner la clave de NVIDIA'} aria-expanded={key} onClick={() => setKey(!key)}>
          <KeyRound />
        </IconButton>
      )}
      {a.propia && (
        <IconButton label={'Editar ' + a.nombre} onClick={() => setForm({ id: a.id, nombre: a.nombre, comando: a.comando! })}>
          <Settings2 />
        </IconButton>
      )}
      <IconButton label={'Quitar ' + a.nombre} onClick={() => setLeaving(a.id)}>
        <Trash2 />
      </IconButton>
    </li>
  )
  return (
    <Modal title="Tu oficina" close={close}>
      <div className="line">
        <h3>IAs</h3>
        <button className="link" disabled={busy} onClick={() => order(() => ask('POST', 'revisar'))}>
          <RefreshCw size={15} />
          Volver a buscar
        </button>
      </div>
      <p>Claude, Codex y Gemini usan la sesión que ya tengas iniciada en este ordenador.</p>
      <ul className="ais">{live.ias.filter((a) => !a.quitada).map(row)}</ul>
      {gone.length > 0 && (
        <div className="group-filters gone" role="group" aria-label="IAs quitadas">
          <span>Quitadas:</span>
          {gone.map((a) => (
            <button key={a.id} disabled={busy} aria-label={'Volver a poner ' + a.nombre} onClick={() => order(() => ask('POST', 'ias/' + a.id + '/poner'))}>
              <Plus size={14} />
              {a.nombre}
            </button>
          ))}
        </div>
      )}
      {key && nvidia && !nvidia.quitada && (
        <>
          <NvidiaKey live={live} done={() => setKey(false)} />
          {nvidia.lista && (
            <button className="link" disabled={busy} onClick={() => order(() => ask('DELETE', 'nvidia'))}>
              <Trash2 size={15} />
              Olvidar la clave guardada
            </button>
          )}
        </>
      )}
      <Problem text={error} />
      <h3>Terminales</h3>
      <Toggle
        label="Ver mis sesiones de la terminal"
        active={live.terminales}
        change={() => !busy && order(() => ask('POST', 'terminales', { conectar: !live.terminales }))}
      >
        Las sesiones de Claude Code que abras en una terminal aparecen en la sala y puedes contestarlas desde aquí. Añade un
        aviso a los ajustes de Claude Code, con copia de seguridad, y se quita con este mismo botón.
      </Toggle>
      <form
        className="prepare"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await order(() => ask('POST', 'ias', { ...form, id: form.id || undefined }))) setForm(blank)
        }}
      >
        <h3>{form.id ? 'Cambiar ' + form.nombre : 'Añadir otra IA'}</h3>
        <label>
          Nombre
          <input type="text" maxLength={24} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
        </label>
        <label>
          Comando
          <input
            type="text"
            maxLength={500}
            spellCheck={false}
            placeholder="programa {tarea}"
            value={form.comando}
            onChange={(e) => setForm({ ...form, comando: e.target.value })}
          />
        </label>
        <p className="hint">
          La tarea va donde pongas <code>{'{tarea}'}</code>. Si no lo pones, se envía por la entrada del programa. No
          escribas claves aquí.
        </p>
        <div className="group-filters">
          {examples.map(([nombre, comando]) => (
            <button type="button" key={nombre} onClick={() => setForm({ id: '', nombre, comando })}>
              {nombre}
            </button>
          ))}
        </div>
        <div className="modal-actions">
          {form.id && (
            <button type="button" className="secondary" onClick={() => setForm(blank)}>
              Cancelar
            </button>
          )}
          <button className="primary" disabled={busy || !form.nombre.trim() || !form.comando.trim()}>
            <Check />
            {form.id ? 'Guardar' : 'Añadir'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
