/**
 * The League client's local API (champion select, rune pages, item sets). The client writes its
 * port and password to a lockfile in its install folder while it runs.
 */
import { app } from 'electron'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { HttpError, localJson } from './local-https'
import {
  buildKey, ownItemSet, pageName, placeSpells, PREFIX, withItemSet,
  type Build, type ChampSelectState, type ImportResult, type ItemSetsPayload, type Lookups, type RunePage,
} from '../shared/champselect'

interface Creds { port: number; password: string }

const DEFAULT_DIR = 'C:\\Riot Games\\League of Legends'
const SEARCH_EVERY_MS = 15_000
let creds: Creds | null = null
let installDir = DEFAULT_DIR
let lastSearch = 0

async function readLockfile(dir: string): Promise<Creds | null> {
  try {
    // LeagueClient:<pid>:<port>:<password>:https
    const [, , port, password] = (await readFile(join(dir, 'lockfile'), 'utf8')).split(':')
    return port && password ? { port: Number(port), password } : null
  } catch {
    return null
  }
}

/** Where the running client lives, for installs outside the default folder. Slow (PowerShell), so rate-limited. */
function findClientDir(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "(Get-CimInstance Win32_Process -Filter \"Name='LeagueClientUx.exe'\" | Select-Object -First 1).ExecutablePath"],
    { windowsHide: true, timeout: 5000 }, (err, out) => resolve(err || !out.trim() ? null : dirname(out.trim())))
  })
}

async function connect(): Promise<Creds | null> {
  if (creds) return creds
  creds = await readLockfile(installDir)
  if (!creds && Date.now() - lastSearch > SEARCH_EVERY_MS) {
    lastSearch = Date.now()
    const dir = await findClientDir()
    if (dir) { installDir = dir; creds = await readLockfile(dir) }
  }
  return creds
}

/** A request to the client. A closed client drops the credentials so the next call finds the new ones. */
async function lcu<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const c = await connect()
  if (!c) throw new Error('League client not running')
  try {
    return await localJson<T>(c.port, path, { method, body, auth: c.password, timeout: 3000 })
  } catch (e) {
    if (!(e instanceof HttpError)) { creds = null; lookups = null }
    throw e
  }
}

// ---- game data: names and icons, fetched once per client session

let lookups: Lookups | null = null
let championNames: Record<number, string> = {}

/** Client asset paths, served without login by Community Dragon (lower-cased). */
const cdragon = (p: string) =>
  'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/' +
  p.replace(/^\/lol-game-data\/assets\//i, '').toLowerCase()

/** Game data from the client, or (offline demo) the same files from Community Dragon. */
export async function getLookups(offline = false): Promise<Lookups> {
  if (lookups) return lookups
  const get = <T,>(p: string): Promise<T> => offline ? fetch(cdragon(p)).then((r) => r.json() as Promise<T>) : lcu<T>(p)
  type Named = { id: number; name: string; iconPath: string }
  const [perks, styles, spells, items, champs] = await Promise.all([
    get<Named[]>('/lol-game-data/assets/v1/perks.json'),
    get<{ styles: (Named & { slots: { perks: number[] }[] })[] }>('/lol-game-data/assets/v1/perkstyles.json'),
    get<Named[]>('/lol-game-data/assets/v1/summoner-spells.json'),
    get<Named[]>('/lol-game-data/assets/v1/items.json'),
    get<{ id: number; name: string }[]>('/lol-game-data/assets/v1/champion-summary.json'),
  ])
  const table = (list: Named[]) => Object.fromEntries(list.map((x) => [x.id, { name: x.name, icon: cdragon(x.iconPath) }]))
  championNames = Object.fromEntries(champs.map((c) => [c.id, c.name]))
  const perkStyle = Object.fromEntries(styles.styles.flatMap((st) => st.slots.flatMap((sl) => sl.perks.map((p) => [p, st.id]))))
  lookups = {
    perks: table(perks), perkStyle, styles: table(styles.styles), spells: table(spells), items: table(items),
    // Real champions only; the summary also lists placeholder entries with negative ids.
    champions: champs.filter((c) => c.id > 0).map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name)),
  }
  return lookups
}

// ---- champion select

interface Session {
  localPlayerCellId: number
  myTeam: { cellId: number; championId: number; championPickIntent: number; assignedPosition: string; spell1Id: number; spell2Id: number }[]
}

let mapId = 11

/** The local player's pick, or null outside champion select or before they hover a champion. */
export async function readChampSelect(): Promise<ChampSelectState | null> {
  try {
    if (!(await connect())) return null
    const phase = await lcu<string>('/lol-gameflow/v1/gameflow-phase')
    if (phase !== 'ChampSelect') return null
    const session = await lcu<Session>('/lol-champ-select/v1/session')
    const me = session.myTeam.find((p) => p.cellId === session.localPlayerCellId)
    const championId = me ? me.championId || me.championPickIntent : 0
    if (!me || !championId) return { championId: 0, championName: '', position: me?.assignedPosition ?? '', mapId, spells: [me?.spell1Id ?? 0, me?.spell2Id ?? 0] }
    await getLookups()
    mapId = (await lcu<{ map?: { id: number } }>('/lol-gameflow/v1/session').catch(() => ({ map: undefined }))).map?.id ?? 11
    return { championId, championName: championNames[championId] ?? `Champion ${championId}`, position: me.assignedPosition ?? '', mapId, spells: [me.spell1Id, me.spell2Id] }
  } catch {
    return null
  }
}

// ---- saved builds: one per champion and role, in the app's data folder

const storeFile = () => join(app.getPath('userData'), 'builds.json')
function loadStore(): Record<string, Build> {
  try { return JSON.parse(readFileSync(storeFile(), 'utf8')) } catch { return {} }
}
const saveStore = (s: Record<string, Build>) => writeFileSync(storeFile(), JSON.stringify(s, null, 1))

/** The player's own saved build for this champion and role, if any. */
export const loadMine = (cs: ChampSelectState): Build | null => loadStore()[buildKey(cs.championId, cs.position)] ?? null

async function writeRunes(cs: ChampSelectState, runes: RunePage) {
  const pages = await lcu<(RunePage & { id: number; name: string; isDeletable: boolean })[]>('/lol-perks/v1/pages')
  for (const old of pages.filter((pg) => pg.isDeletable && pg.name.startsWith(PREFIX))) await lcu(`/lol-perks/v1/pages/${old.id}`, 'DELETE')
  try {
    await lcu('/lol-perks/v1/pages', 'POST', {
      name: pageName(cs.championName, cs.position), primaryStyleId: runes.primaryStyleId, subStyleId: runes.subStyleId,
      selectedPerkIds: runes.selectedPerkIds, current: true,
    })
  } catch (e) {
    // The client refuses a new page when every slot is taken. Only pages named 1v9... are ever replaced.
    if (e instanceof HttpError && e.status === 400) throw new Error(`no free rune page slot (delete one, or rename one to start with "${PREFIX}")`)
    throw e
  }
}

async function writeItemSet(cs: ChampSelectState, blocks: Build['items'] & {}) {
  const me = await lcu<{ summonerId: number }>('/lol-summoner/v1/current-summoner')
  const path = `/lol-item-sets/v1/item-sets/${me.summonerId}/sets`
  const payload = await lcu<ItemSetsPayload>(path)
  await lcu(path, 'PUT', withItemSet(payload, {
    title: pageName(cs.championName, cs.position), associatedChampions: [cs.championId], associatedMaps: [cs.mapId],
    blocks, map: 'any', mode: 'any', type: 'custom', sortrank: 0, startedFrom: 'blank', preferredItemSlots: [], uid: randomUUID(),
  }, cs.championId))
}

/** Applies each part of the build that it has. One failing part doesn't stop the others. */
export async function importBuild(cs: ChampSelectState, build: Build): Promise<ImportResult> {
  const result: ImportResult = { applied: [], failed: [] }
  const step = async (label: string, run: () => Promise<unknown>) => {
    try { await run(); result.applied.push(label) } catch (e) { result.failed.push(`${label}: ${(e as Error).message}`) }
  }
  if (build.runes) await step('runes', () => writeRunes(cs, build.runes!))
  if (build.spells) {
    const [spell1Id, spell2Id] = placeSpells(build.spells, cs.spells)
    await step('summoner spells', () => lcu('/lol-champ-select/v1/session/my-selection', 'PATCH', { spell1Id, spell2Id }))
  }
  if (build.items?.length) await step('item set', () => writeItemSet(cs, build.items!))
  return result
}

/** Copies the client's current rune page and spells, and the player's own item set for this champion. */
export async function saveMine(cs: ChampSelectState): Promise<Build> {
  const page = await lcu<RunePage>('/lol-perks/v1/currentpage')
  const me = await lcu<{ summonerId: number }>('/lol-summoner/v1/current-summoner')
  const sets = await lcu<ItemSetsPayload>(`/lol-item-sets/v1/item-sets/${me.summonerId}/sets`).catch(() => null)
  const store = loadStore(), key = buildKey(cs.championId, cs.position)
  const build: Build = {
    runes: { primaryStyleId: page.primaryStyleId, subStyleId: page.subStyleId, selectedPerkIds: page.selectedPerkIds },
    spells: cs.spells[0] && cs.spells[1] ? cs.spells : null,
    items: (sets && ownItemSet(sets, cs.championId)?.blocks) ?? store[key]?.items ?? null,
  }
  saveStore({ ...store, [key]: build })
  return build
}
