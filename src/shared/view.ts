import type { Champion, GameData, LiveGame, LivePlayer, Summoner } from './types'

export interface EnemyView {
  id: string
  champion: Champion | null
  championName: string
  level: number
  position: string
  summoners: (Summoner | { name: string; icon: null; cooldown: null })[]
  /** 1-3 once they can have it, 0 before level 6. Assumes R is taken at 6/11/16. */
  ultRank: number
  /** True when this enemy is your lane opponent. */
  inLane: boolean
}

// Live API internal ids -> wiki names, for spells whose English name differs or isn't sent.
const SUMMONER_IDS: Record<string, string> = {
  SummonerFlash: 'Flash', SummonerDot: 'Ignite', SummonerHeal: 'Heal', SummonerBarrier: 'Barrier',
  SummonerExhaust: 'Exhaust', SummonerBoost: 'Cleanse', SummonerHaste: 'Ghost', SummonerTeleport: 'Teleport',
  S12_SummonerTeleportUpgrade: 'Unleashed Teleport', SummonerSmite: 'Smite', SummonerMana: 'Clarity',
  SummonerSnowball: 'Mark', SummonerFlashPerksHextechFlashtraptionV2: 'Hexflash',
}

/** Who counts as your lane opponent, by your position. Jungle (or no position) means everyone. */
const LANE_OPPONENTS: Record<string, string[]> = {
  TOP: ['TOP'], MIDDLE: ['MIDDLE'], BOTTOM: ['BOTTOM', 'UTILITY'], UTILITY: ['BOTTOM', 'UTILITY'],
}

const POSITION_ORDER = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']

export const POSITION_LABEL: Record<string, string> = {
  TOP: 'Top', JUNGLE: 'Jungle', MIDDLE: 'Mid', BOTTOM: 'Bot', UTILITY: 'Support',
}

function findChampion(data: GameData, p: LivePlayer): Champion | null {
  const apiName = p.rawChampionName?.replace(/^game_character_displayname_/, '')
  if (apiName && data.champions[apiName]) return data.champions[apiName]
  return Object.values(data.champions).find((c) => c.name === p.championName) ?? null
}

function findSummoner(data: GameData, spell: { displayName: string; rawDisplayName: string }): EnemyView['summoners'][number] {
  const id = spell.rawDisplayName?.match(/SummonerSpell_(\w+?)_DisplayName/)?.[1]
  const name = (id && SUMMONER_IDS[id]) || spell.displayName
  return data.summoners[name] ?? data.summoners[spell.displayName] ?? { name: spell.displayName, icon: null, cooldown: null }
}

const playerId = (p: { riotId?: string; summonerName?: string }) => p.riotId || p.summonerName || ''

export function ultRankAt(level: number): number {
  return level >= 16 ? 3 : level >= 11 ? 2 : level >= 6 ? 1 : 0
}

export function buildEnemies(game: LiveGame, data: GameData): { me: LivePlayer | null; enemies: EnemyView[] } {
  const me = game.allPlayers.find((p) => playerId(p) === playerId(game.activePlayer)) ?? null
  const myTeam = me?.team ?? 'ORDER'
  const laneTargets = me ? LANE_OPPONENTS[me.position] : undefined

  const enemies = game.allPlayers
    .filter((p) => p.team !== myTeam)
    .sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position))
    .map((p, i): EnemyView => ({
      id: `${playerId(p)}#${i}`,
      champion: findChampion(data, p),
      championName: p.championName,
      level: p.level,
      position: p.position,
      summoners: [findSummoner(data, p.summonerSpells.summonerSpellOne), findSummoner(data, p.summonerSpells.summonerSpellTwo)],
      ultRank: ultRankAt(p.level),
      inLane: !!laneTargets?.includes(p.position),
    }))

  return { me, enemies }
}

/** Lane mode only makes sense when we know your lane and at least one enemy matches it. */
export function hasLaneView(enemies: EnemyView[]): boolean {
  return enemies.some((e) => e.inLane)
}
