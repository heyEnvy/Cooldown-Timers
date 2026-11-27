import { describe, expect, it } from 'vitest'
import { parseValues } from './wikitext'

describe('parseValues', () => {
  it('spreads {{ap|A to B}} across the ranks', () => {
    expect(parseValues('{{ap|25 to 17}}', 5)?.ranks).toEqual([25, 23, 21, 19, 17])
    expect(parseValues('{{ap|120 to 80}}', 3)?.ranks).toEqual([120, 100, 80])
  })

  it('honours an explicit rank count', () => {
    expect(parseValues('{{ap|55 to 80 6}}', 5)?.ranks).toEqual([55, 60, 65, 70, 75, 80])
  })

  it('unwraps tooltips around progressions', () => {
    const v = parseValues('{{tt|{{ap|22 to 10}}|Starts after recasting}}', 5)
    expect(v?.ranks).toEqual([22, 19, 16, 13, 10])
    expect(v?.text).toBe('22 / 19 / 16 / 13 / 10')
  })

  it('reads plain numbers and slash lists', () => {
    expect(parseValues('8', 5)?.ranks).toEqual([8])
    expect(parseValues('{{ap|20|18|16}}', 3)?.ranks).toEqual([20, 18, 16])
    expect(parseValues('14 / 13 / 12', 3)?.ranks).toEqual([14, 13, 12])
  })

  it('takes the first variant of {{dv}} and drops icon-only tips', () => {
    const v = parseValues('{{dv|{{tip|cr|icononly = true}} {{tt|1300|Standard}}|{{tt|1500|Big One}}}}', 3)
    expect(v?.ranks).toEqual([1300])
  })

  it('keeps unparseable values as text', () => {
    expect(parseValues('{{pp|330 to 240 for 10|formula=x}}', 1)).toEqual({ ranks: null, text: '330–240 (by level)' })
    expect(parseValues("{{as|{{pp|type='''bonus''' attack speed|4 to 1.48 for 8;4/3|key1=%|0 to 105}}|attack speed}}", 5)?.text)
      .toBe('4–1.48 (by bonus attack speed)')
    expect(parseValues('{{pp|4-0.75*(x-1)|0 to 3 by 1|type=stacks}}', 5)?.text).toBe('varies')
    expect(parseValues('', 5)).toBeNull()
    expect(parseValues(undefined, 5)).toBeNull()
  })
})
