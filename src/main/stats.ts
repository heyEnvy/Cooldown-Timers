import { parseStats, statsUrl, type ChampStats } from '../shared/lolalytics'

/** Stats change slowly, so each champion, lane and enemy is asked for at most once every few hours. */
const TTL_MS = 3 * 60 * 60 * 1000
const cache = new Map<string, { at: number; stats: ChampStats }>()

export async function fetchStats(champion: string, position: string, vs?: string): Promise<ChampStats> {
  const url = statsUrl(champion, position, vs)
  const hit = cache.get(url)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.stats
  const res = await fetch(url, {
    headers: { 'User-Agent': '1v9.lol (personal League companion; https://github.com/heyEnvy)', Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`lolalytics answered ${res.status}`)
  const stats = parseStats(await res.json().catch(() => null))
  if (!stats) throw new Error(vs ? `lolalytics has no Master+ data for ${champion} vs ${vs} in this lane` : `lolalytics has no Master+ data for ${champion} in this lane`)
  cache.set(url, { at: Date.now(), stats })
  return stats
}
