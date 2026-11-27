import { contextBridge, ipcRenderer } from 'electron'
import type { GameStatus } from '../shared/types'

const api = {
  getStatus: (): Promise<GameStatus> => ipcRenderer.invoke('game-status'),
  onStatus: (cb: (status: GameStatus) => void) => {
    const listener = (_: unknown, status: GameStatus) => cb(status)
    ipcRenderer.on('game-status', listener)
    return () => { ipcRenderer.removeListener('game-status', listener) }
  },
  close: () => ipcRenderer.send('window-close'),
  minimize: () => ipcRenderer.send('window-minimize'),
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
