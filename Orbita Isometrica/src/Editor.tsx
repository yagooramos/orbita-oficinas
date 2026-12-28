import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CloudSun,
  Copy,
  FlipHorizontal2,
  Sparkles,
  Layers,
  Moon,
  Orbit,
  RotateCcw,
  RotateCw,
  Sofa,
  Sun,
  Trash2,
  Upload,
  UserRoundPlus,
  Users,
} from 'lucide-react'
import {
  accessories,
  addAgent,
  atDesk,
  avatars,
  bases,
  breaks,
  categories,
  changeBase,
  climates,
  floor,
  isOriginalLayout,
  items,
  limit,
  maxAgents,
  move,
  openDesks,
  providerName,
  rotate,
  templates,
  uid,
  seatTeam,
  changeSky,
  dressForWorld,
  natives,
  nativeLook,
  worldInfo,
  type Agent,
  type Design,
  type Piece,
} from './model.ts'
import { IconButton, Portrait, Toggle } from './ui'
import { Base, Scenery, Sprite } from './WorldArt'
import { useLive } from './live'
import './editor.css'

const sections = [
  ['space', 'Espacio', Orbit],
  ['pieces', 'Muebles', Sofa],
  ['agents', 'Agentes', Users],
  ['motion', 'Ambiente', CloudSun],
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
        ) : tab === 'motion' ? (
          <Motion {...props} />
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
  const [which, setWhich] = useState<'base' | 'sky'>('sky')
  function choose(sky: number) {
    request.current++
    save({
      ...changeSky(design, sky),
      name: design.name === worldInfo[design.sky][0] ? worldInfo[sky][0] : design.name,
      photo: undefined,
    })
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
        <div className="ed-segment">
          <button aria-pressed={which === 'sky'} onClick={() => setWhich('sky')}>
            Fondos · 20
          </button>
          <button aria-pressed={which === 'base'} onClick={() => setWhich('base')}>
            Bases · 20
          </button>
        </div>
        <small>
          {which === 'sky'
            ? 'El fondo cambia el paisaje y conserva la base.'
            : isOriginalLayout(design)
              ? 'Cada base trae su propia distribución de muebles.'
              : 'Tus muebles se quedan en su sitio y cambian de estilo.'}
        </small>
        {which === 'sky' ? (
          <div className="choices">
            {worldInfo.map(([name], i) => (
              <button key={i} onClick={() => choose(i)} aria-pressed={!design.photo && i === design.sky}>
                <span className="chip-preview">
                  <Scenery sky={i} />
                </span>
                {name}
              </button>
            ))}
          </div>
        ) : (
          <div className="choices">
            {bases.map((name, i) => (
              <button key={i} onClick={() => save(changeBase(design, i))} aria-pressed={i === design.base}>
                <span className="chip-preview">
                  <Base d={{ ...design, base: i }} />
                </span>
                {name}
              </button>
            ))}
          </div>
        )}
        {design.base !== design.sky && (
          <button
            className="link native-base"
            onClick={() => save(changeBase(design, design.sky))}
          >
            Usar la base de este paisaje
          </button>
        )}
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

// Piezas nuevas que se suman a los muebles de las dos oficinas originales.
const added: Record<string, string> = { claude: 'm17/', nvidia: 'm18/' }
function Pieces({ design, save, selected, pick, notify }: PanelProps) {
  const [collection, setCollection] = useState('')
  const theme = design.base === 17 ? 'claude' : design.base === 18 ? 'nvidia' : 'm' + design.base
  const source = collection || theme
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
    const next: Piece = { id, key, ...(from?.flip ? { flip: true } : {}), z: from?.z ?? (key === 'extra/rug' ? 0 : 55), ...point }
    save({ ...design, pieces: [...pieces, next] })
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
            <div className="ed-actions three">
              <button className="secondary" onClick={() => save(rotate(design, piece.id))}>
                <RotateCw size={16} />
                Girar
              </button>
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
        {!isOriginalLayout(design) && (
          <button
            className="link native-base"
            onClick={() => {
              const { pieces, agents } = seatTeam(templates[design.base], design)
              save({ ...design, pieces, agents })
              pick('')
            }}
          >
            Recuperar la distribución original
          </button>
        )}
      </div>
      <div className="ed-divider">
        <label>
          Añadir muebles
          <select value={collection} onChange={(e) => setCollection(e.target.value)}>
            <option value="">De esta base · {bases[design.base]}</option>
            <option value="extra">Colección Órbita</option>
            {bases.map((name, i) => {
              const key = i === 17 ? 'claude' : i === 18 ? 'nvidia' : 'm' + i
              return (
                key !== theme && (
                  <option key={key} value={key}>
                    {name}
                  </option>
                )
              )
            })}
          </select>
        </label>
        {full && <small>Quita algún mueble para añadir otro.</small>}
        <div className="ed-items">
          {Object.entries(items)
            .filter(([key]) => key.startsWith(source + '/') || key.startsWith(added[source] ?? '-'))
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

function Motion({ design: d, save }: PanelProps) {
  const live = useLive()
  const set = (change: Partial<Design>) => save({ ...d, ...change })
  return (
    <>
      <label>
        Clima y partículas
        <select value={d.climate} onChange={(e) => set({ climate: Number(e.target.value) })}>
          {climates.map((v, i) => (
            <option key={v} value={i}>
              {v}
              {i === 0 ? ' · ' + climates[worldInfo[d.sky][1]] : ''}
            </option>
          ))}
        </select>
        <small>Elige Despejado para desactivar las partículas. Automático sigue al paisaje.</small>
      </label>
      <div>
        <Toggle label="Efectos de luz" active={d.effects} change={() => set({ effects: !d.effects })}>
          Destellos y luces propias del ambiente.
        </Toggle>
        <Toggle label="Animaciones de agentes" active={d.animate} change={() => set({ animate: !d.animate })}>
          Gestos de trabajo y movimiento durante las pausas.
        </Toggle>
      </div>
      <label>
        Durante las pausas
        <select disabled={!d.animate} value={d.rest} onChange={(e) => set({ rest: Number(e.target.value) })}>
          {breaks.map((v, i) => (
            <option key={v} value={i}>
              {v}
            </option>
          ))}
        </select>
        <small>
          Los paseos se ven al volver a la oficina. En el editor cada agente permanece en su lugar.
        </small>
      </label>
      <p>
        {live ? 'La preferencia de movimiento reducido tiene prioridad' : 'La pausa de la demo y la preferencia de movimiento reducido tienen prioridad'} sobre estos controles.
      </p>
    </>
  )
}

function Profiles({ design, save, selected, pick }: PanelProps) {
  const live = useLive()
  const team = design.agents
  const a = team.find((ag) => ag.id === selected) || team[0]
  // El grupo -1 reúne a los habitantes del paisaje actual.
  const local = natives[design.sky].map(([sprite]) => 'animal/' + sprite)
  const home = (avatar: string) => (local.includes(avatar) ? -1 : avatars[avatar].group)
  const [group, setGroup] = useState(home(a.avatar))
  useEffect(() => {
    setGroup(home(a.avatar))
    if (a.id !== selected) pick(a.id)
  }, [selected, a.id, a.avatar])
  const edit = (change: Partial<Agent>) =>
    save({ ...design, agents: team.map((ag) => (ag === a ? { ...a, ...change } : ag)) })
  function add() {
    const id = uid()
    const nick = [
      'Pipa',
      'Río',
      'Nori',
      'Sol',
      'Yuki',
      'Mora',
      'Duna',
      'Lima',
      'Teo',
      'Brisa',
      'Kiko',
      'Blue',
      'Ícaro',
      'Leo',
      'Bambú',
      'Coco',
    ].find((n) => !team.some((ag) => ag.name === n))
    const next = {
      ...a,
      id,
      ...nativeLook(design.sky, team.length),
      tone: 0,
      name: nick || 'Agente ' + (team.length + 1),
      role: 'Asistente',
    }
    save(addAgent(design, next))
    pick(id)
  }
  return (
    <>
      <div>
        <div className="line">
          <strong>{live ? 'Agentes' : 'Perfiles de ejemplo'}</strong>
          <span className="ed-count">
            {team.length} / {maxAgents}
          </span>
        </div>
        <div className="ed-pick">
          <Portrait agent={a} size={48} />
          <select aria-label="Perfil de agente" value={a.id} onChange={(e) => pick(e.target.value)}>
            {team.map((ag, i) => (
              <option key={ag.id} value={ag.id}>
                {i + 1}. {ag.name}
              </option>
            ))}
          </select>
          <IconButton
            className="ed-add"
            label="Añadir perfil"
            disabled={team.length >= maxAgents}
            onClick={add}
          >
            <UserRoundPlus />
          </IconButton>
        </div>
      </div>
      <div>
        <div className="line">
          <strong>{avatars[a.avatar].label}</strong>
          <button
            className="ed-turn"
            onClick={() => save(rotate(design, a.id))}
          >
            <FlipHorizontal2 size={16} />
            Girar
          </button>
        </div>
        <button className="secondary ed-dress" onClick={() => save(dressForWorld(design))}>
          <Sparkles size={16} />
          Adaptar el equipo a este mundo
        </button>
        <div className="group-filters">
          <button aria-pressed={group === -1} onClick={() => setGroup(-1)}>
            De este mundo
          </button>
          {categories.map((v, i) => (
            <button key={i} aria-pressed={group === i} onClick={() => setGroup(i)}>
              {v}
            </button>
          ))}
        </div>
        <div className="ed-faces world-faces">
          {Object.entries(avatars)
            .filter(([k, v]) => (group < 0 ? local.includes(k) : v.group === group))
            .map(([k, v]) => (
              <button
                key={k}
                title={v.label}
                aria-label={v.label}
                aria-pressed={a.avatar === k}
                onClick={() => edit({ avatar: k })}
              >
                <Sprite agent={{ ...a, avatar: k, accessory: 0 }} />
              </button>
            ))}
        </div>
        <Tone title="Tono del personaje" value={a.tone} change={(tone) => edit({ tone })} />
      </div>
      <label>
        Accesorio
        <select value={a.accessory} onChange={(e) => edit({ accessory: Number(e.target.value) })}>
          {accessories.map((name, i) => (
            <option value={i} key={i}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nombre
        <input
          type="text"
          required
          maxLength={22}
          value={a.name}
          onChange={(e) => edit({ name: e.target.value })}
        />
      </label>
      <label>
        Rol
        <input
          type="text"
          required
          maxLength={50}
          value={a.role}
          onChange={(e) => edit({ role: e.target.value })}
        />
      </label>
      {!live && <div>
        <strong>Proveedor de ejemplo</strong>
        <div className="ed-segment">
          {(['claude', 'nvidia'] as const).map((provider) => (
            <button key={provider} aria-pressed={a.provider === provider} onClick={() => edit({ provider })}>
              {providerName[provider]}
            </button>
          ))}
        </div>
      </div>}
      <label>
        Puesto en la sala
        <select
          value={a.desk ?? ''}
          aria-label="Puesto en la sala"
          onChange={(e) =>
            edit(
              atDesk(
                a,
                design.pieces.find((p) => p.id === e.target.value),
              ),
            )
          }
        >
          <option value="">Posición libre</option>
          {openDesks(design, a.id).map((p) => (
            <option value={p.id} key={p.id}>
              {design.pieces.indexOf(p) + 1}. {items[p.key].label}
            </option>
          ))}
        </select>
        <small>Al elegir una mesa se moverán juntos. Arrastra el personaje para separarlo.</small>
      </label>
      <Position design={design} save={save} target={a} />
      <button
        className="secondary ed-remove"
        disabled={team.length === 1}
        onClick={() => {
          const agents = team.filter((ag) => ag !== a)
          save({ ...design, agents })
          pick(agents[0].id)
        }}
      >
        <Trash2 />
        Quitar perfil
      </button>
    </>
  )
}
