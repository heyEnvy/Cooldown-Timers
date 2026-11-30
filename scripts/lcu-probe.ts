// Read-only check of the League client endpoints 1v9.lol uses. Changes nothing in the client.
//   npx tsx scripts/lcu-probe.ts   (with the League client open; in champion select for the pick checks)
import { readFileSync } from 'node:fs'
import { localJson } from '../src/main/local-https'

const dir = process.argv[2] ?? 'C:\Riot Games\League of Legends'
const [, , port, password] = readFileSync(`${dir}\lockfile`, 'utf8').split(':')
const get = <T>(path: string) => localJson<T>(Number(port), path, { auth: password, timeout: 5000 })
const show = async (label: string, path: string, pick: (x: any) => unknown = (x) => x) => {
  try { console.log(`ok   ${label}:`, JSON.stringify(pick(await get(path))).slice(0, 300)) }
  catch (e) { console.log(`FAIL ${label}: ${(e as Error).message}`) }
}

await show('phase', '/lol-gameflow/v1/gameflow-phase')
await show('summoner', '/lol-summoner/v1/current-summoner', (x) => ({ summonerId: x.summonerId }))
await show('perks.json', '/lol-game-data/assets/v1/perks.json', (x) => x.slice(0, 1))
await show('perkstyles.json', '/lol-game-data/assets/v1/perkstyles.json', (x) => x.styles.map((s: any) => s.id))
await show('summoner-spells.json', '/lol-game-data/assets/v1/summoner-spells.json', (x) => x.slice(0, 1))
await show('items.json', '/lol-game-data/assets/v1/items.json', (x) => x.length)
await show('rune pages', '/lol-perks/v1/pages', (x) => x.map((p: any) => [p.name, p.isDeletable]))
await show('current page', '/lol-perks/v1/currentpage', (x) => [x.primaryStyleId, x.subStyleId, x.selectedPerkIds])
await show('Ahri mid suggestion', '/lol-perks/v1/recommended-pages/champion/103/position/middle/map/11',
  (x) => x.slice(0, 1).map((p: any) => ({ keys: Object.keys(p), perks: p.perks?.length, spells: p.summonerSpellIds })))
await show('champ select', '/lol-champ-select/v1/session', (x) => x.myTeam?.find((p: any) => p.cellId === x.localPlayerCellId))
