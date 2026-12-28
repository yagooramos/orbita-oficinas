import { useEffect, useRef, useState } from 'react'
import {
  FlipHorizontal2,
  Moon,
  Orbit,
  RotateCcw,
  CloudSun,
  Sun,
  Trash2,
  Upload,
  UserRoundPlus,
  Users,
} from 'lucide-react'
import {
  avatars,
  accessories,
  worldInfo,
  climates,
  breaks,
  bases,
  categories,
  maxAgents,
  providerName,
  uid,
  swap,
  type Agent,
  type Design,
} from './model.ts'
import { IconButton, Portrait, Toggle } from './ui'
import { Scenery, Island, Sprite } from './WorldArt'
import './editor.css'

const sections = [
  ['space', 'Espacio', Orbit],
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
      ...design,
      sky,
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
            Bases · 16
          </button>
        </div>
        <small>
          {which === 'sky'
            ? 'El fondo cambia el paisaje y conserva la base.'
            : 'Los puestos se adaptan automáticamente a la base.'}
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
              <button key={i} onClick={() => save({ ...design, base: i })} aria-pressed={i === design.base}>
                <span className="chip-preview">
                  <Island d={{ ...design, base: i }} />
                </span>
                {name}
              </button>
            ))}
          </div>
        )}
        {design.base !== worldInfo[design.sky][1] && (
          <button
            className="link native-base"
            onClick={() => save({ ...design, base: worldInfo[design.sky][1] })}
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

function Motion({ design: d, save }: PanelProps) {
  const set = (change: Partial<Design>) => save({ ...d, ...change })
  return (
    <>
      <label>
        Clima y partículas
        <select value={d.climate} onChange={(e) => set({ climate: Number(e.target.value) })}>
          {climates.map((v, i) => (
            <option key={v} value={i}>
              {v}
              {i === 0 ? ' · ' + climates[worldInfo[d.sky][2]] : ''}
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
        La pausa de la demo y la preferencia de movimiento reducido tienen prioridad sobre estos controles.
      </p>
    </>
  )
}

function Profiles({ design, save, selected, pick }: PanelProps) {
  const team = design.agents
  const a = team.find((ag) => ag.id === selected) || team[0],
    pos = team.indexOf(a)
  const [group, setGroup] = useState(avatars[a.avatar].group)
  useEffect(() => {
    setGroup(avatars[a.avatar].group)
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
      avatar: 'animal/' + ((team.length * 3 + 1) % 40),
      accessory: 0,
      tone: 0,
      name: nick || 'Agente ' + (team.length + 1),
      role: 'Asistente',
    }
    save({ ...design, agents: [...team, next] })
    pick(id)
  }
  return (
    <>
      <div>
        <div className="line">
          <strong>Perfiles de ejemplo</strong>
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
            onClick={() => edit({ face: a.face === 'front-left' ? 'front-right' : 'front-left' })}
          >
            <FlipHorizontal2 size={16} />
            Girar
          </button>
        </div>
        <div className="group-filters">
          {categories.map((v, i) => (
            <button key={i} aria-pressed={group === i} onClick={() => setGroup(i)}>
              {v}
            </button>
          ))}
        </div>
        <div className="ed-faces world-faces">
          {Object.entries(avatars)
            .filter(([, v]) => v.group === group)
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
      <div>
        <strong>Proveedor de ejemplo</strong>
        <div className="ed-segment">
          {(['claude', 'nvidia'] as const).map((provider) => (
            <button key={provider} aria-pressed={a.provider === provider} onClick={() => edit({ provider })}>
              {providerName[provider]}
            </button>
          ))}
        </div>
      </div>
      <label>
        Intercambiar puesto
        <select value={pos} onChange={(e) => save(swap(design, pos, Number(e.target.value)))}>
          {team.map((agent, i) => (
            <option key={agent.id} value={i}>
              {i + 1}. {agent.name}
            </option>
          ))}
        </select>
      </label>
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
