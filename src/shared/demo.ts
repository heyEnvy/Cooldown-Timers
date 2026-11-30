import type { LiveGame, LivePlayer } from './types'
import type { ChampSelectState } from './champselect'

const spell = (id: string, name: string) => ({ displayName: name, rawDisplayName: `GeneratedTip_SummonerSpell_${id}_DisplayName` })

function player(apiName: string, championName: string, team: string, position: string, level: number,
  s1: [string, string], s2: [string, string], riotId: string): LivePlayer {
  return {
    championName, rawChampionName: `game_character_displayname_${apiName}`, level, position, team, riotId,
    summonerSpells: { summonerSpellOne: spell(...s1), summonerSpellTwo: spell(...s2) },
  }
}

const FLASH: [string, string] = ['SummonerFlash', 'Flash']

/** A sample match (you're Ahri mid) for previewing the app without a game running. */
export const DEMO_GAME: LiveGame = {
  activePlayer: { riotId: 'You#DEMO' },
  allPlayers: [
    player('Garen', 'Garen', 'ORDER', 'TOP', 9, FLASH, ['SummonerTeleport', 'Teleport'], 'Ally1#DEMO'),
    player('LeeSin', 'Lee Sin', 'ORDER', 'JUNGLE', 10, FLASH, ['SummonerSmite', 'Smite'], 'Ally2#DEMO'),
    player('Ahri', 'Ahri', 'ORDER', 'MIDDLE', 11, FLASH, ['SummonerDot', 'Ignite'], 'You#DEMO'),
    player('Jinx', 'Jinx', 'ORDER', 'BOTTOM', 9, FLASH, ['SummonerHeal', 'Heal'], 'Ally3#DEMO'),
    player('Thresh', 'Thresh', 'ORDER', 'UTILITY', 8, FLASH, ['SummonerDot', 'Ignite'], 'Ally4#DEMO'),
    player('Yone', 'Yone', 'CHAOS', 'TOP', 10, FLASH, ['SummonerTeleport', 'Teleport'], 'Enemy1#DEMO'),
    player('MonkeyKing', 'Wukong', 'CHAOS', 'JUNGLE', 9, FLASH, ['SummonerSmite', 'Smite'], 'Enemy2#DEMO'),
    player('Yasuo', 'Yasuo', 'CHAOS', 'MIDDLE', 11, FLASH, ['SummonerDot', 'Ignite'], 'Enemy3#DEMO'),
    player('Kaisa', "Kai'Sa", 'CHAOS', 'BOTTOM', 8, FLASH, ['SummonerHeal', 'Heal'], 'Enemy4#DEMO'),
    player('Leona', 'Leona', 'CHAOS', 'UTILITY', 7, FLASH, ['SummonerExhaust', 'Exhaust'], 'Enemy5#DEMO'),
  ],
}

/** Your pick in the sample game (Ahri mid, Flash + Ignite), for previewing runes and build. */
export const DEMO_PICK: ChampSelectState = { championId: 103, championName: 'Ahri', position: 'middle', mapId: 11, spells: [4, 14] }
