import { contextBridge, ipcRenderer } from 'electron'
import type { GameStatus } from '../shared/types'
import type { GameClock } from '../shared/timers'
import type { Build, ImportResult, Lookups } from '../shared/champselect'
import type { ChampStats } from '../shared/lolalytics'

function subscribe<T>(channel: string, cb: (value: T) => void) {
  const listener = (_: unknown, value: T) => cb(value)
  ipcRenderer.on(channel, listener)
  return () => { ipcRenderer.removeListener(channel, listener) }
}

const api = {
  getStatus: (): Promise<GameStatus> => ipcRenderer.invoke('game-status'),
  onStatus: (cb: (status: GameStatus) => void) => subscribe('game-status', cb),
  onClock: (cb: (clock: GameClock) => void) => subscribe('game-clock', cb),
  champSelect: {
    lookups: (offline = false): Promise<Lookups> => ipcRenderer.invoke('cs-lookups', offline),
    mine: (): Promise<Build | null> => ipcRenderer.invoke('cs-mine'),
    /** Master+ stats for your pick (or the sample game's, with demo), optionally against one enemy champion (by name). */
    stats: (vs: string | null, demo = false): Promise<ChampStats> => ipcRenderer.invoke('cs-stats', vs, demo),
    import: (build: Build): Promise<ImportResult> => ipcRenderer.invoke('cs-import', build),
    saveMine: (): Promise<Build> => ipcRenderer.invoke('cs-save'),
  },
  close: () => ipcRenderer.send('window-close'),
  minimize: () => ipcRenderer.send('window-minimize'),
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
