import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GameStatus, LiveGame } from '../shared/types'
import type { Build } from '../shared/champselect'
import { localJson } from './local-https'
import { getLookups, importBuild, loadMine, readChampSelect, saveMine } from './lcu'
import { fetchStats } from './stats'
import { DEMO_PICK } from '../shared/demo'

const LIVE_PORT = 2999
const POLL_MS = 2000
const boundsFile = () => join(app.getPath('userData'), 'window.json')

const identity = (p: LiveGame['activePlayer']) => ({
  riotId: p.riotId, riotIdGameName: p.riotIdGameName, riotIdTagLine: p.riotIdTagLine, summonerName: p.summonerName,
})

/**
 * Keeps only the fields the app uses. The full response also carries items, runes, scores, stats
 * and events, which change every second and would make every poll look like a new game state.
 */
function trim(game: LiveGame): LiveGame {
  return {
    activePlayer: identity(game.activePlayer ?? {}),
    allPlayers: game.allPlayers.map((p) => ({
      ...identity(p),
      championName: p.championName,
      rawChampionName: p.rawChampionName,
      level: p.level,
      position: p.position,
      team: p.team,
      summonerSpells: p.summonerSpells,
    })),
  }
}

/** Reads the game's Live Client Data API, which only answers while a game is running. */
async function fetchLiveGame(): Promise<{ game: LiveGame; gameTime: number } | null> {
  try {
    const game = await localJson<LiveGame & { gameData?: { gameTime?: number } }>(LIVE_PORT, '/liveclientdata/allgamedata')
    // During loading the API answers before players are filled in.
    return game.allPlayers?.length ? { game: trim(game), gameTime: game.gameData?.gameTime ?? 0 } : null
  } catch {
    return null
  }
}

function loadBounds(): Electron.Rectangle | null {
  try {
    const b = JSON.parse(readFileSync(boundsFile(), 'utf8')) as Electron.Rectangle
    // Ignore saved positions that are no longer on any screen (monitor unplugged).
    const visible = screen.getAllDisplays().some(({ workArea: w }) =>
      b.x < w.x + w.width && b.x + b.width > w.x && b.y < w.y + w.height && b.y + 40 > w.y)
    return visible ? b : null
  } catch {
    return null
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 420,
    height: 640,
    minWidth: 420, // fits a full Tracker row: two summoners, the ult and three abilities
    minHeight: 200,
    ...loadBounds(),
    frame: false,
    alwaysOnTop: true,
    backgroundColor: '#0e1015',
    title: '1v9.lol',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  })
  // Stay above League in borderless mode.
  win.setAlwaysOnTop(true, 'screen-saver')
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.on('close', () => writeFileSync(boundsFile(), JSON.stringify(win.getBounds())))

  // `npm start -- --demo` opens straight into the sample game.
  const query = process.argv.includes('--demo') ? '?demo' : ''
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL + query)
  else win.loadFile(join(import.meta.dirname, '../renderer/index.html'), { search: query })

  // `npm run dev -- -- --demo-select`: champion select as Ahri mid without the client. Stats are real; Import is off.
  const demoSelect = process.argv.includes('--demo-select')
  let last: GameStatus = { state: 'waiting' }
  let lastJson = JSON.stringify(last)
  let timer: NodeJS.Timeout
  const poll = async () => {
    const live = await fetchLiveGame()
    // Outside a game, the League client says whether champion select is on.
    const champSelect = live ? null : demoSelect ? DEMO_PICK : await readChampSelect()
    const status: GameStatus = live ? { state: 'live', game: live.game }
      : champSelect ? { state: 'champ-select', champSelect } : { state: 'waiting' }
    // The trimmed game only changes on level-ups and the like, so most polls send nothing.
    const json = JSON.stringify(status)
    if (json !== lastJson) {
      last = status
      lastJson = json
      if (!win.isDestroyed()) win.webContents.send('game-status', last)
    }
    // The game clock is sent on its own so it doesn't count as a game change. It drives the optional timers.
    if (live && !win.isDestroyed()) win.webContents.send('game-clock', { gameTime: live.gameTime, at: Date.now() })
    timer = setTimeout(poll, POLL_MS)
  }
  poll()
  win.on('closed', () => clearTimeout(timer))

  ipcMain.handle('game-status', () => last)
  // Champion select actions always act on the pick as it is now, not on what the window last saw.
  const pick = () => (last.state === 'champ-select' && last.champSelect.championId ? last.champSelect : null)
  const need = () => { const p = pick(); if (!p) throw new Error('Not in champion select'); return p }
  // The sample game's preview has no client, so it reads game data from Community Dragon.
  ipcMain.handle('cs-lookups', (_, offline: boolean) => getLookups(demoSelect || offline))
  ipcMain.handle('cs-mine', () => (demoSelect ? null : loadMine(need())))
  // Stats only read lolalytics, so the sample game's preview may ask for its own pick.
  ipcMain.handle('cs-stats', (_, vs: string | null, demo: boolean) => {
    const p = demo ? DEMO_PICK : need()
    return fetchStats(p.championName, p.position, vs ?? undefined)
  })
  const demoOff = () => { throw new Error('Demo: open League and join champion select to import or save.') }
  ipcMain.handle('cs-import', (_, build: Build) => (demoSelect ? demoOff() : importBuild(need(), build)))
  ipcMain.handle('cs-save', () => (demoSelect ? demoOff() : saveMine(need())))
  ipcMain.on('window-close', () => win.close())
  ipcMain.on('window-minimize', () => win.minimize())
}

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
