/**
 * CustomizationPanel — filas de personalización dentro del panel de ajustes.
 *
 * Permite elegir:
 *   - El tipo de robot de escritorio (uno de los 20 de src/robotTypes.ts)
 *   - El tema de oficina (uno de los 20 de src/officeThemes.ts)
 *
 * Los cambios se aplican al instante: el color/emoji del jefe y la paleta
 * de la oficina se actualizan sin recargar.
 */

import React, { useCallback, useState } from 'react'
import { ROBOT_TYPES, getRobotType, type RobotType } from '../robotTypes'
import { OFFICE_THEMES, getOfficeTheme, applyThemeToDocument, type OfficeTheme } from '../officeThemes'
import { useT } from '../i18n'
import '../styles/settings.css'

interface CustomizationPanelProps {
  /** Id del tipo de robot actualmente seleccionado */
  robotTypeId: string
  /** Cambia el tipo de robot seleccionado */
  onRobotTypeChange: (id: string) => void
  /** Id del tema de oficina actualmente seleccionado */
  officeThemeId: string
  /** Cambia el tema de oficina seleccionado */
  onOfficeThemeChange: (id: string) => void
  /** Si los controles están deshabilitados (solo lectura, sim, etc.) */
  disabled?: boolean
}

function RobotChoice({ value, onChange, disabled, tr }: {
  value: string; onChange: (id: string) => void; disabled?: boolean; tr: ReturnType<typeof useT>
}) {
  const current = getRobotType(value)
  return (
    <div className="cp-row">
      <span className="cp-label" title={tr('ui.customization.robotType')}>{tr('ui.customization.robotType')}</span>
      <select
        className="cp-select"
        value={value}
        disabled={disabled}
        onChange={e => onChange(e.target.value)}
        aria-label={tr('ui.customization.robotType')}
      >
        {ROBOT_TYPES.map(r => (
          <option key={r.id} value={r.id} style={{ color: r.color }}>
            {r.emoji} {r.name}
          </option>
        ))}
      </select>
      <span className="cp-chip" style={{ background: current.color, color: '#000' }}>{current.emoji}</span>
      <span className="cp-note">{current.specialty}</span>
    </div>
  )
}

function ThemeChoice({ value, onChange, disabled, tr }: {
  value: string; onChange: (id: string) => void; disabled?: boolean; tr: ReturnType<typeof useT>
}) {
  const current = getOfficeTheme(value)
  return (
    <div className="cp-row">
      <span className="cp-label" title={tr('ui.customization.officeTheme')}>{tr('ui.customization.officeTheme')}</span>
      <select
        className="cp-select"
        value={value}
        disabled={disabled}
        onChange={e => onChange(e.target.value)}
        aria-label={tr('ui.customization.officeTheme')}
      >
        {OFFICE_THEMES.map(t => (
          <option key={t.id} value={t.id} style={{ color: t.accent }}>
            {t.name}
          </option>
        ))}
      </select>
      <span className="cp-chip" style={{ background: current.background, color: current.text }}>{current.name}</span>
      <span className="cp-note">{current.description}</span>
    </div>
  )
}

export default function CustomizationPanel({
  robotTypeId, onRobotTypeChange, officeThemeId, onOfficeThemeChange, disabled = false,
}: CustomizationPanelProps) {
  const tr = useT()

  // Cuando el tema cambia, se aplica al documento al instante
  const handleThemeChange = useCallback((id: string) => {
    onOfficeThemeChange(id)
    applyThemeToDocument(getOfficeTheme(id))
  }, [onOfficeThemeChange])

  return (
    <section className="cp-section" aria-label={tr('ui.customization.title')}>
      <div className="cp-section-title">{tr('ui.customization.title')}</div>

      <RobotChoice
        value={robotTypeId}
        onChange={onRobotTypeChange}
        disabled={disabled}
        tr={tr}
      />

      <ThemeChoice
        value={officeThemeId}
        onChange={handleThemeChange}
        disabled={disabled}
        tr={tr}
      />

      <div className="cp-note cp-hint">
        {tr('ui.customization.hint')}
      </div>
    </section>
  )
}