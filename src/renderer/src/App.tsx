import { useEffect, useMemo, useState } from 'react'
import rawData from '../../../data/game-data.json'
import type { Ability, AbilityKey, GameData, GameStatus } from '../../shared/types'
import { buildEnemies, hasLaneView, POSITION_LABEL, type EnemyView } from '../../shared/view'
import { DEMO_GAME } from '../../shared/demo'
import { formatGameTime, gameTimeNow, summonerSeconds, ultSeconds, type GameClock } from '../../shared/timers'
import { DEFAULT_KEY_ABILITIES } from './keyAbilities'

const data = rawData as GameData
const KEYS: AbilityKey[] = ['Q', 'W', 'E', 'R']
/** Timer id -> game time (seconds) when it's back up. Ids look like "<enemy id>:D", ":F" or ":R". */
type Timers = Record<string, number>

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
  const [timersOn, setTimersOn] = useStored('timers', false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [clock, setClock] = useState<GameClock | null>(null)
  const [timers, setTimers] = useState<Timers>({})
  const [, setTick] = useState(0)

  useEffect(() => {
    window.api.getStatus().then(setStatus)
    const offStatus = window.api.onStatus(setStatus)
    const offClock = window.api.onClock(setClock)
    return () => { offStatus(); offClock() }
  }, [])

  const live = status.state === 'live'
  const game = live ? status.game : demo ? DEMO_GAME : null
  const { me, enemies } = useMemo(() => (game ? buildEnemies(game, data) : { me: null, enemies: [] }), [game])
  const laneAvailable = hasLaneView(enemies)
  const laneMode = mode === 'lane' && laneAvailable

  // The demo has no game clock, so it starts one at the sample game's time.
  useEffect(() => {
    if (!live && demo) setClock({ gameTime: 754, at: Date.now() })
  }, [live, demo])

  // A new game, or leaving one, clears the timers.
  useEffect(() => {
    setTimers({})
    if (!live && !demo) setClock(null)
  }, [live, demo, me?.championName])

  // While any timer is set, re-render each second so finished ones disappear on time.
  const hasTimers = Object.keys(timers).length > 0
  useEffect(() => {
    if (!hasTimers) return
    const id = setInterval(() => {
      setTick((t) => t + 1)
      if (!clock) return
      const now = gameTimeNow(clock)
      setTimers((ts) => {
        const left = Object.entries(ts).filter(([, upAt]) => upAt > now)
        return left.length === Object.keys(ts).length ? ts : Object.fromEntries(left)
      })
    }, 1000)
    return () => clearInterval(id)
  }, [hasTimers, clock])

  /** Click once to note it was just used, click again to clear it. */
  const toggleTimer = (id: string, seconds: number) => {
    if (!clock) return
    setTimers((ts) => {
      const next = { ...ts }
      if (next[id] !== undefined) delete next[id]
      else next[id] = gameTimeNow(clock) + seconds
      return next
    })
  }
  const timerControls = timersOn && clock ? { timers, toggle: toggleTimer } : null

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
        <span className="title">Cooldowns</span>
        <span className={`pill ${live ? 'live' : demo ? 'demo' : ''}`}>{live ? 'In game' : demo ? 'Demo' : 'Waiting'}</span>
        <div className="spacer" />
        <button
          className={`toggle ${timersOn ? 'on' : ''}`}
          onClick={() => { setTimersOn(!timersOn); setTimers({}) }}
          title={'Timers are for custom games only.\nWhen on, click an enemy summoner spell or ult to see when it\'s back up.'}
        >
          Timers
        </button>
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
            {demo && !live && (
              <div className="banner">
                Sample game: you're {me.championName} {POSITION_LABEL[me.position] ?? ''}.{' '}
                <button className="link" onClick={() => setDemo(false)}>Exit demo</button>
              </div>
            )}
            {timersOn && (
              <div className="banner timers-note">
                Timers on (custom games only). Click a summoner spell or ult when it's used.
              </div>
            )}
            {enemies.map((e) => (
              <EnemyCard
                key={e.id}
                enemy={e}
                open={!laneMode || e.inLane || expanded.has(e.id)}
                collapsible={laneMode && !e.inLane}
                onToggleOpen={() => toggleExpanded(e.id)}
                keyAbilities={e.champion ? keysFor(e.champion.apiName) : []}
                onToggleKey={(k) => e.champion && toggleKey(e.champion.apiName, k)}
                timer={timerControls}
              />
            ))}
          </>
        )}
      </main>

      <footer className="footer">
        Base cooldowns, before ability haste. Data from the League of Legends Wiki (CC BY-SA).
      </footer>
    </div>
  )
}

type TimerControls = { timers: Timers; toggle: (id: string, seconds: number) => void } | null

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
  timer: TimerControls
}) {
  const { enemy: e, open, collapsible, timer } = props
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
          {e.summoners.map((s, i) => {
            const id = `${e.id}:${i === 0 ? 'D' : 'F'}`
            const seconds = summonerSeconds(s)
            const upAt = timer?.timers[id]
            const timeable = !!timer && seconds !== null
            return (
              <button
                type="button"
                className={`summoner ${timeable ? 'clickable' : ''} ${upAt !== undefined ? 'timed' : ''}`}
                key={i}
                disabled={!timeable}
                title={timeable ? (upAt !== undefined ? `${s.name}: click to clear` : `${s.name}: click when it's used`) : s.name}
                onClick={(ev) => { ev.stopPropagation(); if (timeable) timer!.toggle(id, seconds!) }}
              >
                <Icon src={s.icon} size={24} alt={s.name} />
                <span>
                  {upAt !== undefined
                    ? `up ${formatGameTime(upAt)}`
                    : s.cooldown ? (s.cooldown.ranks ? `${s.cooldown.text}s` : s.cooldown.text) : '?'}
                </span>
              </button>
            )
          })}
        </div>
        {collapsible && <span className="chevron">{open ? '▾' : '▸'}</span>}
      </div>

      {open && e.champion && (
        <div className="abilities">
          {KEYS.flatMap((key) => e.champion!.abilities.filter((a) => a.key === key)).map((a, i) => {
            if (a.key !== 'R') {
              return (
                <AbilityRow
                  key={`${a.key}-${i}`}
                  ability={a}
                  ultRank={null}
                  highlighted={props.keyAbilities.includes(a.key)}
                  onClick={() => props.onToggleKey(a.key)}
                />
              )
            }
            const id = `${e.id}:R:${i}`
            const seconds = ultSeconds(a, e.ultRank)
            const timeable = !!timer && seconds !== null && e.ultRank > 0
            return (
              <AbilityRow
                key={`R-${i}`}
                ability={a}
                ultRank={e.ultRank}
                highlighted
                upAt={timer?.timers[id]}
                onClick={timeable ? () => timer!.toggle(id, seconds!) : undefined}
                clickHint={timeable ? (timer!.timers[id] !== undefined ? 'Click to clear' : "Click when it's used") : undefined}
              />
            )
          })}
        </div>
      )}
      {open && !e.champion && <p className="missing">No wiki data for {e.championName}. Run npm run update-data.</p>}
    </section>
  )
}

function AbilityRow({ ability: a, ultRank, highlighted, onClick, upAt, clickHint }: {
  ability: Ability
  ultRank: number | null
  highlighted: boolean
  onClick?: () => void
  upAt?: number
  clickHint?: string
}) {
  const cd = a.recharge ?? a.cooldown
  const hint = clickHint ?? (onClick ? (highlighted ? 'Click to unmark' : 'Click to mark as key ability') : null)
  const tooltip = [a.name, a.range ? `Range: ${a.range}` : null, a.recharge ? 'Time per charge' : null, hint]
    .filter(Boolean).join('\n')

  return (
    <div className={`ability ${highlighted ? 'key' : ''} ${onClick ? 'clickable' : ''}`} onClick={onClick} title={tooltip}>
      <Icon src={a.icon} size={22} alt={a.name} />
      <span className="slot">{a.key}</span>
      <span className="ability-name">{a.name}</span>
      <span className="cds">
        {upAt !== undefined ? (
          <span className="up-at">up {formatGameTime(upAt)}</span>
        ) : cd?.ranks ? (
          <>
            {cd.ranks.map((v, i) => (
              <span key={i} className={ultRank !== null && cd.ranks!.length === 3 ? (i + 1 === ultRank ? 'now' : 'dim') : ''}>
                {i > 0 && <span className="sep">/</span>}
                {v}
              </span>
            ))}
            <span className="unit">s</span>
          </>
        ) : (
          <span className="text">{cd?.text ?? '–'}</span>
        )}
      </span>
    </div>
  )
}
