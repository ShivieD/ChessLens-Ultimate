/**
 * Preload script for the main window.
 * Exposes a safe IPC bridge as window.electronAPI.
 */

import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  // Recording
  startRecording: (opts: { apiKey: string; playerColor: 'white' | 'black' }) =>
    ipcRenderer.invoke('start-recording', opts),
  stopRecording: () =>
    ipcRenderer.invoke('stop-recording'),

  // VideoDB
  verifyKey: (apiKey: string) =>
    ipcRenderer.invoke('verify-videodb-key', apiKey),

  // Events from main process
  onPositionUpdate: (cb: (data: any) => void) => {
    const handler = (_e: any, data: any) => cb(data)
    ipcRenderer.on('main:position-update', handler)
    return () => ipcRenderer.removeListener('main:position-update', handler)
  },
  onRecordingStopped: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('main:recording-stopped', handler)
    return () => ipcRenderer.removeListener('main:recording-stopped', handler)
  },
})
