import type { Ability, Summoner } from './types'
import type { EnemyView } from './view'

/** Where the game clock was at a known moment, so the current game time can be worked out between polls. */
export interface GameClock {
  gameTime: number
  at: number
}

export const gameTimeNow = (clock: GameClock, now = Date.now()) => clock.gameTime + (now - clock.at) / 1000

/** Seconds until a summoner spell is back, or null when the wiki value isn't a single number. */
export function summonerSeconds(s: EnemyView['summoners'][number]): number | null {
  const ranks = (s as Summoner).cooldown?.ranks
  return ranks?.length === 1 ? ranks[0] : null
}

/** Seconds until an ultimate is back at the given rank (1-3), or null when unknown. */
export function ultSeconds(a: Ability, rank: number): number | null {
  const ranks = (a.recharge ?? a.cooldown)?.ranks
  if (!ranks?.length) return null
  if (ranks.length === 1) return ranks[0]
  return rank >= 1 && rank <= ranks.length ? ranks[rank - 1] : null
}

/** 754.2 -> "12:34" */
export function formatGameTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
