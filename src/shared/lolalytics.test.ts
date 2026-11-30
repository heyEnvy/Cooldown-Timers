import { describe, expect, it } from 'vitest'
import ahri from './fixtures/lolalytics-ahri-mid.json'
import ahriVsZed from './fixtures/lolalytics-ahri-vs-zed.json'
import { itemBlocks, lowSample, pair, parseStats, slug, statsUrl } from './lolalytics'

// Fixtures: real Master+ responses from a1/a3.lolalytics.com (patch 16.23), trimmed to the fields the app reads.

describe('slug and url', () => {
  it('uses lolalytics champion names', () => {
    expect(slug("Kha'Zix")).toBe('khazix')
    expect(slug('Dr. Mundo')).toBe('drmundo')
    expect(slug('Nunu & Willump')).toBe('nunu')
    expect(slug('Renata Glasc')).toBe('renata')
  })
  it('asks for Master+ ranked, matchups on the matchup server', () => {
    expect(statsUrl('Ahri', 'middle')).toBe('https://a1.lolalytics.com/mega/?ep=build-full&v=1&c=ahri&lane=middle&tier=master_plus&queue=ranked&region=all')
    expect(statsUrl('Thresh', 'utility', 'Zed')).toContain('https://a3.lolalytics.com/mega/?ep=build-full&v=1&c=thresh&lane=support&')
    expect(statsUrl('Thresh', 'utility', 'Zed')).toMatch(/&vs=zed&vslane=support$/)
    expect(statsUrl('Ahri', '')).toContain('lane=all')
  })
})

describe('parseStats', () => {
  const s = parseStats(ahri)!
  it('reads the header and the rune pages', () => {
    expect(s).toMatchObject({ patch: '16.23', wr: 53.52, n: 44796, vs: null })
    expect(s.runes.popular?.perks).toEqual([8112, 8139, 8140, 8106, 8226, 8210, 5005, 5008, 5001])
    expect(s.runes.popular?.n).toBe(39723)
  })
  it('lists item options per slot, most picked first, with win and pick rate', () => {
    expect(s.slots).toHaveLength(4)
    expect(s.slots[0][0]).toEqual({ ids: [3118], wr: 53.52, pr: 60.17, n: 26955 })
    for (const slot of s.slots) for (let i = 1; i < slot.length; i++) expect(slot[i - 1].n).toBeGreaterThanOrEqual(slot[i].n)
    expect(s.spells[0].ids).toEqual([4, 14])
    expect(s.start[0].ids).toEqual([1056, 2003, 2003])
  })
  it('reads a matchup', () => {
    const v = parseStats(ahriVsZed)!
    expect(v.vs).toEqual({ wr: 52.63, n: 1632 })
  })
  it('rejects anything without a header', () => {
    expect(parseStats({ status: 404 })).toBeNull()
    expect(parseStats(null)).toBeNull()
  })
})

describe('high win rate on few games', () => {
  it('warns when the best page has far fewer games than the common one (58% on 141 vs 52% on 1,467)', () => {
    const v = parseStats(ahriVsZed)!
    expect(v.runes.best?.wr).toBeGreaterThan(v.runes.popular!.wr)
    expect(lowSample(v.runes)).toBe(true)
  })
  it("doesn't warn when the best option is well played", () => {
    expect(lowSample(pair([{ ids: [1], wr: 52, pr: 40, n: 2000 }, { ids: [2], wr: 55, pr: 30, n: 1500 }]))).toBe(false)
  })
  it('never calls a handful of games the best', () => {
    const p = pair([{ ids: [1], wr: 51, pr: 60, n: 2000 }, { ids: [2], wr: 100, pr: 0, n: 3 }, { ids: [3], wr: 90, pr: 2, n: 50 }])
    expect(p.best?.ids).toEqual([3])
    expect(lowSample(p)).toBe(true)
  })
})

describe('itemBlocks', () => {
  it('turns the stats into an item set: start, boots, then each slot', () => {
    const blocks = itemBlocks(parseStats(ahri)!)
    expect(blocks[0].type).toMatch(/^Start/)
    expect(blocks[0].items).toEqual([{ id: '1056', count: 1 }, { id: '2003', count: 2 }])
    expect(blocks.map((b) => b.type.split(' ')[0])).toEqual(['Start', 'Boots', '1st', '2nd', '3rd', '4th'])
    expect(blocks[2].items.length).toBeLessThanOrEqual(5)
  })
})
