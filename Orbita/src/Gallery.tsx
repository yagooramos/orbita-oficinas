import { useState } from 'react'
import { BookmarkPlus, Check, Download, Upload, Trash2 } from 'lucide-react'
import { type Design, templates, parseExport, exportText, withTeam, avatars, items } from './model.ts'
import { rooms } from './art.ts'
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
function Miniature({ d }: { d: Design }) {
  return (
    <span aria-hidden="true" className={'miniature sky-' + d.sky}>
      {d.photo && <img className="photo" src={d.photo} alt="" />}
      <img
        alt=""
        className={'base ' + d.base}
        style={{ filter: 'hue-rotate(' + d.hue + 'deg)' }}
        src={rooms[d.base][d.night ? 'night' : 'day']}
      />
      {d.pieces.map((p) => (
        <img
          alt=""
          key={p.id}
          className="mini"
          src={items[p.key].src}
          style={{ left: p.x + '%', top: p.y + '%', width: items[p.key].w / 9.6 + '%', zIndex: p.z * 10 }}
        />
      ))}
      {d.agents.map((a) => (
        <img
          alt=""
          key={a.id}
          className="mini"
          src={a.face === 'front-left' ? avatars[a.avatar].left : avatars[a.avatar].right}
          style={{
            left: a.x + '%',
            top: a.y + '%',
            width: '6.46%',
            zIndex: a.z * 10,
            filter: 'hue-rotate(' + a.tone + 'deg)',
          }}
        />
      ))}
    </span>
  )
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
  function add(d: Design) {
    if (saved.length >= 20) {
      setMessage('Hay 20 diseños guardados. Elimina uno para hacer espacio.')
      return
    }
    const existing = saved.map((s) => s.name)
    let name = d.name,
      i = 1
    while (existing.includes(name)) name = d.name.slice(0, 30) + ' (' + ++i + ')'
    if (update([{ ...d, name }, ...saved])) setMessage('Guardado en Mis diseños como «' + name + '».')
    else setMessage('No queda espacio local. Exporta el diseño como archivo.')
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
  return (
    <Modal title="Plantillas" close={close} wide>
      <p>Prueba otra sala con tus agentes. Guarda una copia si quieres recuperar tu distribución actual.</p>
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
      <div role="status" className="gallery-status">
        {message}
      </div>
      <div className="gallery">
        {templates.map((t) => (
          <button key={t.name} className="template" onClick={() => apply(withTeam(t, design.agents))}>
            <Miniature d={t} />
            <span>
              {t.name}
              {t.name === design.name && t.base === design.base && <Check size={16} />}
            </span>
          </button>
        ))}
      </div>
      <h3>Mis diseños</h3>
      {!saved.length ? (
        <p>
          Aquí aparecerán las copias con tu equipo, tus muebles y tu fondo. Para compartir una, exporta su
          archivo JSON e impórtalo en otro navegador.
        </p>
      ) : (
        <div className="gallery">
          {saved.map((t, i) => (
            <div className="saved" key={t.name}>
              <button className="template" onClick={() => apply(t)}>
                <Miniature d={t} />
                <span>{t.name}</span>
              </button>
              <div className="line">
                {removing === i ? (
                  <>
                    <button className="link" onClick={() => setRemoving(-1)}>
                      Cancelar
                    </button>
                    <button
                      className="link danger"
                      onClick={() => {
                        update(saved.filter((_, idx) => idx !== i))
                        setRemoving(-1)
                        setMessage('Copia eliminada.')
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
            </div>
          ))}
        </div>
      )}
      <p className="footnote">
        Al exportar se incluyen los nombres, roles y la imagen de fondo que hayas añadido.
      </p>
    </Modal>
  )
}
