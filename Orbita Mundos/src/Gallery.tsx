import { useState } from 'react'
import { BookmarkPlus, Check, Download, Upload, Trash2, Heart, ChevronLeft, ChevronRight } from 'lucide-react'
import { type Design, templates, parseExport, exportText, withTeam, worldInfo, bases } from './model.ts'
import { View } from './WorldArt'
import { IconButton, Modal } from './ui'
function download(design: Design) {
  const blob = new Blob([exportText(design)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = design.name.replace(/[^\p{L}\p{N} _-]/gu, '') + '.orbita.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
type Props = {
  design: Design
  saved: Design[]
  update: (s: Design[]) => boolean
  apply: (d: Design) => void
  close: () => void
}
export default function Gallery({ design, saved, update, apply, close }: Props) {
  const [message, setMessage] = useState('')
  const [removing, setRemoving] = useState(-1)

  const [filter, setFilter] = useState('Todos')
  const [favs, setFavs] = useState<number[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('orbita.mundos.favs') || '[]')
      if (Array.isArray(v)) return v.filter(Number.isInteger)
    } catch {}
    return []
  })
  const [preview, setPreview] = useState<Design | null>(null)
  function heart(i: number) {
    const value = favs.includes(i) ? favs.filter((id) => id !== i) : [...favs, i]
    setFavs(value)
    try {
      localStorage.setItem('orbita.mundos.favs', JSON.stringify(value))
    } catch {
      setMessage('No se han podido guardar los favoritos en este navegador.')
    }
  }
  const filters = ['Todos', 'Favoritos', 'Naturaleza', 'Océano', 'Fantasía', 'Futuro', 'Mis diseños']
  const personal = filter === 'Mis diseños'
  const matches = personal
    ? saved
    : templates.filter(
        (t) =>
          filter === 'Todos' ||
          worldInfo[t.sky][4] === filter ||
          (filter === 'Favoritos' && favs.includes(t.sky)),
      )
  const select = (t: Design) => {
    setPreview(t)
    setMessage('')
  }
  const index = preview ? matches.indexOf(preview) : -1
  const rotate = (by: number) => select(matches[(index + by + matches.length) % matches.length])
  function add(d: Design) {
    if (saved.length >= 20) {
      setMessage('Hay 20 diseños guardados. Elimina uno para hacer espacio.')
      return
    }
    const existing = saved.map((s) => s.name)
    let name = d.name,
      i = 1
    while (existing.includes(name)) name = d.name.slice(0, 30) + ' (' + ++i + ')'
    if (update([{ ...d, name }, ...saved])) {
      setFilter('Mis diseños')
      setRemoving(-1)
      setMessage('Guardado en Mis diseños como «' + name + '».')
    } else setMessage('No queda espacio local. Exporta el diseño como archivo.')
  }
  async function load(file: File) {
    try {
      if (file.size > 1350000) throw Error()
      const d = parseExport(await file.text())
      if (d.photo) {
        const img = new Image()
        img.src = d.photo
        await img.decode()
      }
      add(d)
    } catch {
      setMessage('No se pudo importar. Elige un archivo .orbita.json válido de hasta 1,35 MB.')
    }
  }

  if (preview) {
    const candidate = personal ? preview : withTeam(preview, design)
    return (
      <Modal key="preview" title="Vista previa" close={() => setPreview(null)} wide>
        <div className="scene-preview">
          <View d={candidate} crew />
        </div>
        <div className="line preview-name">
          <h3>{preview.name}</h3>
          <div className="line">
            <IconButton label="Anterior" disabled={matches.length < 2} onClick={() => rotate(-1)}>
              <ChevronLeft />
            </IconButton>
            {index + 1} / {matches.length}
            <IconButton label="Siguiente" disabled={matches.length < 2} onClick={() => rotate(1)}>
              <ChevronRight />
            </IconButton>
          </div>
        </div>
        <p>
          {worldInfo[preview.sky][0]} · {bases[preview.base]} · {candidate.agents.length} agentes
        </p>
        <div className="modal-actions">
          <button className="secondary" onClick={() => setPreview(null)}>
            Volver
          </button>
          <button className="primary" onClick={() => apply(candidate)}>
            <Check />
            {personal ? 'Cargar diseño' : 'Usar mundo'}
          </button>
        </div>
      </Modal>
    )
  }
  return (
    <Modal key="list" title="Mundos" close={close} wide>
      <div className="gallery-tools">
        <button className="primary" onClick={() => add(design)}>
          <BookmarkPlus />
          Guardar copia
        </button>
        <button className="secondary" onClick={() => download(design)}>
          <Download />
          Exportar diseño
        </button>
        <label className="secondary file">
          <Upload />
          Importar
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) load(file)
              e.target.value = ''
            }}
          />
        </label>
      </div>
      <div className="group-filters world-tabs">
        {filters.map((f) => (
          <button
            key={f}
            aria-pressed={f === filter}
            onClick={() => {
              setFilter(f)
              setRemoving(-1)
              setMessage('')
            }}
          >
            {f}
            {f === 'Favoritos' ? ' · ' + favs.length : ''}
          </button>
        ))}
      </div>
      <div role="status" className="gallery-status">
        {message}
      </div>
      <div className="world-gallery">
        {matches.map((t, i) => (
          <div className="choice-card" key={t.name + '-' + i}>
            <button className="show-scene" aria-label={'Vista previa de ' + t.name} onClick={() => select(t)}>
              <View d={t} />
              <strong>{t.name}</strong>
            </button>
            {!personal ? (
              <IconButton
                className="heart"
                label={'Favorito · ' + t.name}
                aria-pressed={favs.includes(t.sky)}
                onClick={() => heart(t.sky)}
              >
                <Heart fill={favs.includes(t.sky) ? 'currentColor' : 'none'} />
              </IconButton>
            ) : (
              <div className="line saved-buttons">
                {removing === i ? (
                  <>
                    <button className="link" onClick={() => setRemoving(-1)}>
                      Cancelar
                    </button>
                    <button
                      className="link"
                      onClick={() => {
                        if (update(saved.filter((_, idx) => idx !== i))) setMessage('Copia eliminada.')
                        else setMessage('Error al eliminar.')
                        setRemoving(-1)
                      }}
                    >
                      Eliminar
                    </button>
                  </>
                ) : (
                  <>
                    <IconButton label={'Exportar ' + t.name} onClick={() => download(t)}>
                      <Download />
                    </IconButton>
                    <IconButton label={'Eliminar ' + t.name} onClick={() => setRemoving(i)}>
                      <Trash2 />
                    </IconButton>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {!matches.length && (
        <p>
          {personal
            ? 'Guarda una copia de tu combinación actual o importa un archivo de Órbita.'
            : 'Pulsa el corazón de un mundo para encontrarlo aquí.'}
        </p>
      )}
      <p className="footnote">
        Los mundos mantienen tu equipo. Las copias guardan también los perfiles y el fondo personal. Guarda tu
        combinación antes de cambiar de mundo.
      </p>
    </Modal>
  )
}
