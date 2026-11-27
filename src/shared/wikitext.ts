import type { Values } from './types'

/** Splits template arguments on top-level "|" (ignoring ones inside nested {{ }} or [[ ]]). */
function splitArgs(body: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2)
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue }
    if (two === '}}' || two === ']]') { depth--; cur += two; i++; continue }
    if (body[i] === '|' && depth === 0) { out.push(cur); cur = ''; continue }
    cur += body[i]
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

function fmt(n: number): string {
  return String(Math.round(n * 100) / 100)
}

/** "25 to 17" or "55 to 80 6" -> evenly spaced values across the ranks (how the wiki's {{ap}} renders). */
function progression(arg: string, defaultRanks: number): number[] | null {
  const m = arg.match(/^(-?[\d.]+)\s+to\s+(-?[\d.]+)(?:\s+(\d+))?$/)
  if (!m) return null
  const [a, b] = [Number(m[1]), Number(m[2])]
  const n = m[3] ? Number(m[3]) : defaultRanks
  if (n < 2) return [a]
  return Array.from({ length: n }, (_, i) => Math.round((a + ((b - a) * i) / (n - 1)) * 100) / 100)
}

/**
 * Expands the wiki templates that appear in ability data fields into plain text.
 * {{tt|shown|tooltip}} -> shown, {{dv|first|second}} -> first, {{ap|25 to 17}} -> "25 / 23 / 21 / 19 / 17".
 */
export function expand(text: string, ranks: number): string {
  let s = text
  // Innermost templates first, until none are left.
  for (let guard = 0; guard < 50 && s.includes('{{'); guard++) {
    const next = s.replace(/\{\{([^{}]*)\}\}/g, (_, body: string) => {
      const [rawName, ...args] = splitArgs(body)
      const name = rawName.toLowerCase()
      const positional = args.filter((a) => !/^[\w ]+=/.test(a))
      if (args.some((a) => /^icononly\s*=\s*true$/i.test(a))) return ''
      switch (name) {
        case 'ap': {
          if (positional.length === 1) {
            const p = progression(positional[0], ranks)
            return p ? p.map(fmt).join(' / ') : positional[0]
          }
          return positional.join(' / ')
        }
        case 'pp': {
          // {{pp|values|variable range|type=...}}: values scale with level, or with `type` when given.
          const m = (positional[0] ?? '').match(/^(-?[\d.]+)\s+to\s+(-?[\d.]+)/)
          if (!m) return 'varies'
          const type = args.find((a) => /^type\s*=/.test(a))?.replace(/^type\s*=\s*/, '')
          return `${fmt(Number(m[1]))}–${fmt(Number(m[2]))} (by ${type ? expand(type, ranks) : 'level'})`
        }
        case 'times':
          return '×'
        case 'divided by':
          return '÷ '
        case 'sbc':
        case 'tip':
        case 'pp_tooltip':
          return positional[1] ?? ''
        default:
          // tt, dv, fd, as, ai, sti... all show their first argument.
          return positional[0] ?? ''
      }
    })
    if (next === s) break
    s = next
  }
  return s
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1') // [[link|text]] -> text
    .replace(/'''?/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Parses a cooldown-like field into per-rank numbers, falling back to readable text. */
export function parseValues(raw: string | undefined | null, ranks: number): Values | null {
  if (raw == null) return null
  const text = expand(String(raw), ranks)
  if (!text) return null
  if (/^-?[\d.]+(\s*\/\s*-?[\d.]+)*$/.test(text)) {
    const nums = text.split('/').map((x) => Number(x.trim()))
    return { ranks: nums, text: nums.map(fmt).join(' / ') }
  }
  return { ranks: null, text }
}
