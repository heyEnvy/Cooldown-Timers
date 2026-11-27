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

/**
 * Basic ability ranks aren't visible, so assume the points not spent on R are spread evenly
 * over Q, W and E. Level 1 -> 1, level 9 (R1) -> 3, level 18 (R3) -> 5.
 */
export function basicRankAt(level: number, ultRank: number): number {
  return Math.min(5, Math.max(1, Math.ceil((level - ultRank) / 3)))
}

/** Seconds until an ability is back at the given rank, or null when unknown. Ammo abilities use the charge time. */
export function abilitySeconds(a: Ability, rank: number): number | null {
  const ranks = (a.recharge ?? a.cooldown)?.ranks
  if (!ranks?.length) return null
  if (ranks.length === 1) return ranks[0]
  return rank >= 1 ? ranks[Math.min(rank, ranks.length) - 1] : null
}

/** 754.2 -> "12:34" */
export function formatGameTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
