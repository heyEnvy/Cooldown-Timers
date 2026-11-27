import type { Ability, AbilityKey } from '../../shared/types'
import { POSITION_LABEL, type EnemyView } from '../../shared/view'
import { formatGameTime } from '../../shared/timers'
import { abilitySlot, summonerSlots } from './slots'
import { ChevronGlyph, Icon } from './ui'
import type { TimerControls } from './App'

const KEYS: AbilityKey[] = ['Q', 'W', 'E', 'R']

/** One enemy with every ability per rank. Q/W/E clicks mark abilities for the Tracker. */
export function EnemyCard(props: {
  enemy: EnemyView
  open: boolean
  collapsible: boolean
  onToggleOpen: () => void
  marked: AbilityKey[]
  onToggleMark: (key: AbilityKey) => void
  timer: TimerControls
}) {
  const { enemy: e, open, collapsible, timer } = props
  const name = e.champion?.name ?? e.championName
  const abilities = e.champion ? KEYS.flatMap((k) => e.champion!.abilities.filter((a) => a.key === k)) : []

  return (
    <section className={`card ${e.inLane ? 'lane' : ''}`}>
      <div
        className={`card-head ${collapsible ? 'clickable' : ''}`}
        onClick={collapsible ? props.onToggleOpen : undefined}
        title={collapsible ? (open ? 'Hide abilities' : 'Show abilities') : undefined}
      >
        <Icon src={e.champion?.icon ?? null} size={40} alt={name} />
        <div className="who">
          <div className="name">{name}</div>
          <div className="meta">
            Lv {e.level}
            {POSITION_LABEL[e.position] ? ` · ${POSITION_LABEL[e.position]}` : ''}
            {e.inLane ? ' · your lane' : ''}
          </div>
        </div>
        <div className="summoners">
          {summonerSlots(e).map((s) => {
            const upAt = timer?.timers[s.id]
            const clickable = !!timer && s.seconds !== null
            return (
              <button
                type="button"
                key={s.id}
                className={`summoner ${upAt !== undefined ? 'timed' : ''}`}
                disabled={!clickable}
                title={clickable ? `${s.name}: ${upAt !== undefined ? 'click to clear' : "click when it's used"}` : s.name}
                onClick={(ev) => { ev.stopPropagation(); timer!.toggle(s.id, s.seconds!) }}
              >
                <Icon src={s.icon} size={28} alt={s.name} />
                <span>{upAt !== undefined ? formatGameTime(upAt) : s.seconds !== null ? `${s.idle}s` : s.idle}</span>
              </button>
            )
          })}
        </div>
        {collapsible && <span className="chevron"><ChevronGlyph open={open} /></span>}
      </div>

      {open && e.champion && (
        <div className="abilities">
          {abilities.map((a) => {
            const index = e.champion!.abilities.filter((x) => x.key === a.key).indexOf(a)
            if (a.key !== 'R') {
              const marked = props.marked.includes(a.key)
              return (
                <AbilityRow
                  key={`${a.key}-${index}`}
                  ability={a}
                  ultRank={null}
                  emphasized={marked}
                  onClick={() => props.onToggleMark(a.key)}
                  hint={marked ? 'Click to remove from the Tracker' : 'Click to add to the Tracker'}
                />
              )
            }
            const slot = abilitySlot(e, a, index)
            const clickable = !!timer && slot.seconds !== null
            const upAt = timer?.timers[slot.id]
            return (
              <AbilityRow
                key={`R-${index}`}
                ability={a}
                ultRank={e.ultRank}
                emphasized
                upAt={upAt}
                onClick={clickable ? () => timer!.toggle(slot.id, slot.seconds!) : undefined}
                hint={clickable ? (upAt !== undefined ? 'Click to clear' : "Click when it's used") : slot.note}
              />
            )
          })}
        </div>
      )}
      {open && !e.champion && <p className="missing">No wiki data for {e.championName}. Run npm run update-data.</p>}
    </section>
  )
}

function AbilityRow({ ability: a, ultRank, emphasized, onClick, upAt, hint }: {
  ability: Ability
  ultRank: number | null
  emphasized: boolean
  onClick?: () => void
  upAt?: number
  hint?: string | null
}) {
  const cd = a.recharge ?? a.cooldown
  const tooltip = [a.name, a.range ? `Range: ${a.range}` : null, a.recharge ? 'Time per charge' : null, hint]
    .filter(Boolean).join('\n')

  return (
    <div
      className={`ability ${emphasized ? 'key' : ''} ${onClick ? 'clickable' : ''}`}
      onClick={onClick}
      title={tooltip}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onClick() } } : undefined}
    >
      <Icon src={a.icon} size={28} alt={a.name} />
      <span className="slot">{a.key}</span>
      <span className="ability-name">{a.name}</span>
      <span className="cds">
        {upAt !== undefined ? (
          <span className="up-at">up {formatGameTime(upAt)}</span>
        ) : cd?.ranks ? (
          <>
            {cd.ranks.map((v, i) => (
              <span key={i} className={ultRank !== null && cd.ranks!.length === 3 ? (i + 1 === ultRank ? 'now' : 'dim') : ''}>
                {i > 0 && <span className="sep">/</span>}
                {v}
              </span>
            ))}
            <span className="unit">s</span>
          </>
        ) : (
          <span className="text">{cd?.text ?? '–'}</span>
        )}
      </span>
    </div>
  )
}
