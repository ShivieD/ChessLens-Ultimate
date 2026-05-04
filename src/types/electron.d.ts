// Global type for main window electronAPI
interface ElectronAPI {
  startRecording: (opts: { apiKey: string; playerColor: 'white' | 'black' }) => Promise<{ ok: boolean; error?: string }>
  stopRecording: () => Promise<{ ok: boolean }>
  verifyKey: (apiKey: string) => Promise<{ valid: boolean }>
  onPositionUpdate: (cb: (data: any) => void) => () => void
  onRecordingStopped: (cb: () => void) => () => void
}

interface Window {
  electronAPI?: ElectronAPI
}
