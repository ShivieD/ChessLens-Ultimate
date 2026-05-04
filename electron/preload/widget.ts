/**
 * Preload script for the widget window.
 * Exposes a safe IPC bridge as window.widgetAPI.
 */

import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('widgetAPI', {
  // Actions
  stop: () => ipcRenderer.send('widget:stop'),
  hide: () => ipcRenderer.send('widget:hide'),
  showMain: () => ipcRenderer.send('widget:show-main'),
  reportHeight: (h: number) => ipcRenderer.send('widget:content-height', h),

  // Events from main process
  onSessionState: (cb: (data: { isRecording: boolean; playerColor?: string }) => void) => {
    ipcRenderer.on('widget:session-state', (_e, data) => cb(data))
  },
  onFen: (cb: (data: { fen: string; perspective: string; turn: string | null }) => void) => {
    ipcRenderer.on('widget:fen', (_e, data) => cb(data))
  },
  onEngine: (cb: (data: { fen: string; bestMove: string; bestMoveSan: string; eval: number; mate: number | null }) => void) => {
    ipcRenderer.on('widget:engine', (_e, data) => cb(data))
  },
  onStatus: (cb: (msg: string) => void) => {
    ipcRenderer.on('widget:status', (_e, msg) => cb(msg))
  },
})
