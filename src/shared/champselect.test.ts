import { describe, expect, it } from 'vitest'
import { FLASH, ownItemSet, pageName, placeSpells, withItemSet, type ItemSetsPayload } from './champselect'

const IGNITE = 14, TP = 12

describe('placeSpells', () => {
  it('keeps Flash on the key the player already uses', () => {
    expect(placeSpells([FLASH, IGNITE], [TP, FLASH])).toEqual([IGNITE, FLASH])
    expect(placeSpells([IGNITE, FLASH], [FLASH, TP])).toEqual([FLASH, IGNITE])
  })
  it('leaves the order alone when Flash is not involved or already in place', () => {
    expect(placeSpells([FLASH, IGNITE], [FLASH, TP])).toEqual([FLASH, IGNITE])
    expect(placeSpells([IGNITE, TP], [FLASH, 7])).toEqual([IGNITE, TP])
  })
})

describe('item sets', () => {
  const set = (title: string, champ: number) => ({ title, associatedChampions: [champ], associatedMaps: [], blocks: [] })
  const payload: ItemSetsPayload = { accountId: 1, timestamp: 0, itemSets: [set('1v9: Ahri Mid', 103), set('My Ahri', 103), set('1v9: Zed Mid', 238)] }

  it('replaces only the earlier 1v9 set for the same champion', () => {
    const next = withItemSet(payload, set('1v9: Ahri Mid', 103), 103)
    expect(next.itemSets.map((s) => s.title)).toEqual(['1v9: Ahri Mid', 'My Ahri', '1v9: Zed Mid'])
    expect(next.accountId).toBe(1)
  })
  it("finds the player's own set, not one 1v9 wrote", () => {
    expect(ownItemSet(payload, 103)?.title).toBe('My Ahri')
    expect(ownItemSet(payload, 238)).toBeNull()
  })
})

describe('names and defaults', () => {
  it('names pages after champion and role, within the client limit', () => {
    expect(pageName('Ahri', 'middle')).toBe('1v9: Ahri Mid')
    expect(pageName('Nunu & Willump', 'jungle').length).toBeLessThanOrEqual(25)
    expect(pageName('Ahri', '')).toBe('1v9: Ahri')
  })
})
