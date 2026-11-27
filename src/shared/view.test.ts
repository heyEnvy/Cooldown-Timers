import { describe, expect, it } from 'vitest'
import data from '../../data/game-data.json'
import type { GameData, LiveGame } from './types'
import { buildEnemies, hasLaneView, ultRankAt } from './view'
import { DEMO_GAME } from './demo'

const gameData = data as GameData

const withMyPosition = (position: string): LiveGame => ({
  ...DEMO_GAME,
  allPlayers: DEMO_GAME.allPlayers.map((p) => (p.riotId === 'You#DEMO' ? { ...p, position } : p)),
})

describe('buildEnemies', () => {
  it('returns the five enemies with champion and summoner data', () => {
    const { enemies } = buildEnemies(DEMO_GAME, gameData)
    expect(enemies.map((e) => e.champion?.name)).toEqual(['Yone', 'Wukong', 'Yasuo', "Kai'Sa", 'Leona'])
    for (const e of enemies) {
      expect(e.summoners.map((s) => s.cooldown)).not.toContain(null)
    }
    expect(enemies[1].summoners[1].name).toBe('Smite')
  })

  it('marks your lane opponent', () => {
    expect(buildEnemies(DEMO_GAME, gameData).enemies.filter((e) => e.inLane).map((e) => e.championName)).toEqual(['Yasuo'])
    expect(buildEnemies(withMyPosition('UTILITY'), gameData).enemies.filter((e) => e.inLane).map((e) => e.championName))
      .toEqual(["Kai'Sa", 'Leona'])
  })

  it('has no lane view for junglers or when positions are unknown', () => {
    expect(hasLaneView(buildEnemies(withMyPosition('JUNGLE'), gameData).enemies)).toBe(false)
    expect(hasLaneView(buildEnemies(withMyPosition(''), gameData).enemies)).toBe(false)
  })

  it('shows the blue team as enemies when you are on red', () => {
    const red: LiveGame = { ...DEMO_GAME, activePlayer: { riotId: 'Enemy3#DEMO' } }
    expect(buildEnemies(red, gameData).enemies.map((e) => e.championName)).toEqual(['Garen', 'Lee Sin', 'Ahri', 'Jinx', 'Thresh'])
  })

  it('identifies you by summonerName on clients without riotId', () => {
    const old: LiveGame = {
      ...DEMO_GAME,
      activePlayer: { summonerName: 'Enemy3' },
      allPlayers: DEMO_GAME.allPlayers.map(({ riotId, ...p }) => ({ ...p, summonerName: riotId!.split('#')[0] })),
    }
    const { me, enemies } = buildEnemies(old, gameData)
    expect(me?.championName).toBe('Yasuo')
    expect(enemies[0].championName).toBe('Garen')
  })

  it("shows no enemies instead of guessing when you can't be found", () => {
    const unknown: LiveGame = { ...DEMO_GAME, activePlayer: { riotId: 'Nobody#XYZ' } }
    expect(buildEnemies(unknown, gameData)).toEqual({ me: null, enemies: [] })
  })

  it('estimates ultimate rank from level', () => {
    expect([1, 5, 6, 10, 11, 15, 16, 18].map(ultRankAt)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })
})
