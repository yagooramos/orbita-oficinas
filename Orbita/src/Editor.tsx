import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  FlipHorizontal2,
  Layers,
  Moon,
  Orbit,
  RotateCcw,
  Sofa,
  Sun,
  Trash2,
  Upload,
  UserRoundPlus,
  Users,
} from 'lucide-react'
import { rooms, type Origin, type Piece } from './art.ts'
import {
  atDesk,
  avatars,
  floor,
  items,
  limit,
  maxAgents,
  move,
  openDesks,
  providerName,
  skies,
  uid,
  type Agent,
  type Design,
  type Sky,
} from './model.ts'
import { IconButton, Portrait } from './ui'
import './editor.css'

const sections = [
  ['space', 'Espacio', Orbit],
  ['pieces', 'Muebles', Sofa],
  ['agents', 'Agentes', Users],
] as const
type Tab = (typeof sections)[number][0]
type EditorProps = {
  design: Design
  save: (d: Design) => void
  tab: Tab
  changeTab: (tab: Tab) => void
  selected: string
  pick: (id: string) => void
  notify: (text: string) => void
}
type PanelProps = Omit<EditorProps, 'tab' | 'changeTab'>
const sources = { extra: 'Órbita', ...providerName }
const collections = Object.keys(sources) as (keyof typeof sources)[]
const origins: Origin[] = ['claude', 'nvidia']

export default function Editor({ tab, changeTab, ...props }: EditorProps) {
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Keep the selected object controls in view when selecting directly on the floor.
    top.current?.scrollIntoView({ block: 'nearest' })
  }, [tab, props.selected])
  return (
    <div className="editor">
      <div ref={top} />
      <div className="ed-tabs" role="group" aria-label="Personalizar oficina">
        {sections.map(([key, title, Icon]) => (
          <button key={key} aria-pressed={tab === key} onClick={() => changeTab(key)}>
            <Icon size={17} />
            {title}
          </button>
        ))}
      </div>
      <div className="ed-body">
        {tab === 'space' ? (
          <Space {...props} />
        ) : tab === 'pieces' ? (
          <Pieces {...props} />
        ) : (
          <Profiles {...props} />
        )}
      </div>
    </div>
  )
}

function Tone({
  title,
  value,
  change,
  min = 0,
}: {
  title: string
  value: number
  change: (v: number) => void
  min?: number
}) {
  return (
    <div className="ed-tone">
      <div className="line">
        <strong>{title}</strong>
        <span>
          {value}°
          <IconButton label="Restablecer tono" disabled={!value} onClick={() => change(0)}>
            <RotateCcw size={15} />
          </IconButton>
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={min + 360}
        value={value}
        aria-label={title}
        aria-valuetext={value + ' grados'}
        onChange={(e) => change(e.currentTarget.valueAsNumber)}
      />
    </div>
  )
}

async function localImage(file: File) {
  if (file.size > 750 * 1024) throw new Error('Elige una imagen de hasta 750 KB.')
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const expected: Record<string, number[]> = {
    'image/png': [137, 80, 78, 71, 13, 10, 26, 10],
    'image/jpeg': [255, 216, 255],
    'image/webp': [82, 73, 70, 70, -1, -1, -1, -1, 87, 69, 66, 80],
  }
  if (!expected[file.type]?.every((byte, i) => byte === -1 || header[i] === byte)) {
    throw new Error('Elige una imagen PNG, JPEG o WebP válida.')
  }
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'))
    reader.readAsDataURL(file)
  })
  const image = new Image()
  image.src = src
  try {
    await image.decode()
  } catch {
    throw new Error('No se pudo abrir la imagen.')
  }
  return src
}

function Space({ design, save, notify }: PanelProps) {
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef({ design, save })
  const request = useRef(0)
  useEffect(() => {
    latest.current = { design, save }
  }, [design, save])
  useEffect(
    () => () => {
      request.current++
    },
    [],
  )
  function choose(sky: Sky) {
    request.current++
    save({ ...design, sky, photo: undefined })
  }
  async function load(file: File) {
    const current = ++request.current
    try {
      const photo = await localImage(file)
      if (request.current === current) latest.current.save({ ...latest.current.design, photo })
    } catch (e) {
      if (request.current === current) notify(e instanceof Error ? e.message : 'No se pudo cargar el fondo.')
    }
  }
  return (
    <>
      <label>
        Nombre de la sala
        <input
          type="text"
          maxLength={36}
          required
          value={design.name}
          onChange={(e) => save({ ...design, name: e.target.value })}
        />
      </label>
      <div>
        <strong>Base de la oficina</strong>
        <div className="ed-bases">
          {origins.map((base) => (
            <button key={base} aria-pressed={design.base === base} onClick={() => save({ ...design, base })}>
              <img
                alt=""
                src={rooms[base][design.night ? 'night' : 'day']}
                style={{ filter: 'hue-rotate(' + design.hue + 'deg)' }}
              />
              {base === 'claude' ? 'Estación Claude' : 'Placa NVIDIA'}
              {design.base === base && <Check size={16} />}
            </button>
          ))}
        </div>
        <small>Al cambiar de base conservas los muebles y perfiles.</small>
      </div>
      <div>
        <strong>Fondo</strong>
        <div className="ed-skies">
          {(Object.keys(skies) as Sky[]).map((sky) => (
            <button key={sky} aria-pressed={!design.photo && design.sky === sky} onClick={() => choose(sky)}>
              <span className={'ed-sky ' + sky} />
              {skies[sky]}
            </button>
          ))}
        </div>
        <div className="ed-upload">
          <input
            hidden
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void load(file)
              e.target.value = ''
            }}
          />
          {design.photo && <img alt="Fondo personalizado" src={design.photo} />}
          <button className="secondary" onClick={() => input.current?.click()}>
            <Upload size={16} />
            {design.photo ? 'Cambiar imagen' : 'Usar mi imagen'}
          </button>
          {design.photo && (
            <IconButton label="Quitar imagen" onClick={() => choose(design.sky)}>
              <Trash2 size={16} />
            </IconButton>
          )}
        </div>
        <small>PNG, JPEG o WebP de hasta 750 KB. La imagen se incluye al exportar el diseño.</small>
      </div>
      <div>
        <strong>Iluminación</strong>
        <div className="ed-segment">
          <button aria-pressed={!design.night} onClick={() => save({ ...design, night: false })}>
            <Sun size={17} />
            Día
          </button>
          <button aria-pressed={design.night} onClick={() => save({ ...design, night: true })}>
            <Moon size={17} />
            Noche
          </button>
        </div>
        <Tone
          title="Tono de la base"
          min={-180}
          value={design.hue}
          change={(hue) => save({ ...design, hue })}
        />
      </div>
    </>
  )
}

function Position({ design, save, target }: Pick<PanelProps, 'design' | 'save'> & { target: Piece | Agent }) {
  const directions = [
    ['izquierda', ArrowLeft, -1, 0],
    ['arriba', ArrowUp, 0, -1.5],
    ['abajo', ArrowDown, 0, 1.5],
    ['derecha', ArrowRight, 1, 0],
  ] as const
  function layer(z: number) {
    save({
      ...design,
      pieces: design.pieces.map((p) => (p.id === target.id ? { ...p, z } : p)),
      agents: design.agents.map((a) => (a.id === target.id ? { ...a, z } : a)),
    })
  }
  return (
    <div className="ed-pos">
      <div className="line">
        <strong>Mover</strong>
        <div className="ed-arrows">
          {directions.map(([name, Icon, dx, dy]) => (
            <IconButton
              key={name}
              label={'Mover hacia ' + name}
              onClick={() => save(move(design, target.id, dx, dy))}
            >
              <Icon size={17} />
            </IconButton>
          ))}
        </div>
      </div>
      <label className="ed-layer">
        <Layers size={16} />
        Capa
        <input
          type="range"
          min="0"
          max="100"
          step="0.5"
          aria-label="Capa"
          value={target.z}
          onChange={(e) => layer(e.currentTarget.valueAsNumber)}
        />
        <span>{target.z.toLocaleString('es')}</span>
      </label>
      <small>Una capa más alta se ve por delante.</small>
    </div>
  )
}

function Collection({
  value,
  choose,
}: {
  value: keyof typeof sources
  choose: (value: keyof typeof sources) => void
}) {
  return (
    <div className="ed-segment" role="group" aria-label="Colección">
      {collections.map((source) => (
        <button key={source} aria-pressed={source === value} onClick={() => choose(source)}>
          {sources[source]}
        </button>
      ))}
    </div>
  )
}

function Pieces({ design, save, selected, pick, notify }: PanelProps) {
  const [collection, setCollection] = useState<keyof typeof sources>('extra')
  const [clear, setClear] = useState(false)
  const { pieces, agents } = design
  const piece = pieces.find((p) => p.id === selected)
  const full = pieces.length >= limit
  function add(key: string, from?: Piece) {
    if (full) return
    const id = uid()
    const count = pieces.filter((p) => p.id.startsWith('u')).length
    const point = from
      ? floor(from.x + 5, from.y + 4)
      : floor(61 + (count % 3) * 5, 65 + (Math.floor(count / 3) % 3) * 4)
    const added = { id, key, z: from?.z ?? (key === 'extra/rug' ? 0 : 55), ...point }
    save({ ...design, pieces: [...pieces, added] })
    pick(id)
    notify('Has añadido «' + items[key].label + '».')
  }
  function remove(id?: string) {
    const keep = id ? pieces.filter((p) => p.id !== id) : []
    save({
      ...design,
      pieces: keep,
      agents: agents.map((a) => (!id || a.desk === id ? { ...a, desk: undefined } : a)),
    })
    pick('')
    setClear(false)
  }
  return (
    <>
      <div>
        <div className="line">
          <strong>En la sala</strong>
          <span className="ed-count">
            {pieces.length} / {limit}
          </span>
        </div>
        <div className="ed-pick">
          {piece && <img src={items[piece.key].src} alt="" />}
          <select
            aria-label="Mueble en la sala"
            disabled={!pieces.length}
            value={piece?.id ?? ''}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">{pieces.length ? 'Selecciona un mueble' : 'La sala está vacía'}</option>
            {pieces.map((p, i) => (
              <option key={p.id} value={p.id}>
                {i + 1}. {items[p.key].label}
              </option>
            ))}
          </select>
        </div>
        {piece ? (
          <>
            <Position design={design} save={save} target={piece} />
            <div className="ed-actions">
              <button className="secondary" disabled={full} onClick={() => add(piece.key, piece)}>
                <Copy size={16} />
                Duplicar
              </button>
              <button className="secondary ed-remove" onClick={() => remove(piece.id)}>
                <Trash2 size={16} />
                Quitar
              </button>
            </div>
          </>
        ) : (
          <small>También puedes elegir y arrastrar un mueble en la sala.</small>
        )}
      </div>
      <div className="ed-divider">
        <strong>Añadir muebles</strong>
        <Collection value={collection} choose={setCollection} />
        {full && <small>Quita algún mueble para añadir otro.</small>}
        <div className="ed-items">
          {Object.entries(items)
            .filter(([key]) => key.startsWith(collection + '/'))
            .map(([key, item]) => (
              <button
                key={key}
                disabled={full}
                title={'Añadir ' + item.label}
                aria-label={'Añadir ' + item.label}
                onClick={() => add(key)}
              >
                <img src={item.src} alt="" loading="lazy" />
                {item.label}
              </button>
            ))}
        </div>
      </div>
      {!!pieces.length &&
        (clear ? (
          <div>
            <strong>¿Quitar todos los muebles?</strong>
            <div className="ed-actions">
              <button className="secondary" onClick={() => setClear(false)}>
                Cancelar
              </button>
              <button className="secondary ed-remove" onClick={() => remove()}>
                Sí, vaciar
              </button>
            </div>
          </div>
        ) : (
          <button className="secondary ed-remove" onClick={() => setClear(true)}>
            Quitar todos los muebles
          </button>
        ))}
    </>
  )
}

function Profiles({ design, save, selected, pick }: PanelProps) {
  const { agents } = design
  const agent = agents.find((a) => a.id === selected) ?? agents[0]
  const [collection, setCollection] = useState<keyof typeof sources>(
    agent.avatar.split('/')[0] as keyof typeof sources,
  )
  useEffect(() => {
    if (!agents.some((a) => a.id === selected)) pick(agent.id)
    setCollection(agent.avatar.split('/')[0] as keyof typeof sources)
  }, [agent.id, selected, agent.avatar])
  function change(patch: Partial<Agent>) {
    save({ ...design, agents: agents.map((a) => (a.id === agent.id ? { ...a, ...patch } : a)) })
  }
  function add() {
    const fresh: Agent = {
      id: uid(),
      name: 'Agente ' + (agents.length + 1),
      role: 'Asistente',
      provider: agent.provider,
      avatar: 'extra/fox',
      tone: 0,
      face: 'front-left',
      z: 56,
      ...floor(58 + ((agents.length - 1) % 5) * 4, 56 + ((agents.length - 1) % 3) * 4),
    }
    // Choose a free console as far from the other name tags as possible.
    const distance = (p: Piece) => Math.min(...agents.map((a) => Math.hypot(p.x - a.x, p.y - 6 - a.y)))
    const desk = openDesks(design).sort((a, b) => distance(b) - distance(a))[0]
    save({ ...design, agents: [...agents, atDesk(fresh, desk)] })
    pick(fresh.id)
  }
  function remove() {
    const rest = agents.filter((a) => a.id !== agent.id)
    if (!rest.length) return
    save({ ...design, agents: rest })
    pick(rest[0].id)
  }
  return (
    <>
      <div>
        <div className="line">
          <strong>Perfiles de ejemplo</strong>
          <span className="ed-count">
            {agents.length} / {maxAgents}
          </span>
        </div>
        <div className="ed-pick">
          <Portrait agent={agent} size={44} />
          <select value={agent.id} aria-label="Perfil de agente" onChange={(e) => pick(e.target.value)}>
            {agents.map((a, i) => (
              <option key={a.id} value={a.id}>
                {i + 1}. {a.name}
              </option>
            ))}
          </select>
          <IconButton
            disabled={agents.length >= maxAgents}
            label="Añadir perfil"
            className="ed-add"
            onClick={add}
          >
            <UserRoundPlus size={19} />
          </IconButton>
        </div>
      </div>
      <label>
        Nombre
        <input
          type="text"
          required
          maxLength={22}
          value={agent.name}
          onChange={(e) => change({ name: e.target.value })}
        />
      </label>
      <label>
        Rol
        <input
          type="text"
          required
          maxLength={50}
          value={agent.role}
          onChange={(e) => change({ role: e.target.value })}
        />
      </label>
      <div>
        <strong>Proveedor de ejemplo</strong>
        <div className="ed-segment">
          {origins.map((provider) => (
            <button
              key={provider}
              aria-pressed={agent.provider === provider}
              onClick={() => change({ provider })}
            >
              {providerName[provider]}
            </button>
          ))}
        </div>
      </div>
      <div className="ed-divider">
        <div className="line">
          <strong>Personaje</strong>
          <button
            className="ed-turn"
            onClick={() => change({ face: agent.face === 'front-left' ? 'front-right' : 'front-left' })}
          >
            <FlipHorizontal2 size={16} />
            Girar
          </button>
        </div>
        <Collection value={collection} choose={setCollection} />
        <div className="ed-faces">
          {Object.entries(avatars)
            .filter(([key]) => key.startsWith(collection + '/'))
            .map(([key, face]) => (
              <button
                key={key}
                aria-label={face.label}
                aria-pressed={key === agent.avatar}
                title={face.label}
                onClick={() => change({ avatar: key })}
              >
                <img
                  alt=""
                  src={agent.face === 'front-left' ? face.left : face.right}
                  style={{ filter: 'hue-rotate(' + agent.tone + 'deg)' }}
                />
              </button>
            ))}
        </div>
        <Tone title="Tono del personaje" value={agent.tone} change={(tone) => change({ tone })} />
      </div>
      <label>
        Puesto en la sala
        <select
          value={agent.desk ?? ''}
          aria-label="Puesto en la sala"
          onChange={(e) =>
            change(
              atDesk(
                agent,
                design.pieces.find((p) => p.id === e.target.value),
              ),
            )
          }
        >
          <option value="">Posición libre</option>
          {openDesks(design, agent.id).map((p) => (
            <option value={p.id} key={p.id}>
              {design.pieces.indexOf(p) + 1}. {items[p.key].label}
            </option>
          ))}
        </select>
        <small>Al elegir una mesa se moverán juntos. Arrastra el personaje para separarlo.</small>
      </label>
      <Position design={design} save={save} target={agent} />
      <button className="secondary ed-remove" disabled={agents.length === 1} onClick={remove}>
        <Trash2 size={16} />
        Quitar perfil
      </button>
      {agents.length === 1 && <small>Conserva al menos un perfil en la sala.</small>}
    </>
  )
}
