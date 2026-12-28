/**
 * OfficeGallery — muestra los 20 temas de oficina disponibles con su paleta
 * de colores, descripción y una ficha vista previa.
 */

import React from 'react'
import { OFFICE_THEMES, OfficeTheme } from '../officeThemes'
import '../styles/office.css'

interface OfficeGalleryProps {
  /** Tema seleccionado actualmente (para resaltar su ficha) */
  selectedId?: string
  /** Al hacer clic en un tema */
  onSelect?: (id: string) => void
}

const ThemeCard: React.FC<{ theme: OfficeTheme; selected: boolean; onSelect: (id: string) => void }> = ({
  theme, selected, onSelect,
}) => (
  <button
    type="button"
    className={`og-card${selected ? ' og-selected' : ''}`}
    onClick={() => onSelect(theme.id)}
    aria-pressed={selected}
    title={theme.description}
    style={{
      borderTop: `4px solid ${theme.accent}`,
    }}
  >
    <div className="og-preview" style={{ background: theme.background }}>
      <div className="og-accent-strip" style={{ background: theme.accent }} />
    </div>
    <div className="og-name">{theme.name}</div>
    <div className="og-description">{theme.description}</div>
    <div className="og-furniture">{theme.furniture}</div>
    <div className="og-colors">
      <span className="og-color-swatch" style={{ background: theme.accent }} title="Acento" />
      <span className="og-color-swatch" style={{ background: theme.secondary }} title="Secundario" />
      <span className="og-color-swatch" style={{ background: theme.text }} title="Texto" />
      <span className="og-color-swatch" style={{ background: theme.muted }} title="Texto secundario" />
    </div>
  </button>
)

export default function OfficeGallery({ selectedId, onSelect }: OfficeGalleryProps) {
  return (
    <div className="office-gallery" role="region" aria-label="Temas de oficina disponibles">
      <h2 className="og-title">🏢 Temas de oficina (20)</h2>
      <p className="og-intro">
        Elige el aspecto visual de tu entorno de trabajo. Cada tema cambia los colores
        de fondo, acento, texto y el estilo del mobiliario.
      </p>
      <div className="og-grid">
        {OFFICE_THEMES.map(theme => (
          <ThemeCard
            key={theme.id}
            theme={theme}
            selected={selectedId === theme.id}
            onSelect={onSelect ?? (() => {})}
          />
        ))}
      </div>
      <p className="og-hint">
        Los cambios se aplican al instante en la oficina principal.
      </p>
    </div>
  )
}