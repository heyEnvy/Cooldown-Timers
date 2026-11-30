import { useEffect, useMemo, useState } from 'react'
import rawData from '../../../data/game-data.json'
import type { AbilityKey, GameData, GameStatus } from '../../shared/types'
import { buildEnemies, hasLaneView, POSITION_LABEL } from '../../shared/view'
import { DEMO_GAME, DEMO_PICK } from '../../shared/demo'
import { gameTimeNow, type GameClock } from '../../shared/timers'
import { DEFAULT_KEY_ABILITIES } from './keyAbilities'
import { EnemyCard } from './Sheet'
import { Tracker } from './Tracker'
import { ChampSelect } from './ChampSelect'
import { CloseGlyph, MinimizeGlyph } from './ui'

const data = rawData as GameData
/** Basic abilities with a rank 1 cooldown this long show in the Tracker by default. */
const LONG_COOLDOWN = 60

/** Timer id -> game time (seconds) when it's back up. */
type Timers = Record<string, number>
export type TimerControls = { timers: Timers; toggle: (id: string, seconds: number) => void } | null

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

/** Abilities marked by default: the hand-picked list plus anything with a very long cooldown. */
const defaultKeys = (apiName: string): AbilityKey[] => {
  const long = (data.champions[apiName]?.abilities ?? [])
    .filter((a) => a.key !== 'R' && ((a.recharge ?? a.cooldown)?.ranks?.[0] ?? 0) >= LONG_COOLDOWN)
    .map((a) => a.key)
  return [...new Set([...(DEFAULT_KEY_ABILITIES[apiName] ?? []), ...long])]
}

export function App() {
  const [status, setStatus] = useState<GameStatus>({ state: 'waiting' })
  const [demo, setDemo] = useState(() => new URLSearchParams(location.search).has('demo'))
  const [view, setView] = useStored<'tracker' | 'sheet' | 'build'>('view', 'tracker')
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
  const champSelect = status.state === 'champ-select' ? status.champSelect : null
  const championNamed = (name: string) => Object.values(data.champions).find((c) => c.name === name) ?? null
  const pickedChampion = champSelect ? championNamed(champSelect.championName) : null

  // The game loading in means champion select is over: open the Tracker.
  useEffect(() => { if (live) setView('tracker') }, [live])
  const game = live ? status.game : demo ? DEMO_GAME : null
  const { me, enemies } = useMemo(() => (game ? buildEnemies(game, data) : { me: null, enemies: [] }), [game])
  const laneAvailable = hasLaneView(enemies)
  const laneMode = mode === 'lane' && laneAvailable
  // Runes and build only have a tab in the sample game; a real game shows them in champion select.
  const showBuild = demo && !live
  const shown = view === 'build' && !showBuild ? 'tracker' : view

  // The demo has no game clock, so it starts one at the sample game's time.
  useEffect(() => {
    if (!live && demo) setClock({ gameTime: 754, at: Date.now() })
  }, [live, demo])

  // A new game, or leaving one, clears the timers.
  useEffect(() => {
    setTimers({})
    if (!live && !demo) setClock(null)
  }, [live, demo, me?.championName])

  // While any timer is set, re-render each second and drop the ones that are back up.
  const hasTimers = Object.keys(timers).length > 0
  useEffect(() => {
    if (!hasTimers || !clock) return
    const id = setInterval(() => {
      const now = gameTimeNow(clock)
      setTick((t) => t + 1)
      setTimers((ts) => {
        const left = Object.entries(ts).filter(([, upAt]) => upAt > now)
        return left.length === Object.keys(ts).length ? ts : Object.fromEntries(left)
      })
    }, 1000)
    return () => clearInterval(id)
  }, [hasTimers, clock])

  /** Click once when it's used, click again to clear it. */
  const toggleTimer = (id: string, seconds: number) => {
    if (!clock) return
    setTimers((ts) => {
      const next = { ...ts }
      if (next[id] !== undefined) delete next[id]
      else next[id] = gameTimeNow(clock) + seconds
      return next
    })
  }
  const timerControls: TimerControls = timersOn && clock ? { timers, toggle: toggleTimer } : null

  const keysFor = (apiName: string) => keyAbilities[apiName] ?? defaultKeys(apiName)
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
        <span className="title">1v9.lol</span>
        <span className={`pill ${live ? 'live' : champSelect ? 'select' : demo ? 'demo' : ''}`}>
          {live ? 'In game' : champSelect ? 'Champ select' : demo ? 'Demo' : 'Waiting'}
        </span>
        <div className="spacer" />
        <button className="icon-btn" onClick={() => window.api.minimize()} aria-label="Minimize"><MinimizeGlyph /></button>
        <button className="icon-btn close" onClick={() => window.api.close()} aria-label="Close"><CloseGlyph /></button>
      </header>

      {champSelect && (
        <nav className="toolbar">
          <div className="segmented" role="tablist">
            <button role="tab" aria-selected className="on">Champ select</button>
            <button role="tab" aria-selected={false} disabled title="Opens when the game loads">Tracker</button>
            <button role="tab" aria-selected={false} disabled title="Opens when the game loads">Sheet</button>
          </div>
        </nav>
      )}

      {!champSelect && me && (
        <nav className="toolbar">
          <div className="segmented" role="tablist">
            <button role="tab" aria-selected={shown === 'tracker'} className={shown === 'tracker' ? 'on' : ''} onClick={() => setView('tracker')}>Tracker</button>
            <button role="tab" aria-selected={shown === 'sheet'} className={shown === 'sheet' ? 'on' : ''} onClick={() => setView('sheet')}>Sheet</button>
            {showBuild && (
              <button role="tab" aria-selected={shown === 'build'} className={shown === 'build' ? 'on' : ''} onClick={() => setView('build')}>Runes &amp; build</button>
            )}
          </div>
          {shown === 'sheet' && (
            <div className="segmented" title={laneAvailable ? '' : 'Lane view needs a known lane (not jungle)'}>
              <button className={laneMode ? 'on' : ''} disabled={!laneAvailable} onClick={() => setMode('lane')}>Lane</button>
              <button className={!laneMode ? 'on' : ''} onClick={() => setMode('all')}>All</button>
            </div>
          )}
          <div className="spacer" />
          {shown !== 'build' && <button
            className={`toggle ${timersOn ? 'on' : ''}`}
            aria-pressed={timersOn}
            onClick={() => { setTimersOn(!timersOn); setTimers({}) }}
            title={'For custom games only.\nWhen on, click a summoner spell or ability when it\'s used to see when it\'s back up.'}
          >
            <span className="dot" aria-hidden />
            Timers
          </button>}
        </nav>
      )}

      <main className="content">
        {champSelect ? (
          <ChampSelect cs={champSelect} champion={pickedChampion} />
        ) : !game ? (
          <div className="empty">
            <p className="empty-title">Waiting for a game</p>
            <p>Runes and your build show up in champion select. Cooldowns fill in after the loading screen. Use Borderless or Windowed mode so the window can stay on top.</p>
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
            {shown === 'build' ? (
              <ChampSelect cs={DEMO_PICK} champion={championNamed(DEMO_PICK.championName)} demo />
            ) : shown === 'tracker' ? (
              <Tracker enemies={enemies} keysFor={keysFor} timer={timerControls} />
            ) : (
              enemies.map((e) => (
                <EnemyCard
                  key={e.id}
                  enemy={e}
                  open={!laneMode || e.inLane || expanded.has(e.id)}
                  collapsible={laneMode && !e.inLane}
                  onToggleOpen={() => toggleExpanded(e.id)}
                  marked={e.champion ? keysFor(e.champion.apiName) : []}
                  onToggleMark={(k) => e.champion && toggleKey(e.champion.apiName, k)}
                  timer={timerControls}
                />
              ))
            )}
          </>
        )}
      </main>

      <footer className="footer">
        {champSelect
          ? 'Master+ stats from lolalytics.com. Nothing changes in the client until you click Import.'
          : 'Base cooldowns, before ability haste. Data from the League of Legends Wiki (CC BY-SA).'}
      </footer>
    </div>
  )
}
