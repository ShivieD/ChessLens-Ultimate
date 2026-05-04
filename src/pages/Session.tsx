import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSettings } from '../hooks/useSettings'

type SessionPhase = 'setup' | 'recording' | 'stopping'

export function Session() {
  const navigate = useNavigate()
  const { settings } = useSettings()
  const hasVideoDBKey = Boolean(settings.videodbApiKey)
  const hasElectron = Boolean(window.electronAPI)

  const [phase, setPhase] = useState<SessionPhase>('setup')
  const [playerColor, setPlayerColor] = useState<'white' | 'black'>('white')
  const [seconds, setSeconds] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [currentFen, setCurrentFen] = useState<string | null>(null)

  // Timer for recording phase
  useEffect(() => {
    if (phase !== 'recording') return
    const t = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [phase])

  // Listen for events from main process
  useEffect(() => {
    if (!window.electronAPI) return
    const unsub1 = window.electronAPI.onPositionUpdate((data: any) => {
      setCurrentFen(data.fen)
    })
    const unsub2 = window.electronAPI.onRecordingStopped(() => {
      setPhase('stopping')
      setTimeout(() => { setPhase('setup'); navigate('/') }, 2000)
    })
    return () => { unsub1(); unsub2() }
  }, [navigate])

  const startRecording = useCallback(async () => {
    if (!hasVideoDBKey) {
      setErrorMsg('Add your VideoDB API key in Settings first.')
      return
    }
    if (!hasElectron) {
      setErrorMsg('Electron API not available. Make sure you\'re running the desktop app.')
      return
    }

    setErrorMsg(null)
    const result = await window.electronAPI!.startRecording({
      apiKey: settings.videodbApiKey,
      playerColor,
    })

    if (result.ok) {
      setPhase('recording')
      setSeconds(0)
    } else {
      setErrorMsg(result.error || 'Failed to start recording')
    }
  }, [hasVideoDBKey, hasElectron, settings.videodbApiKey, playerColor])

  const stopRecording = useCallback(async () => {
    if (window.electronAPI) {
      await window.electronAPI.stopRecording()
    }
    setPhase('stopping')
    setTimeout(() => navigate('/'), 2000)
  }, [navigate])

  const formatTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

  // ── Stopping ────────────────────────────────────────────────────────────
  if (phase === 'stopping') {
    return (
      <div className="transition-overlay">
        <div className="t-logo">Chess<em>Lens</em></div>
        <div className="t-spinner-ring" />
        <div className="t-message">Session ended.</div>
        <div className="t-action-text">Returning to library</div>
      </div>
    )
  }

  // ── Recording ───────────────────────────────────────────────────────────
  if (phase === 'recording') {
    return (
      <>
        <div className="topbar">
          <div className="topbar-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--red)', animation: 'pulse-rec 1.5s ease infinite' }} />
            Recording &mdash; {formatTime(seconds)}
          </div>
        </div>
        <div className="settings-content" style={{ maxWidth: 520 }}>
          <div className="settings-card" style={{ textAlign: 'center', padding: 40 }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>
              <svg viewBox="0 0 24 24" style={{ width: 48, height: 48, stroke: 'var(--accent)', fill: 'none', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
                <circle cx="12" cy="12" r="10"/>
                <circle cx="12" cy="12" r="3" fill="var(--red)"/>
              </svg>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text0)', marginBottom: 8 }}>
              Session Active
            </div>
            <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.6, marginBottom: 20 }}>
              The floating widget is analyzing your screen in real-time.
              {currentFen && (
                <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--accent)', marginTop: 8 }}>
                  Last position detected
                </div>
              )}
            </div>
            <div style={{ fontFamily: 'var(--mono)', fontSize: 36, fontWeight: 800, color: 'var(--text0)', marginBottom: 20 }}>
              {formatTime(seconds)}
            </div>
            <button
              onClick={stopRecording}
              style={{
                padding: '12px 32px', borderRadius: 'var(--radius)', border: 'none',
                background: 'var(--red)', color: '#fff', fontFamily: 'var(--sans)',
                fontSize: 14, fontWeight: 700, cursor: 'pointer',
              }}
            >
              Stop Recording
            </button>
          </div>
        </div>
      </>
    )
  }

  // ── Setup ───────────────────────────────────────────────────────────────
  return (
    <>
      <div className="topbar">
        <button className="back-btn" onClick={() => navigate('/')}>
          <svg viewBox="0 0 24 24"><polyline points="15,18 9,12 15,6"/></svg>
        </button>
        <div className="topbar-title">New Session</div>
      </div>

      <div className="settings-content" style={{ maxWidth: 520 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.6, maxWidth: 400, margin: '0 auto' }}>
            Open a chess game on chess.com or lichess, then start recording.
            ChessLens captures your screen and coaches you in real-time via the floating widget.
          </div>
        </div>

        <div className="section-header">
          <div className="section-title">Session Config</div>
          <div className="section-line" />
        </div>

        <div className="settings-card">
          <div className="field">
            <label className="field-label">Your Color</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['white', 'black'] as const).map(color => (
                <button
                  key={color}
                  onClick={() => setPlayerColor(color)}
                  className="field-input"
                  style={{
                    flex: 1, textAlign: 'center', cursor: 'pointer', fontWeight: 600,
                    borderColor: playerColor === color ? 'var(--accent)' : undefined,
                    background: playerColor === color ? 'var(--accent-dim)' : undefined,
                    color: playerColor === color ? 'var(--accent)' : 'var(--text1)',
                  }}
                >
                  {color === 'white' ? 'White' : 'Black'}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label className="field-label">Coach</label>
            <div className="field-input" style={{ background: 'var(--bg2)', color: 'var(--text0)', fontWeight: 500 }}>
              {settings.coachPersonality === 'default' ? 'Default Coach' :
                settings.coachPersonality.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
            </div>
            <div className="field-hint">
              Change in{' '}
              <button onClick={() => navigate('/settings')} style={{ color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 11, padding: 0 }}>Settings</button>.
            </div>
          </div>

          <button
            onClick={startRecording}
            disabled={!hasVideoDBKey}
            style={{
              width: '100%', marginTop: 16, padding: '13px 24px', borderRadius: 'var(--radius)',
              border: 'none', cursor: hasVideoDBKey ? 'pointer' : 'not-allowed',
              background: hasVideoDBKey ? 'var(--accent)' : 'var(--bg3)',
              color: hasVideoDBKey ? '#fff' : 'var(--text2)',
              fontFamily: 'var(--sans)', fontSize: 14, fontWeight: 700,
            }}
          >
            Start Recording
          </button>

          {errorMsg && (
            <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 10, textAlign: 'center' }}>{errorMsg}</div>
          )}

          {!hasVideoDBKey && (
            <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 10, textAlign: 'center' }}>
              VideoDB API key required.{' '}
              <button onClick={() => navigate('/settings')} style={{ color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 12, padding: 0 }}>Go to Settings</button>
            </div>
          )}

          {!hasElectron && (
            <div style={{ fontSize: 12, color: 'var(--yellow)', marginTop: 10, textAlign: 'center', lineHeight: 1.5 }}>
              Running in browser mode. Screen capture requires the desktop app.
            </div>
          )}
        </div>

        <div className="section-header">
          <div className="section-title">How it works</div>
          <div className="section-line" />
        </div>

        <div className="settings-card" style={{ padding: 20 }}>
          {[
            ['Screen Capture', 'Captures your full screen every 2 seconds via Electron.'],
            ['FEN Extraction', 'GPT-5.4 vision reads the board position from the screenshot.'],
            ['Engine Analysis', 'Sends the position to chess-api.com for best move + evaluation.'],
            ['Floating Widget', 'Always-on-top overlay shows the best move right next to your game.'],
          ].map(([title, desc], i) => (
            <div key={i} style={{ display: 'flex', gap: 12, marginBottom: i < 3 ? 14 : 0 }}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                background: 'var(--accent-dim)', color: 'var(--accent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 700, fontFamily: 'var(--mono)',
              }}>{i + 1}</div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text0)' }}>{title}</div>
                <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2, lineHeight: 1.5 }}>{desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
