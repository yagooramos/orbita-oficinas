import { useState, useEffect, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Box,
  Activity,
  LayoutGrid,
  Settings,
  Paintbrush,
  Undo2,
  Redo2,
  Check,
  X,
  FlaskConical,
  Pause,
  Plus,
} from 'lucide-react'
import { designFrom, refresh, welcomeNatives, defaults, templates, move, type Preferences, type Design } from './model.ts'
import { Logo, IconButton, Modal } from './ui'
import { Team, Sessions, ActivityLog, PreferencesPanel, Demo, Details } from './Panels'
import Gallery from './Gallery'
import Stage from './Stage'
import { Lights } from './WorldArt'
import Editor from './Editor'
import './styles.css'
import './responsive.css'
import './worlds.css'
import './collection.css'
import './office.css'
import { cast } from './cast'
import { Conversation } from './Conversation'
import { Ais, NewSession } from './Office'
import { Requests } from './Requests'
import { openTalk, useOpenTalk } from './talk'
import { connect, isLive, keep, savedHere, useLive } from './live'

type Tab = 'space' | 'pieces' | 'agents' | 'motion'
type EditSnapshot = { design: Design; tab: Tab; selected: string }
type Page = 'team' | 'activity' | 'settings' | 'demo' | 'profile' | 'gallery' | 'discard' | 'new'
const key = 'orbita.iso.v5.',
  former = ['orbita.iso.v4.', 'orbita.iso.v3.']
function read<T>(id: string, fallback: T, parse: (r: any) => T, adapt = (v: T, _version: number) => v): T {
  try {
    if (isLive()) return savedHere(id) ? parse(savedHere(id)) : fallback
    const item = localStorage.getItem(key + id)
    if (item) return parse(JSON.parse(item))
    // La primera vez se recupera lo guardado con las versiones anteriores.
    for (const [i, before] of former.entries()) {
      const old = localStorage.getItem(before + id)
      if (old) return adapt(parse(JSON.parse(old)), 4 - i)
    }
  } catch {}
  return fallback
}
const update = (d: Design, version: number) => refresh(version < 4 ? welcomeNatives(d) : d)
function write(id: string, value: unknown) {
  if (isLive()) {
    keep(id, value)
    return true
  }
  try {
    localStorage.setItem(key + id, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
function App() {
  const live = useLive()
  const [design, setDesign] = useState<Design>(() => read('office', templates[0], designFrom, update))
  const [saved, setSaved] = useState<Design[]>(() => read('library', [], (s) => s.map(designFrom), (list) => list.map(refresh)))
  const [prefs, setPrefs] = useState<Preferences>(() =>
    read(
      'prefs',
      defaults,
      (s) =>
        Object.fromEntries(
          Object.entries(defaults).map(([k, v]) => [k, typeof s[k] === 'boolean' ? s[k] : v]),
        ) as Preferences,
    ),
  )
  const [page, setPage] = useState<Page>('team')
  const [focused, setFocused] = useState(false)
  const [tab, setTab] = useState<Tab>('space')
  const [lit, setLit] = useState('')
  const [selected, setSelected] = useState('')
  const [draft, setDraft] = useState<Design | null>(null)
  const [past, setPast] = useState<EditSnapshot[]>([])
  const [future, setFuture] = useState<EditSnapshot[]>([])
  const [previous, setPrevious] = useState<Design | null>(null)
  const [notice, setNotice] = useState('')
  const [paused, setPaused] = useState(false)
  const [demo, setDemo] = useState({ step: 0, at: Date.now() })
  const talk = useOpenTalk()
  const [bigTalk, setBigTalk] = useState(false)
  const [request, setRequest] = useState('')
  const [shared, setShared] = useState<string[]>([])
  const timer = useRef<number>(0)
  const panel = useRef<HTMLElement>(null)
  const editing = !!draft,
    current = draft || design
  // En la oficina de verdad solo está quien tiene una sesión. Al personalizar se ve el equipo al completo.
  const crewed = useMemo(
    () => (live && !draft ? cast(design, [...live.sesiones, ...live.salen]) : current),
    [design, draft, live?.sesiones, live?.salen],
  )
  const talking = live && !editing ? live.sesiones.find((s) => s.id === talk) : undefined
  const met = useRef('')
  useEffect(() => {
    if (talking) met.current = talk
    else if (live && talk && met.current === talk) openTalk(live.sesiones.find((s) => s.reemplaza === talk)?.id ?? '')
  }, [talk, live?.sesiones])
  const pauseDemo = () => setPaused(!paused)
  const notify = (label: string) => {
    setNotice(label)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      setNotice('')
      setPrevious(null)
    }, 5000)
  }
  useEffect(() => {
    if (paused || editing || live) return
    let clock: number
    const refresh = () => {
      window.clearInterval(clock)
      if (!document.hidden)
        clock = window.setInterval(() => setDemo((prev) => ({ step: prev.step + 1, at: Date.now() })), 30000)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(clock)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [paused, editing])
  function settings(value: Preferences) {
    setPrefs(value)
    if (!write('prefs', value)) notify('El navegador no permite guardar los ajustes.')
  }
  function apply(value: Design, message?: string) {
    const persisted = write('office', value)
    setDesign(value)
    if (!persisted) notify('Sin espacio local. Exporta una copia desde Mundos.')
    else if (message) notify(message)
  }
  function save(d: Design) {
    if (draft) {
      setPast((p) => [...p.slice(-49), { design: draft, tab, selected }])
      setFuture([])
      setDraft(d)
    } else apply(d)
  }
  function undo(redo = false) {
    if (!draft) return
    const from = redo ? future : past
    const next = from.at(-1)
    if (!next) return
    const snapshot = { design: draft, tab, selected }
    if (redo) {
      setFuture(future.slice(0, -1))
      setPast([...past, snapshot])
    } else {
      setPast(past.slice(0, -1))
      setFuture([...future, snapshot])
    }
    setDraft(next.design)
    setTab(next.tab)
    setSelected(next.selected)
    setNotice('')
  }
  function close() {
    setPage('team')
    setLit('')
  }
  function finish() {
    close()
    setDraft(null)
    setSelected('')
    setPast([])
    setFuture([])
    panel.current?.scrollTo(0, 0)
  }
  function commit() {
    if (!draft) return
    try {
      const clean = designFrom(draft)
      apply(clean, live ? 'Diseño guardado.' : 'Diseño guardado en este navegador.')
      finish()
    } catch {
      notify('Comprueba el nombre de la sala y los nombres y roles de los agentes.')
    }
  }
  function cancel() {
    if (past.length) setPage('discard')
    else finish()
  }
  function startEditing(id = '') {
    close()
    setFocused(false)
    setDraft(design)
    setTab(id ? 'agents' : 'space')
    setSelected(id)
    setPrevious(null)
    setNotice('')
    panel.current?.scrollTo(0, 0)
  }
  function open(id: string) {
    if (live) {
      if (!live.sesiones.some((s) => s.id === id)) return
      close()
      setFocused(false)
      openTalk(id)
      return
    }
    setLit(id)
    setPage('profile')
  }
  function pick(id: string) {
    if (!editing) {
      open(id)
      return
    }
    if (id) setTab(current.agents.some((a) => a.id === id) ? 'agents' : 'pieces')
    setSelected(id)
    panel.current?.scrollTo(0, 0)
  }
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (page !== 'team' || e.defaultPrevented) return
      if (e.key === 'Escape') {
        if (editing) cancel()
        else if (request) setRequest('')
        else if (focused) setFocused(false)
        else if (bigTalk && talking) setBigTalk(false)
        return
      }
      if (
        !draft ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
      )
        return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undo(e.shiftKey)
        return
      }
      if (!selected || !['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
      e.preventDefault()
      const unit = e.shiftKey ? 2 : 0.5
      save(
        move(
          draft,
          selected,
          e.key === 'ArrowRight' ? unit : e.key === 'ArrowLeft' ? -unit : 0,
          e.key === 'ArrowDown' ? unit : e.key === 'ArrowUp' ? -unit : 0,
        ),
      )
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  const session = { team: crewed.agents, ...demo, open }
  return (
    <div
      className={'app' + (focused ? ' focus' : '') + (editing ? ' editing' : '')}
      data-contrast={prefs.contrast}
      data-large={prefs.large}
      data-still={prefs.still || paused || page !== 'team'}
    >
      <Lights />
      {!focused && (
        <header className="top">
          <div className="brand">
            <Logo />
            Órbita
          </div>
          {editing ? (
            <>
              <div className="edit-title">Personalizar</div>
              <div className="actions">
                <IconButton label="Deshacer" disabled={!past.length} onClick={() => undo()}>
                  <Undo2 />
                </IconButton>
                <IconButton label="Rehacer" disabled={!future.length} onClick={() => undo(true)}>
                  <Redo2 />
                </IconButton>
                <button className="secondary cancel" aria-label="Cancelar" onClick={cancel}>
                  <X />
                  <span>Cancelar</span>
                </button>
                <button className="primary" onClick={commit}>
                  <Check />
                  Guardar
                </button>
              </div>
            </>
          ) : (
            <>
              <nav aria-label="Vistas">
                <button
                  aria-current={page === 'team' || page === 'profile' ? 'page' : undefined}
                  onClick={close}
                >
                  <Box />
                  Oficina
                </button>
                <button
                  aria-current={page === 'activity' ? 'page' : undefined}
                  onClick={() => setPage('activity')}
                >
                  <Activity />
                  Actividad
                </button>
                <button
                  aria-current={page === 'gallery' ? 'page' : undefined}
                  onClick={() => setPage('gallery')}
                >
                  <LayoutGrid />
                  Mundos
                </button>
              </nav>
              <div className="actions">
                <button className="demo" onClick={() => setPage('demo')}>
                  {live ? <span className={'light' + (live.unida ? ' on' : '')} /> : paused ? <Pause /> : <FlaskConical />}
                  <span>{live ? (live.unida ? 'En marcha' : 'Cerrada') : paused ? 'Demo pausada' : 'Modo demo'}</span>
                </button>
                <IconButton label="Ajustes de vista" onClick={() => setPage('settings')}>
                  <Settings />
                </IconButton>
                <button className={live ? 'secondary restyle' : 'primary'} aria-label="Personalizar" onClick={() => startEditing()}>
                  <Paintbrush />
                  <span>Personalizar</span>
                </button>
                {live && (
                  <button className="primary" onClick={() => setPage('new')}>
                    <Plus />
                    Nueva sesión
                  </button>
                )}
              </div>
            </>
          )}
        </header>
      )}
      <main className={talking && bigTalk ? 'big' : ''}>
        <Stage
          design={crewed}
          step={demo.step}
          prefs={prefs}
          editing={editing}
          selected={selected}
          lit={lit}
          focus={focused}
          pick={pick}
          save={live && !editing ? (d) => apply({ ...design, night: d.night }) : save}
          toggleNames={() => settings({ ...prefs, names: !prefs.names })}
          toggleFocus={() => {
            setFocused(!focused)
            setLit('')
          }}
          templates={() => setPage('gallery')}
        >
          {live && !editing && <Requests elsewhere={talking?.id ?? ''} open={request} pick={setRequest} />}
        </Stage>
        {!focused && (
          <aside ref={panel} className={talking ? 'talking' : ''} aria-label={editing ? 'Editor de oficina' : 'Equipo y actividad'}>
            {draft ? (
              <Editor
                design={draft}
                save={save}
                selected={selected}
                pick={setSelected}
                tab={tab}
                changeTab={(t) => {
                  setTab(t)
                  setSelected('')
                  panel.current?.scrollTo(0, 0)
                }}
                notify={notify}
              />
            ) : talking ? (
              <Conversation
                session={talking}
                team={crewed.agents}
                big={bigTalk}
                resize={() => setBigTalk(!bigTalk)}
                shared={shared.includes(talking.id)}
                seen={() => setShared(shared.filter((id) => id !== talking.id))}
              />
            ) : live ? (
              <Sessions
                {...session}
                live={live}
                light={(id) => page === 'team' && setLit(id)}
                viewLog={() => setPage('activity')}
                start={() => setPage('new')}
              />
            ) : (
              <Team
                {...session}
                light={(id) => {
                  if (page === 'team') setLit(id)
                }}
                viewLog={() => setPage('activity')}
              />
            )}
          </aside>
        )}
      </main>
      {page === 'new' && live && (
        <NewSession
          close={close}
          openAis={() => setPage('demo')}
          started={(id, both) => {
            if (both) setShared([...shared, id])
            close()
            setFocused(false)
            openTalk(id)
          }}
        />
      )}
      {page === 'profile' && lit && !live && (
        <Details {...session} id={lit} edit={() => startEditing(lit)} close={close} />
      )}
      {page === 'activity' && <ActivityLog {...session} close={close} paused={paused} toggle={pauseDemo} />}
      {page === 'demo' && live && <Ais close={close} />}
      {page === 'demo' && !live && <Demo close={close} paused={paused} toggle={pauseDemo} />}
      {page === 'settings' && <PreferencesPanel prefs={prefs} change={settings} close={close} />}
      {page === 'discard' && (
        <Modal title="¿Descartar los cambios?" close={close}>
          <p>Se recuperará la última versión guardada de tu oficina.</p>
          <div className="modal-actions">
            <button className="secondary" onClick={close}>
              Seguir editando
            </button>
            <button className="primary" onClick={finish}>
              Descartar
            </button>
          </div>
        </Modal>
      )}
      {page === 'gallery' && (
        <Gallery
          design={design}
          saved={saved}
          update={(s) => {
            if (!write('library', s)) return false
            setSaved(s)
            return true
          }}
          apply={(d) => {
            setPrevious(design)
            apply(d, 'Mundo aplicado.')
            close()
          }}
          close={close}
        />
      )}
      <div role="status" className={'notice' + (notice ? ' active' : '')}>
        {notice}
        {notice && previous && (
          <button
            className="link"
            onClick={() => {
              apply(previous)
              setPrevious(null)
              setNotice('')
            }}
          >
            Deshacer
          </button>
        )}
      </div>
    </div>
  )
}
connect().then(() => createRoot(document.getElementById('root')!).render(<App />))
