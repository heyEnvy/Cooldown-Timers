import type { Ability, AbilityKey } from '../../shared/types'
import type { EnemyView } from '../../shared/view'
import { abilitySeconds, basicRankAt, summonerSeconds } from '../../shared/timers'

/** One timeable thing on an enemy: a summoner spell or an ability form. */
export interface Slot {
  id: string
  label: string
  name: string
  icon: string | null
  /** Seconds a timer runs for, or null when it can't be timed (unknown rank, no single value). */
  seconds: number | null
  /** What to show when no timer is running. */
  idle: string
  note: string | null
}

export const summonerSlots = (e: EnemyView): Slot[] =>
  e.summoners.map((s, i) => {
    const seconds = summonerSeconds(s)
    return {
      id: `${e.id}:${i === 0 ? 'D' : 'F'}`,
      label: i === 0 ? 'D' : 'F',
      name: s.name,
      icon: s.icon,
      seconds,
      idle: seconds !== null ? String(seconds) : s.cooldown?.text ?? '?',
      note: null,
    }
  })

/** `index` is the form's position among the champion's abilities on that key (Jayce, Nidalee...). */
export function abilitySlot(e: EnemyView, a: Ability, index: number): Slot {
  const rank = a.key === 'R' ? e.ultRank : basicRankAt(e.level, e.ultRank)
  const seconds = abilitySeconds(a, rank)
  const note = a.key === 'R'
    ? (e.ultRank ? `Rank ${e.ultRank} from level ${e.level}` : 'Not learned before level 6')
    : `Rank ${rank} estimated from level ${e.level}`
  return {
    id: `${e.id}:${a.key}:${index}`,
    label: a.key,
    name: a.name,
    icon: a.icon,
    seconds,
    idle: seconds !== null ? String(seconds) : a.key === 'R' && !e.ultRank ? '–' : (a.recharge ?? a.cooldown)?.text ?? '–',
    note,
  }
}

/** The tracker row for an enemy: summoners, the ultimate, then the basic abilities you marked. */
export function trackerSlots(e: EnemyView, marked: AbilityKey[]): Slot[] {
  const abilities = e.champion?.abilities ?? []
  const first = (key: AbilityKey) => abilities.find((a) => a.key === key)
  const keys: AbilityKey[] = ['Q', 'W', 'E'].filter((k) => marked.includes(k as AbilityKey)) as AbilityKey[]
  const ult = first('R')
  return [
    ...summonerSlots(e),
    ...(ult ? [abilitySlot(e, ult, 0)] : []),
    ...keys.flatMap((k) => {
      const a = first(k)
      return a ? [abilitySlot(e, a, 0)] : []
    }),
  ]
}
