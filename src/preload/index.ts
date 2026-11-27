import { contextBridge, ipcRenderer } from 'electron'
import type { GameStatus } from '../shared/types'
import type { GameClock } from '../shared/timers'

function subscribe<T>(channel: string, cb: (value: T) => void) {
  const listener = (_: unknown, value: T) => cb(value)
  ipcRenderer.on(channel, listener)
  return () => { ipcRenderer.removeListener(channel, listener) }
}

const api = {
  getStatus: (): Promise<GameStatus> => ipcRenderer.invoke('game-status'),
  onStatus: (cb: (status: GameStatus) => void) => subscribe('game-status', cb),
  onClock: (cb: (clock: GameClock) => void) => subscribe('game-clock', cb),
  close: () => ipcRenderer.send('window-close'),
  minimize: () => ipcRenderer.send('window-minimize'),
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
