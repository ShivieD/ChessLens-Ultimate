import { useState } from 'react'

interface Props { onComplete: (name: string, videodbApiKey: string, collectionId: string) => void }

export function Onboarding({ onComplete }: Props) {
  const [name, setName] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [status, setStatus] = useState<'idle' | 'verifying' | 'error'>('idle')
  const [errorMsg, setErrorMsg] = useState('')

  async function handleStart() {
    if (!name.trim()) return
    if (!apiKey.trim()) { setErrorMsg('API key is required'); setStatus('error'); return }

    setStatus('verifying')
    setErrorMsg('')

    try {
      let valid = false

      if (window.electronAPI) {
        // Electron: verify via IPC → main process
        const result = await window.electronAPI.verifyKey(apiKey.trim())
        valid = result.valid
      } else {
        // Browser fallback: just accept the key (no server needed)
        valid = apiKey.trim().length > 10
      }

      if (valid) {
        onComplete(name.trim(), apiKey.trim(), '')
      } else {
        setStatus('error')
        setErrorMsg('Invalid API key. Check your key at console.videodb.io')
      }
    } catch {
      setStatus('error')
      setErrorMsg('Could not verify key. Check your connection and try again.')
    }
  }

  return (
    <div className="onboarding-overlay">
      <div className="onboarding-card">
        <div className="ob-logo">Chess<em>Lens</em></div>
        <div className="ob-subtitle">Real-time chess coaching powered by<br/>screen analysis & engine intelligence</div>
        <div className="ob-field">
          <label className="ob-label">Your Name</label>
          <input className="ob-input ob-input-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Shivani" />
        </div>
        <div className="ob-field">
          <label className="ob-label">VideoDB API Key</label>
          <input
            className="ob-input"
            type="password"
            value={apiKey}
            onChange={e => { setApiKey(e.target.value); setStatus('idle'); setErrorMsg('') }}
            placeholder="Enter your VideoDB API key"
            onKeyDown={e => { if (e.key === 'Enter') handleStart() }}
          />
          <div style={{ fontSize: 11, color: status === 'error' ? 'var(--red)' : 'var(--text2)', marginTop: 6, lineHeight: 1.5 }}>
            {status === 'error' ? errorMsg : 'Get your key at console.videodb.io'}
          </div>
        </div>
        <button
          className="ob-start-btn"
          onClick={handleStart}
          disabled={status === 'verifying'}
          style={status === 'verifying' ? { opacity: 0.6 } : undefined}
        >
          {status === 'verifying' ? 'Verifying...' : 'Start Chess Lens'}
        </button>
        <div className="ob-hint">Open a game on chess.com or lichess, then Chess Lens will analyze your screen in real-time.</div>
      </div>
    </div>
  )
}
