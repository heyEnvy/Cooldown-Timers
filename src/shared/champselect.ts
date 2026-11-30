/** The parts of a League client rune page we read and write. */
export interface RunePage {
  name?: string
  primaryStyleId: number
  subStyleId: number
  /** Keystone, 3 primary, 2 secondary, 3 stat shards. */
  selectedPerkIds: number[]
}

export interface ItemBlock {
  type: string
  items: { id: string; count: number }[]
}

/** What Import writes to the client. Also how the player's own build is saved, per champion and role. */
export interface Build {
  runes: RunePage | null
  spells: [number, number] | null
  items: ItemBlock[] | null
}

export interface ChampSelectState {
  championId: number
  championName: string
  /** The client's position name: top, jungle, middle, bottom, utility, or '' in blind pick. */
  position: string
  mapId: number
  spells: [number, number]
}

/** Names and icon URLs from the client's game data, for drawing a build. */
export interface Lookups {
  perks: Record<number, { name: string; icon: string }>
  /** Which rune tree each rune belongs to. */
  perkStyle: Record<number, number>
  champions: { id: number; name: string }[]
  styles: Record<number, { name: string; icon: string }>
  spells: Record<number, { name: string; icon: string }>
  items: Record<number, { name: string; icon: string }>
}

export interface ImportResult {
  applied: string[]
  failed: string[]
}

/** Rune pages and item sets the app writes carry this prefix, so it only ever replaces its own. */
export const PREFIX = '1v9'
export const FLASH = 4

export const buildKey = (championId: number, position: string) => `${championId}:${position || 'any'}`

export const POSITION_NAME: Record<string, string> = {
  top: 'Top', jungle: 'Jungle', middle: 'Mid', bottom: 'Bot', utility: 'Support',
}

/** Puts Flash on the key the player already has it on, so muscle memory survives the import. */
export function placeSpells(next: [number, number], current: [number, number]): [number, number] {
  const flashAt = current.indexOf(FLASH)
  const nextFlash = next.indexOf(FLASH)
  if (flashAt === -1 || nextFlash === -1 || flashAt === nextFlash) return next
  return [next[1], next[0]]
}

export const pageName = (champion: string, position: string) =>
  `${PREFIX}: ${champion}${POSITION_NAME[position] ? ` ${POSITION_NAME[position]}` : ''}`.slice(0, 25)

export interface ItemSet {
  title: string
  associatedChampions: number[]
  associatedMaps: number[]
  blocks: ItemBlock[]
  [key: string]: unknown
}

export interface ItemSetsPayload {
  accountId: number
  itemSets: ItemSet[]
  timestamp: number
  [key: string]: unknown
}

/** The player's sets with any earlier 1v9 set for this champion replaced by the new one. */
export function withItemSet(payload: ItemSetsPayload, set: ItemSet, championId: number): ItemSetsPayload {
  const others = payload.itemSets.filter((s) => !(s.title.startsWith(PREFIX) && s.associatedChampions.includes(championId)))
  return { ...payload, itemSets: [set, ...others], timestamp: Date.now() }
}

/** The player's own set for a champion in the client, ignoring the ones 1v9 wrote. */
export function ownItemSet(payload: ItemSetsPayload, championId: number): ItemSet | null {
  return payload.itemSets.find((s) => !s.title.startsWith(PREFIX) && s.associatedChampions.includes(championId)) ?? null
}
