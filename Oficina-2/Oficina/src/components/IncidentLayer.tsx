/**
 * IncidentLayer — everything incident mode draws over the room.
 *
 * Rendered as siblings inside .room-container (a fragment, not a wrapper)
 * so each piece keeps its own z-index against furniture and agents:
 *   - the "days since last incident" sign (every mode; number is live)
 *   - a red room tint that pulses (incident only), after a short dark red
 *     alarm burst as the incident starts
 *   - a beacon above the door with a sweeping light cone (incident only)
 *   - a pizza tower on the bar that grows with the incident
 * The alarm on the wall screen is RoomLife's.
 */

import React, { useEffect, useSyncExternalStore } from 'react'
import { useIncident, daysSinceLastIncident, shouldPlayAlarm } from '../incident'
import {
  incidentAssetUrl, probeIncidentAssets, subscribeIncidentAssets, type IncidentAssetName,
} from '../incidentAssets'
import { useT } from '../i18n'
import { FURNITURE, SPRITES, WALL, onStage, widthOf } from '../station'

/** Live asset URL for a slot (re-renders when a probe confirms the real art). */
function useIncidentAsset(name: IncidentAssetName): string | null {
  return useSyncExternalStore(subscribeIncidentAssets, () => incidentAssetUrl(name), () => incidentAssetUrl(name))
}

// Where things hang on the station's walls (% of the room)
const DOOR_BEACON = onStage(WALL.beacon)
const DAYS_SIGN = onStage(WALL.sign)
const COUNTER = onStage(WALL.counter) // the bar, between the coffee machine and the vending machine
// Beside the coffee machine: before it, behind whoever stands at the bar
const ON_COUNTER = FURNITURE.find(f => f.id === 'coffee')!.zIndex + 1

const DaysSinceSign: React.FC<{ days: number; incident: boolean }> = ({ days, incident }) => {
  const tr = useT()
  const src = useIncidentAsset('daysSign')
  if (!src) return null
  const n = incident ? 0 : days
  const size = n >= 100 ? ' three' : n >= 10 ? ' two' : ''
  return (
    <div
      className={`days-sign${incident ? ' incident' : ''}`}
      style={{ left: `${DAYS_SIGN.x}%`, top: `${DAYS_SIGN.y}%`, width: `${widthOf(SPRITES['days-sign'])}%` }}
      title={incident ? tr('ui.incident.daysSignNow') : tr('ui.incident.daysSignTitle', { days })}
    >
      <img src={src} alt={tr('ui.incident.daysSign')} draggable={false} />
      <span className={`days-sign-digits${size}`}>{n}</span>
    </div>
  )
}

const IncidentLayer: React.FC = () => {
  const tr = useT()
  const incident = useIncident()
  const active = incident.variant === 'incident'

  const beacon = useIncidentAsset('beacon')
  const beaconLit = useIncidentAsset('beaconLit')

  // Pizza arrives in tiers as the incident drags on
  const minutes = active && incident.startedAt ? (Date.now() - incident.startedAt) / 60_000 : 0
  const pizzaSlot: IncidentAssetName = minutes < 10 ? 'pizzaTower0' : minutes < 30 ? 'pizzaTower1' : 'pizzaTower2'
  const pizza = useIncidentAsset(pizzaSlot)

  // Why: one probe per slot per page load — resolves the real art when it lands in public/
  useEffect(() => { void probeIncidentAssets() }, [])

  const days = daysSinceLastIncident()

  return (
    <>
      <DaysSinceSign days={days} incident={active} />

      {active && (
        <>
          {/* Red room tint — above everything incl. agents, below the boss effect */}
          <div className="room-tint" aria-hidden="true" />
          {/* Alarm burst: three slow dark red flashes as prod goes down (keyed so each incident gets its own) */}
          {shouldPlayAlarm(incident, Date.now()) && (
            <div key={incident.startedAt} className="room-alarm" aria-hidden="true" />
          )}

          {/* Beacon over the door: CSS light cone sweep + two alternating frames */}
          <div className="incident-beacon-sweep" style={{ left: `${DOOR_BEACON.x}%`, top: `${DOOR_BEACON.y}%` }} aria-hidden="true" />
          <div className="incident-beacon" style={{ left: `${DOOR_BEACON.x}%`, top: `${DOOR_BEACON.y}%` }} title={tr('ui.incident.beacon')}>
            {beacon && <img className="frame-a" src={beacon} alt="" draggable={false} />}
            {beaconLit && <img className="frame-b" src={beaconLit} alt="" draggable={false} />}
          </div>

          {/* Empty until the pizza has been drawn */}
          {pizza && (
            <img className="incident-pizza" src={pizza} alt={tr('ui.incident.pizza')} draggable={false}
              style={{ left: `${COUNTER.x}%`, top: `${COUNTER.y}%`, zIndex: ON_COUNTER }} />
          )}
        </>
      )}
    </>
  )
}

export default IncidentLayer
