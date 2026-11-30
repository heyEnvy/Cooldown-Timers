export type AbilityKey = 'Q' | 'W' | 'E' | 'R'

/** A number per rank, or null when the wiki value isn't a plain per-rank number (shown as text instead). */
export interface Values {
  ranks: number[] | null
  text: string
}

export interface Ability {
  key: AbilityKey
  name: string
  icon: string
  cooldown: Values | null
  /** Ammo/charge abilities (Corki R, Akshan E...): time to regain one charge. */
  recharge: Values | null
  range: string | null
}

export interface Champion {
  name: string
  apiName: string
  icon: string
  /** Main form first; other forms only when their cooldown differs. */
  abilities: Ability[]
}

export interface Summoner {
  name: string
  icon: string
  cooldown: Values
}

export interface GameData {
  fetchedAt: string
  champions: Record<string, Champion>
  summoners: Record<string, Summoner>
}

/** The subset of the Live Client Data API (https://127.0.0.1:2999/liveclientdata/allgamedata) we read. */
export interface LivePlayer {
  championName: string
  rawChampionName: string
  level: number
  position: string
  team: 'ORDER' | 'CHAOS' | string
  // Older clients send only summonerName; current ones add the riotId fields.
  riotId?: string
  riotIdGameName?: string
  riotIdTagLine?: string
  summonerName?: string
  summonerSpells: {
    summonerSpellOne: { displayName: string; rawDisplayName: string }
    summonerSpellTwo: { displayName: string; rawDisplayName: string }
  }
}

export interface LiveGame {
  activePlayer: Pick<LivePlayer, 'riotId' | 'riotIdGameName' | 'riotIdTagLine' | 'summonerName'>
  allPlayers: LivePlayer[]
}

export type GameStatus =
  | { state: 'waiting' }
  | { state: 'champ-select'; champSelect: import('./champselect').ChampSelectState }
  | { state: 'live'; game: LiveGame }
