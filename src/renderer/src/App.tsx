import { useEffect, useMemo, useState } from 'react'
import rawData from '../../../data/game-data.json'
import type { Ability, AbilityKey, GameData, GameStatus } from '../../shared/types'
import { buildEnemies, hasLaneView, POSITION_LABEL, type EnemyView } from '../../shared/view'
import { DEMO_GAME } from '../../shared/demo'
import { DEFAULT_KEY_ABILITIES } from './keyAbilities'

const data = rawData as GameData
const KEYS: AbilityKey[] = ['Q', 'W', 'E', 'R']

function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      return saved ? (JSON.parse(saved) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}

export function App() {
  const [status, setStatus] = useState<GameStatus>({ state: 'waiting' })
  const [demo, setDemo] = useState(() => new URLSearchParams(location.search).has('demo'))
  const [mode, setMode] = useStored<'lane' | 'all'>('mode', 'lane')
  const [keyAbilities, setKeyAbilities] = useStored<Record<string, AbilityKey[]>>('key-abilities', {})
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  useEffect(() => {
    window.api.getStatus().then(setStatus)
    return window.api.onStatus(setStatus)
  }, [])

  const game = status.state === 'live' ? status.game : demo ? DEMO_GAME : null
  const { me, enemies } = useMemo(() => (game ? buildEnemies(game, data) : { me: null, enemies: [] }), [game])
  const laneAvailable = hasLaneView(enemies)
  const laneMode = mode === 'lane' && laneAvailable

  const keysFor = (apiName: string) => keyAbilities[apiName] ?? DEFAULT_KEY_ABILITIES[apiName] ?? []
  const toggleKey = (apiName: string, key: AbilityKey) => {
    const current = keysFor(apiName)
    setKeyAbilities({ ...keyAbilities, [apiName]: current.includes(key) ? current.filter((k) => k !== key) : [...current, key] })
  }
  const toggleExpanded = (id: string) => {
    const next = new Set(expanded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setExpanded(next)
  }

  return (
    <div className="app">
      <header className="titlebar">
        <span className="title">Enemy cooldowns</span>
        <span className={`pill ${status.state === 'live' ? 'live' : demo ? 'demo' : ''}`}>
          {status.state === 'live' ? 'In game' : demo ? 'Demo' : 'Waiting'}
        </span>
        <div className="spacer" />
        {enemies.length > 0 && (
          <div className="segmented" title={laneAvailable ? '' : 'Lane view needs a known lane (not jungle)'}>
            <button className={laneMode ? 'on' : ''} disabled={!laneAvailable} onClick={() => setMode('lane')}>Lane</button>
            <button className={!laneMode ? 'on' : ''} onClick={() => setMode('all')}>All</button>
          </div>
        )}
        <button className="icon-btn" onClick={() => window.api.minimize()} aria-label="Minimize">–</button>
        <button className="icon-btn close" onClick={() => window.api.close()} aria-label="Close">×</button>
      </header>

      <main className="content">
        {!game ? (
          <div className="empty">
            <p className="empty-title">Waiting for a game</p>
            <p>The sheet fills in once you're in game, after the loading screen. Use Borderless or Windowed mode so this window can stay on top.</p>
            <button className="btn" onClick={() => setDemo(true)}>Preview with a sample game</button>
          </div>
        ) : !me ? (
          <div className="empty">
            <p className="empty-title">Couldn't find you in this game</p>
            <p>The game didn't say which player is you, so the enemy team is unknown. Spectating and replays work like this.</p>
          </div>
        ) : (
          <>
            {demo && status.state !== 'live' && (
              <div className="banner">
                Sample game: you're {me?.championName} {POSITION_LABEL[me?.position ?? ''] ?? ''}.{' '}
                <button className="link" onClick={() => setDemo(false)}>Exit demo</button>
              </div>
            )}
            {enemies.map((e) => {
              const open = !laneMode || e.inLane || expanded.has(e.id)
              return (
                <EnemyCard
                  key={e.id}
                  enemy={e}
                  open={open}
                  collapsible={laneMode && !e.inLane}
                  onToggleOpen={() => toggleExpanded(e.id)}
                  keyAbilities={e.champion ? keysFor(e.champion.apiName) : []}
                  onToggleKey={(k) => e.champion && toggleKey(e.champion.apiName, k)}
                />
              )
            })}
          </>
        )}
      </main>

      <footer className="footer">
        Base cooldowns, before ability haste. Data from the League of Legends Wiki (CC BY-SA).
      </footer>
    </div>
  )
}

function Icon({ src, size, alt }: { src: string | null; size: number; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <span className="icon placeholder" style={{ width: size, height: size }} aria-hidden />
  return <img className="icon" src={src} width={size} height={size} alt={alt} loading="lazy" onError={() => setFailed(true)} />
}

function EnemyCard(props: {
  enemy: EnemyView
  open: boolean
  collapsible: boolean
  onToggleOpen: () => void
  keyAbilities: AbilityKey[]
  onToggleKey: (key: AbilityKey) => void
}) {
  const { enemy: e, open, collapsible } = props
  const name = e.champion?.name ?? e.championName

  return (
    <section className={`card ${e.inLane ? 'lane' : ''}`}>
      <div
        className={`card-head ${collapsible ? 'clickable' : ''}`}
        onClick={collapsible ? props.onToggleOpen : undefined}
        title={collapsible ? (open ? 'Hide' : 'Show abilities') : undefined}
      >
        <Icon src={e.champion?.icon ?? null} size={34} alt={name} />
        <div className="who">
          <div className="name">{name}</div>
          <div className="meta">
            Lv {e.level}
            {POSITION_LABEL[e.position] ? ` · ${POSITION_LABEL[e.position]}` : ''}
            {e.inLane ? ' · your lane' : ''}
          </div>
        </div>
        <div className="summoners">
          {e.summoners.map((s, i) => (
            <div className="summoner" key={i} title={s.name}>
              <Icon src={s.icon} size={24} alt={s.name} />
              <span>{s.cooldown ? (s.cooldown.ranks ? `${s.cooldown.text}s` : s.cooldown.text) : '?'}</span>
            </div>
          ))}
        </div>
        {collapsible && <span className="chevron">{open ? '▾' : '▸'}</span>}
      </div>

      {open && e.champion && (
        <div className="abilities">
          {KEYS.flatMap((key) => e.champion!.abilities.filter((a) => a.key === key)).map((a, i) => (
            <AbilityRow
              key={`${a.key}-${i}`}
              ability={a}
              ultRank={a.key === 'R' ? e.ultRank : null}
              highlighted={a.key === 'R' || props.keyAbilities.includes(a.key)}
              onClick={a.key === 'R' ? undefined : () => props.onToggleKey(a.key)}
            />
          ))}
        </div>
      )}
      {open && !e.champion && <p className="missing">No wiki data for {e.championName}. Run npm run update-data.</p>}
    </section>
  )
}

function AbilityRow({ ability: a, ultRank, highlighted, onClick }: {
  ability: Ability
  ultRank: number | null
  highlighted: boolean
  onClick?: () => void
}) {
  const cd = a.recharge ?? a.cooldown
  const tooltip = [a.name, a.range ? `Range: ${a.range}` : null, a.recharge ? 'Time per charge' : null,
    onClick ? (highlighted ? 'Click to unmark' : 'Click to mark as key ability') : null].filter(Boolean).join('\n')

  return (
    <div className={`ability ${highlighted ? 'key' : ''} ${onClick ? 'clickable' : ''}`} onClick={onClick} title={tooltip}>
      <Icon src={a.icon} size={22} alt={a.name} />
      <span className="slot">{a.key}</span>
      <span className="ability-name">{a.name}</span>
      <span className="cds">
        {cd?.ranks
          ? cd.ranks.map((v, i) => (
              <span key={i} className={ultRank !== null && cd.ranks!.length === 3 ? (i + 1 === ultRank ? 'now' : 'dim') : ''}>
                {i > 0 && <span className="sep">/</span>}
                {v}
              </span>
            ))
          : <span className="text">{cd?.text ?? '–'}</span>}
        {cd?.ranks && <span className="unit">s</span>}
      </span>
    </div>
  )
}
