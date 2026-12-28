/**
 * RobotGallery — muestra los 20 tipos de robot disponibles con su color,
 * emoji, especialidad y una ficha vista previa.
 */

import React from 'react'
import { ROBOT_TYPES, RobotType } from '../robotTypes'
import '../styles/office.css'

interface RobotGalleryProps {
  /** Tipo de robot seleccionado actualmente (para resaltar su ficha) */
  selectedId?: string
  /** Al hacer clic en un tipo de robot */
  onSelect?: (id: string) => void
}

const RobotCard: React.FC<{ robot: RobotType; selected: boolean; onSelect: (id: string) => void }> = ({
  robot, selected, onSelect,
}) => (
  <button
    type="button"
    className={`rg-card${selected ? ' rg-selected' : ''}`}
    onClick={() => onSelect(robot.id)}
    aria-pressed={selected}
    title={robot.description}
  >
    <div className="rg-badge" style={{ background: robot.color }}>{robot.emoji}</div>
    <div className="rg-name">{robot.name}</div>
    <div className="rg-role">{robot.role}</div>
    <div className="rg-specialty">{robot.specialty}</div>
    <div className="rg-description">{robot.description}</div>
  </button>
)

export default function RobotGallery({ selectedId, onSelect }: RobotGalleryProps) {
  return (
    <div className="robot-gallery" role="region" aria-label="Tipos de robot disponibles">
      <h2 className="rg-title">🤖 Tipos de robot (20)</h2>
      <p className="rg-intro">
        Elige el tipo de robot que quieres como compañero de escritorio. Cada uno tiene su
        color, emoji y especialidad.
      </p>
      <div className="rg-grid">
        {ROBOT_TYPES.map(robot => (
          <RobotCard
            key={robot.id}
            robot={robot}
            selected={selectedId === robot.id}
            onSelect={onSelect ?? (() => {})}
          />
        ))}
      </div>
      <p className="rg-hint">
        Los colores coinciden con los de la oficina: elige el que mejor represente tu rol.
      </p>
    </div>
  )
}