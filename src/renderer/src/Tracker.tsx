import type { AbilityKey } from '../../shared/types'
import type { EnemyView } from '../../shared/view'
import { formatGameTime } from '../../shared/timers'
import { trackerSlots, type Slot } from './slots'
import { Icon } from './ui'
import type { TimerControls } from './App'

/** Every enemy on one screen: summoner spells, ult and marked abilities as big tiles. */
export function Tracker({ enemies, keysFor, timer }: {
  enemies: EnemyView[]
  keysFor: (apiName: string) => AbilityKey[]
  timer: TimerControls
}) {
  return (
    <div className="tracker">
      {enemies.map((e) => {
        const name = e.champion?.name ?? e.championName
        return (
          <div className={`track-row ${e.inLane ? 'lane' : ''}`} key={e.id}>
            <div className="track-who">
              <div className="portrait">
                <Icon src={e.champion?.icon ?? null} size={44} alt={name} />
                <span className="level">{e.level}</span>
              </div>
              <span className="track-name">{name}</span>
            </div>
            <div className="tiles">
              {trackerSlots(e, e.champion ? keysFor(e.champion.apiName) : []).map((s) => (
                <Tile key={s.id} slot={s} timer={timer} />
              ))}
            </div>
          </div>
        )
      })}
      <p className="track-hint">
        {timer
          ? 'Click a tile when you see it used. Click again to clear.'
          : 'Turn on Timers (custom games only) to time these. Mark abilities in Sheet to add them here.'}
      </p>
    </div>
  )
}

function Tile({ slot: s, timer }: { slot: Slot; timer: TimerControls }) {
  const upAt = timer?.timers[s.id]
  const timed = upAt !== undefined
  const clickable = !!timer && s.seconds !== null
  const title = [s.name, s.note, clickable ? (timed ? 'Click to clear' : "Click when it's used") : null].filter(Boolean).join('\n')

  return (
    <button
      type="button"
      className={`tile ${timed ? 'timed' : ''}`}
      disabled={!clickable}
      onClick={() => timer!.toggle(s.id, s.seconds!)}
      title={title}
      aria-label={`${s.name}${timed ? `, up at ${formatGameTime(upAt)}` : ''}`}
    >
      <span className="tile-icon">
        <Icon src={s.icon} size={40} alt="" />
        <span className={`tile-key ${s.label === 'R' ? 'ult' : ''}`}>{s.label}</span>
      </span>
      <span className="tile-value">{timed ? formatGameTime(upAt) : s.idle}</span>
    </button>
  )
}
