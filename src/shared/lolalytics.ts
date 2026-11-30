/**
 * Master+ ranked stats from lolalytics.com, read from the same data feed its website uses
 * (a1.lolalytics.com for builds, a3 for matchups). It is not a public API, so everything here
 * reads defensively: a missing field becomes an empty list, not a crash.
 */

export interface Option {
  ids: number[]
  /** Win rate and pick rate in percent, and the number of games. */
  wr: number
  pr: number
  n: number
}

export interface RuneOption extends Option {
  /** Keystone, 3 primary, 2 secondary, 3 stat shards, as the client wants them. */
  perks: number[]
}

export interface Pair<T extends Option> {
  popular: T | null
  best: T | null
}

export interface ChampStats {
  patch: string
  lane: string
  wr: number
  n: number
  /** Set when the stats are for one matchup. */
  vs: { wr: number; n: number } | null
  runes: Pair<RuneOption>
  spells: Option[]
  skills: Pair<Option & { order: string }>
  start: Option[]
  boots: Option[]
  /** First, second, third and fourth item (not counting boots): the options, most picked first. */
  slots: Option[][]
}

/** Lolalytics' name for a champion: lower case, letters only, with two exceptions. */
export function slug(name: string): string {
  const s = name.toLowerCase().replace(/[^a-z]/g, '')
  return ({ nunuwillump: 'nunu', renataglasc: 'renata' } as Record<string, string>)[s] ?? s
}

/** Client position -> lolalytics lane. Blind pick has no position: lolalytics then uses the champion's usual lane. */
export const LANE: Record<string, string> = { top: 'top', jungle: 'jungle', middle: 'middle', bottom: 'bottom', utility: 'support' }

export function statsUrl(champion: string, position: string, vs?: string): string {
  const lane = LANE[position] ?? 'all'
  const q = `ep=build-full&v=1&c=${slug(champion)}&lane=${lane}&tier=master_plus&queue=ranked&region=all`
  return vs ? `https://a3.lolalytics.com/mega/?${q}&vs=${slug(vs)}&vslane=${lane}` : `https://a1.lolalytics.com/mega/?${q}`
}

/** Fewer than this many games and an option isn't shown as "highest win rate" at all: it's noise. */
const MIN_GAMES = 30

/** True when the highest win rate option rests on far fewer games than the common one. */
export function lowSample(p: Pair<Option>): boolean {
  return !!(p.best && p.popular && p.best !== p.popular && p.best.n < p.popular.n / 4)
}

type Row = [number | string, number, number, number, ...unknown[]]
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
const rows = (x: unknown): Row[] => (Array.isArray(x) ? x.filter((r): r is Row => Array.isArray(r) && r.length >= 4) : [])
const ids = (key: number | string) => String(key).split('_').filter(Boolean).map(Number)
const option = (r: Row): Option => ({ ids: ids(r[0]), wr: num(r[1]), pr: num(r[2]), n: num(r[3]) })

/** Most picked first; the highest win rate is picked from options with enough games to mean something. */
export function pair<T extends Option>(list: T[]): Pair<T> {
  const popular = list.reduce<T | null>((a, b) => (!a || b.n > a.n ? b : a), null)
  const best = list.filter((o) => o.n >= MIN_GAMES).reduce<T | null>((a, b) => (!a || b.wr > a.wr ? b : a), null)
  return { popular, best }
}

interface Summary {
  runes?: { wr: number; n: number; set?: { pri?: number[]; sec?: number[]; mod?: number[] } }
  skillpriority?: { id: string; wr: number; n: number }
}

export function parseStats(json: any): ChampStats | null {
  const h = json?.header
  if (!h || typeof h !== 'object') return null
  const total = num(h.n) || 1
  const rune = (s?: Summary['runes']): RuneOption | null => {
    const perks = [...(s?.set?.pri ?? []), ...(s?.set?.sec ?? []), ...(s?.set?.mod ?? [])]
    return s && perks.length === 9 ? { ids: perks, perks, wr: num(s.wr), n: num(s.n), pr: (num(s.n) / total) * 100 } : null
  }
  const skill = (s?: Summary['skillpriority']) =>
    s?.id ? { ids: [], order: s.id, wr: num(s.wr), n: num(s.n), pr: (num(s.n) / total) * 100 } : null
  const pick: Summary = json.summary?.pick ?? {}, win: Summary = json.summary?.win ?? {}
  const runes = { popular: rune(pick.runes), best: rune(win.runes) }
  const skills = { popular: skill(pick.skillpriority), best: skill(win.skillpriority) }
  // The site's "highest win rate" page can rest on very few games; keep it only with enough of them.
  if (runes.best && runes.best.n < MIN_GAMES) runes.best = null
  if (skills.best && skills.best.n < MIN_GAMES) skills.best = null
  const top = (x: unknown, k: number) => rows(x).map(option).sort((a, b) => b.n - a.n).slice(0, k)
  return {
    patch: String(h.patch ?? ''),
    lane: String(h.lane ?? ''),
    wr: num(h.wr),
    n: num(h.n),
    vs: h.vs ? { wr: num(h.wr), n: num(h.n) } : null,
    runes,
    spells: top(json.spells, 3),
    skills,
    start: top(json.startSet, 3),
    boots: top(json.boots, 3),
    slots: ['item1', 'item2', 'item3', 'item4'].map((k) => top(json[k], 6)),
  }
}

/** The stats as an in-game item set: starting items, boots, then the options for each item slot. */
export function itemBlocks(s: ChampStats): { type: string; items: { id: string; count: number }[] }[] {
  const counted = (ids: number[]) => [...new Set(ids)].map((id) => ({ id: String(id), count: ids.filter((x) => x === id).length }))
  const wr = (o: Option) => `${o.wr.toFixed(1)}%`
  const blocks = [
    s.start[0] && { type: `Start (${wr(s.start[0])} WR)`, items: counted(s.start[0].ids) },
    s.boots.length && { type: 'Boots', items: s.boots.map((o) => ({ id: String(o.ids[0]), count: 1 })) },
    ...s.slots.map((list, i) => list.length && {
      type: `${['1st', '2nd', '3rd', '4th'][i]} item (most picked first)`,
      items: list.slice(0, 5).map((o) => ({ id: String(o.ids[0]), count: 1 })),
    }),
  ]
  return blocks.filter((b): b is { type: string; items: { id: string; count: number }[] } => !!b)
}
