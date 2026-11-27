import { describe, expect, it } from 'vitest'
import type { Ability } from './types'
import { abilitySeconds, basicRankAt, formatGameTime, gameTimeNow, summonerSeconds } from './timers'

const ability = (ranks: number[] | null, recharge?: number[]): Ability => ({
  key: 'R', name: 'Ult', icon: '', range: null,
  cooldown: ranks ? { ranks, text: ranks.join(' / ') } : { ranks: null, text: 'varies' },
  recharge: recharge ? { ranks: recharge, text: recharge.join(' / ') } : null,
})

describe('timers', () => {
  it('formats game time as m:ss', () => {
    expect(formatGameTime(754.2)).toBe('12:34')
    expect(formatGameTime(5)).toBe('0:05')
    expect(formatGameTime(3600)).toBe('60:00')
  })

  it('advances the clock between polls', () => {
    expect(gameTimeNow({ gameTime: 100, at: 1000 }, 3500)).toBe(102.5)
  })

  it('picks the cooldown for the rank', () => {
    expect(abilitySeconds(ability([120, 100, 80]), 2)).toBe(100)
    expect(abilitySeconds(ability([120, 100, 80]), 0)).toBeNull()
    expect(abilitySeconds(ability([25, 23, 21, 19, 17]), 9)).toBe(17) // clamps to the last rank
    expect(abilitySeconds(ability([2], [20]), 1)).toBe(20) // ammo abilities use the charge time
    expect(abilitySeconds(ability(null), 1)).toBeNull()
  })

  it('estimates basic ability rank from level', () => {
    expect(basicRankAt(1, 0)).toBe(1)
    expect(basicRankAt(9, 1)).toBe(3)
    expect(basicRankAt(18, 3)).toBe(5)
  })

  it('only times summoners with a single cooldown', () => {
    expect(summonerSeconds({ name: 'Flash', icon: '', cooldown: { ranks: [300], text: '300' } })).toBe(300)
    expect(summonerSeconds({ name: 'Unleashed Teleport', icon: '', cooldown: { ranks: null, text: '330–240 (by level)' } })).toBeNull()
    expect(summonerSeconds({ name: '?', icon: null, cooldown: null })).toBeNull()
  })
})
