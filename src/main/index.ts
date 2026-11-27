import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { request } from 'node:https'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GameStatus, LiveGame } from '../shared/types'

const LIVE_URL = 'https://127.0.0.1:2999/liveclientdata/allgamedata'
const POLL_MS = 2000
const boundsFile = () => join(app.getPath('userData'), 'window.json')

const identity = (p: LiveGame['activePlayer']) => ({
  riotId: p.riotId, riotIdGameName: p.riotIdGameName, riotIdTagLine: p.riotIdTagLine, summonerName: p.summonerName,
})

/**
 * Keeps only the fields the sheet uses. The full response also carries items, runes, scores, stats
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

/**
 * Reads the game's Live Client Data API. The game serves it on localhost with a self-signed Riot
 * certificate, so certificate checks are off for this one local request only.
 */
function fetchLiveGame(): Promise<{ game: LiveGame; gameTime: number } | null> {
  return new Promise((resolve) => {
    const req = request(LIVE_URL, { rejectUnauthorized: false, timeout: 1500 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return resolve(null) }
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => (body += chunk))
      res.on('end', () => {
        try {
          const game = JSON.parse(body) as LiveGame & { gameData?: { gameTime?: number } }
          // During loading the API answers before players are filled in.
          resolve(game.allPlayers?.length ? { game: trim(game), gameTime: game.gameData?.gameTime ?? 0 } : null)
        } catch {
          resolve(null)
        }
      })
    })
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve(null))
    req.end()
  })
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
    title: 'Envy Custom Client',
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

  let last: GameStatus = { state: 'waiting' }
  let lastJson = JSON.stringify(last)
  let timer: NodeJS.Timeout
  const poll = async () => {
    const live = await fetchLiveGame()
    const status: GameStatus = live ? { state: 'live', game: live.game } : { state: 'waiting' }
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
  ipcMain.on('window-close', () => win.close())
  ipcMain.on('window-minimize', () => win.minimize())
}

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
