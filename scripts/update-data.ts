/**
 * Downloads champion, ability and summoner spell data from the League of Legends Wiki
 * (https://wiki.leagueoflegends.com, CC BY-SA 3.0) and writes it to data/game-data.json.
 *
 *   npm run update-data
 *
 * Run it after each patch. It prints every ability whose cooldown it couldn't read as numbers.
 */
import { writeFile, mkdir } from 'node:fs/promises'
import luaparse from 'luaparse'
import type { Ability, AbilityKey, Champion, GameData, Summoner } from '../src/shared/types'
import { parseValues, expand } from '../src/shared/wikitext'

const WIKI = 'https://wiki.leagueoflegends.com/en-us'
const HEADERS = { 'User-Agent': 'envy-custom-client/0.1 (open-source cooldown reference sheet)' }
const OUT = new URL('../data/game-data.json', import.meta.url)

async function get(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS })
    if (res.ok) return res.text()
    if (attempt >= 3) throw new Error(`${res.status} ${res.statusText} for ${url}`)
    await new Promise((r) => setTimeout(r, 2000 * attempt))
  }
}

/** Decodes a Lua string literal from its source text ("..", '..' or [[..]]), keeping Unicode as is. */
function luaString(raw: string): string {
  const long = raw.match(/^\[(=*)\[\n?([\s\S]*)\]\1\]$/)
  if (long) return long[2]
  const escapes: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'", '\n': '\n' }
  return raw.slice(1, -1).replace(/\\(\d{1,3}|.)/gs, (_, e: string) =>
    /^\d/.test(e) ? String.fromCharCode(Number(e)) : (escapes[e] ?? e))
}

/** Evaluates the `return { ... }` table literal of a wiki Lua data module into plain JS. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function luaToJs(node: any): unknown {
  switch (node.type) {
    case 'TableConstructorExpression': {
      const isArray = node.fields.every((f: { type: string }) => f.type !== 'TableKeyString')
        && node.fields.every((f: { type: string; key?: { type: string } }) =>
          f.type === 'TableValue' || f.key?.type === 'NumericLiteral')
      if (isArray) return node.fields.map((f: { value: unknown }) => luaToJs(f.value))
      const obj: Record<string, unknown> = {}
      for (const f of node.fields) {
        const key = f.type === 'TableKeyString' ? f.key.name : luaToJs(f.key)
        obj[String(key)] = luaToJs(f.value)
      }
      return obj
    }
    case 'StringLiteral':
      return luaString(node.raw)
    case 'NumericLiteral':
      return node.value
    case 'BooleanLiteral':
      return node.value
    case 'NilLiteral':
      return null
    case 'UnaryExpression':
      if (node.operator === '-') return -(luaToJs(node.argument) as number)
      break
    case 'BinaryExpression': {
      // A few stats are written as arithmetic, e.g. 1 / 0.625.
      const [l, r] = [luaToJs(node.left), luaToJs(node.right)] as [number, number]
      const ops: Record<string, () => unknown> = {
        '+': () => l + r, '-': () => l - r, '*': () => l * r, '/': () => l / r, '^': () => l ** r, '..': () => `${l}${r}`,
      }
      if (ops[node.operator]) return ops[node.operator]()
      break
    }
  }
  throw new Error(`Unsupported Lua node: ${node.type}`)
}

async function loadModule<T>(name: string): Promise<T> {
  const src = await get(`${WIKI}/${name}?action=raw`)
  const ast = luaparse.parse(src, { comments: false, encodingMode: 'none' })
  const ret = ast.body.find((s: { type: string }) => s.type === 'ReturnStatement')
  if (!ret) throw new Error(`${name} has no return statement`)
  return luaToJs(ret.arguments[0]) as T
}

/** Fetches wikitext for many pages, 50 per request, following redirects. */
async function fetchPages(titles: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50)
    // The API returns only part of a big batch per response and says where to continue.
    let cont: Record<string, string> = {}
    do {
      const params = new URLSearchParams({
        action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main',
        format: 'json', formatversion: '2', redirects: '1', titles: batch.join('|'), ...cont,
      })
      const json = JSON.parse(await get(`${WIKI}/api.php?${params}`))
      // Several requested titles can lead to the same page (normalized or redirected), so resolve
      // each requested title forward to its page rather than mapping pages back.
      const next = new Map<string, string>()
      for (const r of [...(json.query.normalized ?? []), ...(json.query.redirects ?? [])]) next.set(r.from, r.to)
      const resolve = (t: string) => {
        for (let i = 0; i < 5 && next.has(t); i++) t = next.get(t)!
        return t
      }
      const content = new Map<string, string>()
      for (const page of json.query.pages) {
        const c = page.revisions?.[0]?.slots?.main?.content
        if (c) content.set(page.title, c)
      }
      for (const title of batch) {
        const c = content.get(resolve(title))
        if (c) out.set(title, c)
      }
      cont = json.continue ?? {}
    } while (cont.rvcontinue)
    process.stdout.write(`\r  ability pages: ${Math.min(i + 50, titles.length)}/${titles.length}`)
    await new Promise((r) => setTimeout(r, 300))
  }
  process.stdout.write('\n')
  return out
}

/** Reads the "|field = value" lines of a {{Data ...}} template. Values can span lines. */
function templateFields(wikitext: string): Record<string, string> {
  const fields: Record<string, string> = {}
  let current: string | null = null
  for (const line of wikitext.split('\n')) {
    const m = line.match(/^\|\s*([\w ]+?)\s*=(.*)$/)
    if (m) {
      current = m[1].toLowerCase()
      fields[current] = m[2].trim()
    } else if (current && !line.startsWith('}}')) {
      fields[current] += ' ' + line.trim()
    }
  }
  return fields
}

const fileUrl = (file: string) => `${WIKI}/Special:FilePath/${encodeURIComponent(file.replace(/ /g, '_'))}`

/**
 * Swaps each Special:FilePath link for the image's direct URL. A FilePath link goes through two
 * redirects that can't be cached, so the app fetched every icon three times over each time it was
 * shown, and any failed request left a blank square. Direct URLs can be cached for a year.
 */
async function resolveIcons(urls: string[]): Promise<Map<string, string>> {
  const prefix = `${WIKI}/Special:FilePath/`
  const files = [...new Set(urls)].map((u) => decodeURIComponent(u.slice(prefix.length)))
  const out = new Map<string, string>()
  for (let i = 0; i < files.length; i += 50) {
    const batch = files.slice(i, i + 50)
    const params = new URLSearchParams({
      action: 'query', prop: 'imageinfo', iiprop: 'url', format: 'json', formatversion: '2',
      redirects: '1', titles: batch.map((f) => `File:${f}`).join('|'),
    })
    const json = JSON.parse(await get(`${WIKI}/api.php?${params}`))
    if (!json.query) throw new Error(`Icon lookup failed: ${JSON.stringify(json.error ?? json).slice(0, 200)}`)
    const next = new Map<string, string>()
    for (const r of [...(json.query.normalized ?? []), ...(json.query.redirects ?? [])]) next.set(r.from, r.to)
    const direct = new Map<string, string>()
    for (const page of json.query.pages) if (page.imageinfo?.[0]?.url) direct.set(page.title, page.imageinfo[0].url)
    for (const file of batch) {
      let t = `File:${file}`
      for (let n = 0; n < 5 && next.has(t); n++) t = next.get(t)!
      const url = direct.get(t)
      if (url) out.set(fileUrl(file), url)
    }
    process.stdout.write(`\r  icons: ${Math.min(i + 50, files.length)}/${files.length}`)
    await new Promise((r) => setTimeout(r, 300))
  }
  process.stdout.write('\n')
  return out
}

type WikiChampion = Record<string, unknown> & { apiname?: string; skill_q?: string[]; skill_w?: string[]; skill_e?: string[]; skill_r?: string[] }
type WikiSpell = { cooldown?: string; recharge?: string; maps?: { sr?: boolean }; icon?: string }

async function main() {
  console.log('Fetching champion list...')
  const wikiChamps = await loadModule<Record<string, WikiChampion>>('Module:ChampionData/data')
  console.log('Fetching summoner spells...')
  const wikiSpells = await loadModule<Record<string, WikiSpell>>('Module:SpellData/data')

  const keys: AbilityKey[] = ['Q', 'W', 'E', 'R']
  const wanted: { champ: string; key: AbilityKey; ability: string; title: string }[] = []
  for (const [champ, c] of Object.entries(wikiChamps)) {
    if (!c.apiname) continue
    for (const key of keys) {
      for (const ability of (c[`skill_${key.toLowerCase()}`] as string[] | undefined) ?? []) {
        wanted.push({ champ, key, ability, title: `Template:Data ${champ}/${ability}` })
      }
    }
  }

  console.log(`Fetching ${wanted.length} ability pages...`)
  const pages = await fetchPages(wanted.map((w) => w.title))

  // Some fields just reuse another ability's value: {{Data Gnar/Boomerang Throw|pst2|cooldown}}.
  const REF = /^\{\{(Data [^|{}]+)\|pst2\|([\w ]+)\}\}$/
  const fieldsOf = new Map<string, Record<string, string>>()
  for (const [title, text] of pages) fieldsOf.set(title, templateFields(text))
  const refTitles = new Set<string>()
  for (const f of fieldsOf.values()) {
    for (const v of Object.values(f)) {
      const m = v.match(REF)
      if (m && !fieldsOf.has(`Template:${m[1]}`)) refTitles.add(`Template:${m[1]}`)
    }
  }
  if (refTitles.size) {
    for (const [title, text] of await fetchPages([...refTitles])) fieldsOf.set(title, templateFields(text))
  }
  const resolved = (f: Record<string, string>, field: string, depth = 0): string | undefined => {
    const v = f[field]
    const m = v?.match(REF)
    if (!m || depth > 3) return v
    const target = fieldsOf.get(`Template:${m[1]}`)
    return target ? resolved(target, m[2].toLowerCase(), depth + 1) : v
  }

  const champions: Record<string, Champion> = {}
  const problems: string[] = []
  for (const w of wanted) {
    const c = wikiChamps[w.champ]
    const apiName = c.apiname!
    champions[apiName] ??= { name: w.champ, apiName, icon: fileUrl(`${w.champ}Square.png`), abilities: [] }
    const fields = fieldsOf.get(w.title)
    // "Flay 2"-style pages are optional extra forms; only a missing main page is worth reporting.
    if (!fields) {
      if (!/ \d$/.test(w.ability)) problems.push(`${w.champ} ${w.key} "${w.ability}": page missing`)
      continue
    }
    const field = (name: string) => resolved(fields, name)
    const ranks = w.key === 'R' ? 3 : 5
    const range = field('target range') || field('range') || field('effect radius')
    const ability: Ability = {
      key: w.key,
      name: w.ability.replace(/ \d$/, ''),
      // The wiki names most icons after the ability; some templates leave the field out or set it to false.
      // A few put the next field on the same line ("X.png |pre-blurb = ..."), so stop at the first |.
      icon: fileUrl(fields.icon && fields.icon !== 'false' ? fields.icon.split('|')[0].trim() : `${w.ability.replace(/ \d$/, '')}.png`),
      cooldown: parseValues(field('cooldown') || field('static'), ranks),
      recharge: parseValues(field('recharge'), ranks),
      range: range ? expand(range, ranks) || null : null,
    }
    // Keep extra forms (Jayce cannon/hammer, Nidalee...) only when they add a different cooldown.
    const same = champions[apiName].abilities.find((a) => a.key === w.key)
    if (same && (same.cooldown?.text ?? '') === (ability.cooldown?.text ?? '')) continue
    champions[apiName].abilities.push(ability)
    if (ability.cooldown && !ability.cooldown.ranks) problems.push(`${w.champ} ${w.key} "${w.ability}": cooldown shown as text: ${ability.cooldown.text}`)
  }

  const summoners: Record<string, Summoner> = {}
  for (const [name, s] of Object.entries(wikiSpells)) {
    if (!s.maps?.sr || !s.cooldown) continue
    // Charge-based spells (Smite) show how long a charge takes to come back.
    const cooldown = parseValues(s.recharge || s.cooldown, 1)
    if (!cooldown) continue
    summoners[name] = { name, icon: fileUrl(`${name}.png`), cooldown }
  }

  console.log('Resolving icon URLs...')
  const withIcons = [...Object.values(champions), ...Object.values(champions).flatMap((c) => c.abilities), ...Object.values(summoners)]
  const direct = await resolveIcons(withIcons.map((x) => x.icon).filter((u): u is string => !!u))
  for (const x of withIcons) if (x.icon) x.icon = direct.get(x.icon) ?? x.icon
  const unresolved = withIcons.filter((x) => x.icon?.includes('Special:FilePath')).length
  if (unresolved) console.log(`  ${unresolved} icons not found on the wiki (shown as blank squares)`)

  const data: GameData = { fetchedAt: new Date().toISOString(), champions, summoners }
  await mkdir(new URL('.', OUT), { recursive: true })
  await writeFile(OUT, JSON.stringify(data, null, 1) + '\n')

  const abilityCount = Object.values(champions).reduce((n, c) => n + c.abilities.length, 0)
  console.log(`Wrote ${Object.keys(champions).length} champions, ${abilityCount} abilities, ${Object.keys(summoners).length} summoner spells.`)
  if (problems.length) {
    console.log(`\n${problems.length} abilities need a look (shown as text in the app):`)
    for (const p of problems) console.log('  - ' + p)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
