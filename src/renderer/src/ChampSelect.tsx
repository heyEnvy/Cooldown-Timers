import { useEffect, useState } from 'react'
import type { Champion } from '../../shared/types'
import { placeSpells, POSITION_NAME, type Build, type ChampSelectState, type Lookups } from '../../shared/champselect'
import { itemBlocks, lowSample, pair, type ChampStats, type Option, type Pair, type RuneOption } from '../../shared/lolalytics'
import { Icon } from './ui'

type RuneChoice = 'popular' | 'best' | 'mine'

const pct = (x: number) => `${x.toFixed(1)}%`
const games = (n: number) => `${n.toLocaleString('en-US')} games`
const DEMO_NOTE = 'Sample game: open League and join champion select to import or save.'
const WARNING = 'This option shows a high win rate but a very low pick rate compared to the common option.'

/** Master+ builds from lolalytics for your pick, optionally against one enemy. Nothing changes in the client until Import. */
export function ChampSelect({ cs, champion, demo = false }: { cs: ChampSelectState; champion: Champion | null; demo?: boolean }) {
  const [lookups, setLookups] = useState<Lookups | null>(null)
  const [mine, setMine] = useState<Build | null>(null)
  const [enemy, setEnemy] = useState<string | null>(null)
  const [stats, setStats] = useState<{ data: ChampStats | null; error?: string } | null>(null)
  const [runeChoice, setRuneChoice] = useState<RuneChoice>('popular')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)

  useEffect(() => { window.api.champSelect.lookups(demo).then(setLookups).catch(() => {}) }, [demo])

  // A new champion or role: the player's own saved build, if any.
  useEffect(() => {
    if (!cs.championId || demo) return
    setMessage(null)
    window.api.champSelect.mine().then((m) => { setMine(m); setRuneChoice(m?.runes ? 'mine' : 'popular') }).catch(() => setMine(null))
  }, [cs.championId, cs.position])

  // Stats for the pick, or the matchup once an enemy is chosen.
  useEffect(() => {
    if (!cs.championId) return
    let stale = false
    setStats(null)
    window.api.champSelect.stats(enemy, demo)
      .then((data) => { if (!stale) setStats({ data }) })
      .catch((e: Error) => { if (!stale) setStats({ data: null, error: e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') }) })
    return () => { stale = true }
  }, [cs.championId, cs.position, enemy, demo])

  if (!cs.championId) {
    return (
      <div className="empty">
        <p className="empty-title">Champion select</p>
        <p>Hover or pick a champion to see Master+ runes and items for it.</p>
      </div>
    )
  }

  const s = stats?.data ?? null
  const role = POSITION_NAME[cs.position]
  const runeOf = (o: RuneOption | null) => o && lookups
    ? { primaryStyleId: lookups.perkStyle[o.perks[0]], subStyleId: lookups.perkStyle[o.perks[4]], selectedPerkIds: o.perks }
    : null
  const chosenRunes = runeChoice === 'mine' ? mine?.runes ?? null : runeOf(s?.runes[runeChoice] ?? null)
  const toImport: Build = runeChoice === 'mine' && mine
    ? { runes: mine.runes, spells: mine.spells, items: mine.items ?? (s ? itemBlocks(s) : null) }
    : { runes: chosenRunes, spells: s?.spells[0]?.ids.length === 2 ? [s.spells[0].ids[0], s.spells[0].ids[1]] : null, items: s ? itemBlocks(s) : null }
  const canImport = !!(toImport.runes || toImport.spells || toImport.items?.length)

  const run = async (what: () => Promise<string>) => {
    setBusy(true); setMessage(null)
    try { setMessage({ text: await what() }) } catch (e) { setMessage({ text: (e as Error).message, bad: true }) }
    setBusy(false)
  }
  const doImport = () => run(async () => {
    const r = await window.api.champSelect.import(toImport)
    const done = r.applied.length ? `Imported ${list(r.applied)}.` : ''
    if (r.failed.length) throw new Error(`${done} Couldn't import ${r.failed.join('; ')}.`.trim())
    return done
  })
  const doSave = () => run(async () => {
    const saved = await window.api.champSelect.saveMine()
    setMine(saved); setRuneChoice('mine')
    return `Saved your current page${saved.spells ? ', spells' : ''}${saved.items ? ' and item set' : ''} for ${cs.championName}${role ? ` ${role}` : ''}.`
  })

  return (
    <div className="cs">
      <div className="cs-head">
        <Icon src={champion?.icon ?? null} size={48} alt={cs.championName} />
        <div className="who">
          <div className="name">{cs.championName}{enemy ? <span className="cs-vs"> vs {enemy}</span> : null}</div>
          <div className="meta">
            {role ?? 'No assigned role'}
            {s ? ` · Master+ · patch ${s.patch} · ${pct(s.wr)} WR, ${games(s.n)}` : ''}
          </div>
        </div>
      </div>

      <EnemyPicker champions={lookups?.champions ?? []} self={cs.championName} value={enemy} onChange={setEnemy} />

      {!stats ? <p className="cs-note">Loading Master+ stats…</p>
        : stats.error ? <p className="cs-message bad">{stats.error}</p>
        : s?.vs && s.n < 300 ? <p className="cs-warn"><span className="cs-warn-mark" aria-hidden>!</span>
            Only {games(s.n)} of {cs.championName} against {enemy} in this lane at Master+. Treat these numbers as rough.</p> : null}

      {(s || mine?.runes) && lookups && (
        <Section title="Runes">
          <div className="cs-choices">
            {s?.runes.popular && (
              <RuneCard label="Most popular" option={s.runes.popular} lookups={lookups} on={runeChoice === 'popular'} onPick={() => setRuneChoice('popular')} />
            )}
            {s?.runes.best && s.runes.best !== s.runes.popular && (
              <RuneCard label="Highest WR" option={s.runes.best} lookups={lookups} on={runeChoice === 'best'} onPick={() => setRuneChoice('best')}
                warn={lowSample(s.runes as Pair<Option>)} />
            )}
            {mine?.runes && (
              <button className={`cs-card ${runeChoice === 'mine' ? 'on' : ''}`} onClick={() => setRuneChoice('mine')}>
                <span className="cs-card-head"><b>Mine</b><span className="cs-stat">saved {role ? `for ${role}` : ''}</span></span>
                <Runes perks={mine.runes.selectedPerkIds} lookups={lookups} />
              </button>
            )}
          </div>
        </Section>
      )}

      {s && lookups && (
        <>
          <Section title="Items">
            {s.start[0] && (
              <div className="cs-slot">
                <span className="cs-slot-name">Start</span>
                <div className="cs-row">{s.start[0].ids.map((id, i) => <ItemIcon key={i} id={id} lookups={lookups} size={28} />)}
                  <span className="cs-stat">{pct(s.start[0].wr)} WR · {pct(s.start[0].pr)} PR</span></div>
              </div>
            )}
            {s.slots.map((options, i) => options.length > 0 && (
              <ItemSlot key={i} name={`${['1st', '2nd', '3rd', '4th'][i]} item`} options={options} lookups={lookups} />
            ))}
            {s.boots.length > 0 && <ItemSlot name="Boots" options={s.boots} lookups={lookups} />}
          </Section>

          <Section title="Spells and skills">
            <div className="cs-row">
              {s.spells.slice(0, 2).map((o, i) => (
                <span className={`cs-spells ${i ? 'alt' : ''}`} key={i}>
                  {(o.ids.length === 2 ? placeSpells([o.ids[0], o.ids[1]], cs.spells) : o.ids).map((id) =>
                    <Icon key={id} src={lookups.spells[id]?.icon ?? null} size={i ? 22 : 30} alt={lookups.spells[id]?.name ?? ''} />)}
                  <span className="cs-stat">{pct(o.wr)} WR · {pct(o.pr)} PR</span>
                </span>
              ))}
            </div>
            <Skills skills={s.skills} />
          </Section>
        </>
      )}

      <div className="cs-actions">
        <button className="btn primary" disabled={busy || !canImport || demo} onClick={doImport}
          title={demo ? DEMO_NOTE : 'Writes the chosen rune page, the most picked spells\nand an item set with these options to the client.'}>Import</button>
        <button className="btn" disabled={busy || demo} onClick={doSave}
          title={demo ? DEMO_NOTE : 'Copies the rune page and spells you have in the client now,\nplus your own item set for this champion.'}>Save as mine</button>
      </div>
      {message && <p className={`cs-message ${message.bad ? 'bad' : ''}`} role="status">{message.text}</p>}
    </div>
  )
}

const list = (parts: string[]) => parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? 'nothing'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="cs-section"><h3>{title}</h3>{children}</section>
}

/** Type a champion name; the matchup loads once it matches one. */
function EnemyPicker({ champions, self, value, onChange }: { champions: { id: number; name: string }[]; self: string; value: string | null; onChange: (v: string | null) => void }) {
  const [text, setText] = useState(value ?? '')
  useEffect(() => setText(value ?? ''), [value])
  const commit = (t: string) => {
    setText(t)
    const hit = champions.find((c) => c.name.toLowerCase() === t.trim().toLowerCase() && c.name !== self)
    if (hit) onChange(hit.name)
    else if (!t.trim()) onChange(null)
  }
  return (
    <div className="cs-enemy">
      <label htmlFor="enemy">Against</label>
      <input id="enemy" list="champions" placeholder="Any enemy (type a champion)" value={text} onChange={(e) => commit(e.target.value)} spellCheck={false} />
      <datalist id="champions">{champions.filter((c) => c.name !== self).map((c) => <option key={c.id} value={c.name} />)}</datalist>
      {value && <button className="link" onClick={() => commit('')}>Clear</button>}
    </div>
  )
}

function Warning() {
  return <p className="cs-warn"><span className="cs-warn-mark" aria-hidden>!</span>{WARNING}</p>
}

function Runes({ perks, lookups }: { perks: number[]; lookups: Lookups }) {
  const perk = (id: number, size: number, k: number) => {
    const p = lookups.perks[id]
    return <span key={k} title={p?.name}><Icon src={p?.icon ?? null} size={size} alt={p?.name ?? ''} /></span>
  }
  const style = (id: number | undefined) => id
    ? <span className="cs-style" title={lookups.styles[id]?.name}><Icon src={lookups.styles[id]?.icon ?? null} size={20} alt={lookups.styles[id]?.name ?? ''} /></span>
    : null
  return (
    <span className="cs-runes">
      <span className="cs-row">{style(lookups.perkStyle[perks[0]])}{perk(perks[0], 34, 0)}{perks.slice(1, 4).map((id, i) => perk(id, 26, i + 1))}</span>
      <span className="cs-row">{style(lookups.perkStyle[perks[4]])}{perks.slice(4, 6).map((id, i) => perk(id, 26, i + 4))}<span className="cs-gap" />{perks.slice(6, 9).map((id, i) => perk(id, 18, i + 6))}</span>
    </span>
  )
}

function RuneCard({ label, option, lookups, on, onPick, warn }: { label: string; option: RuneOption; lookups: Lookups; on: boolean; onPick: () => void; warn?: boolean }) {
  return (
    <button className={`cs-card ${on ? 'on' : ''}`} onClick={onPick} aria-pressed={on}>
      <span className="cs-card-head"><b>{label}</b><span className="cs-stat">{pct(option.wr)} WR · {pct(option.pr)} PR · {games(option.n)}</span></span>
      <Runes perks={option.perks} lookups={lookups} />
      {warn && <Warning />}
    </button>
  )
}

function ItemIcon({ id, lookups, size }: { id: number; lookups: Lookups; size: number }) {
  const item = lookups.items[id]
  return <span title={item?.name}><Icon src={item?.icon ?? null} size={size} alt={item?.name ?? String(id)} /></span>
}

/** One item slot: the options most picked first, each with its win rate and pick rate. */
function ItemSlot({ name, options, lookups }: { name: string; options: Option[]; lookups: Lookups }) {
  const shown = options.slice(0, 5)
  const p = pair(shown)
  return (
    <div className="cs-slot">
      <span className="cs-slot-name">{name}</span>
      <div className="cs-options">
        {shown.map((o) => {
          const tag = o === p.popular ? 'Popular' : o === p.best ? 'Best WR' : ''
          return (
            <span key={o.ids.join('_')} className={`cs-option ${tag ? 'tagged' : ''} ${o === p.best ? 'best' : ''}`}>
              <ItemIcon id={o.ids[0]} lookups={lookups} size={32} />
              <span className="cs-option-wr">{pct(o.wr)}</span>
              <span className="cs-option-pr">{pct(o.pr)} PR</span>
              {tag && <span className="cs-tag">{tag}</span>}
            </span>
          )
        })}
      </div>
      {lowSample(p) && <Warning />}
    </div>
  )
}

function Skills({ skills }: { skills: ChampStats['skills'] }) {
  const line = (label: string, o: Option & { order: string }) => (
    <span className="cs-skill-line"><b>{label}</b> Max {o.order.split('').join(' > ')}<span className="cs-stat">{pct(o.wr)} WR · {pct(o.pr)} PR</span></span>
  )
  if (!skills.popular) return null
  return (
    <div className="cs-skills">
      {line('Most popular', skills.popular)}
      {skills.best && skills.best.order !== skills.popular.order && line('Highest WR', skills.best)}
      {lowSample(skills) && skills.best?.order !== skills.popular.order && <Warning />}
    </div>
  )
}
