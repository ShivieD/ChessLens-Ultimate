import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSettings } from '../hooks/useSettings'
import { importGame } from '../services/api'
import type { GameResult } from '../types'

export function ImportGame() {
  const navigate = useNavigate()
  const { settings } = useSettings()
  const [pgn, setPgn] = useState('')
  const [opponent, setOpponent] = useState('')
  const [result, setResult] = useState<GameResult>('win')
  const [platform, setPlatform] = useState('chess.com')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')

  async function handleImport() {
    if (!pgn.trim()) { setError('Please paste a PGN'); return }
    if (!opponent.trim()) { setError('Please enter opponent name'); return }

    setLoading(true)
    setError('')
    setProgress('Sending to engine for analysis...')

    try {
      const { id } = await importGame({
        pgn: pgn.trim(),
        opponent: opponent.trim(),
        result,
        platform,
        apiKey: settings.apiKey || undefined,
        playerName: settings.name || 'Player',
        skillLevel: settings.skillLevel,
      })

      setProgress('Analysis complete! Redirecting...')
      setTimeout(() => navigate(`/game/${id}`), 500)
    } catch (err: any) {
      setError(err.message || 'Import failed. Is the backend running?')
      setLoading(false)
      setProgress('')
    }
  }

  const samplePgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 d5 9. exd5 Nxd5 10. Qb3 Nce7 11. O-O O-O'

  return (
    <>
      <div className="topbar">
        <button className="back-btn" onClick={() => navigate('/')}>
          <svg viewBox="0 0 24 24"><polyline points="15,18 9,12 15,6"/></svg>
        </button>
        <div className="topbar-title">Import Game</div>
      </div>

      <div className="settings-content" style={{ maxWidth: 680 }}>
        <div className="section-header">
          <div className="section-title">Game Details</div>
          <div className="section-line" />
        </div>

        <div className="settings-card">
          <div className="field">
            <label className="field-label">PGN</label>
            <textarea
              className="field-input mono"
              value={pgn}
              onChange={e => { setPgn(e.target.value); setError('') }}
              placeholder="Paste your PGN here..."
              rows={8}
              style={{ resize: 'vertical', lineHeight: 1.6, fontFamily: 'var(--mono)', fontSize: 12 }}
            />
            <div className="field-hint" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              Copy from chess.com or lichess after a game.
              <button
                onClick={() => setPgn(samplePgn)}
                style={{
                  background: 'none', border: '1px solid var(--border)', borderRadius: 4,
                  padding: '2px 8px', fontSize: 11, color: 'var(--accent)', cursor: 'pointer',
                  fontFamily: 'var(--sans)', fontWeight: 600,
                }}
              >
                Load sample
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div className="field">
              <label className="field-label">Opponent</label>
              <input
                className="field-input"
                value={opponent}
                onChange={e => { setOpponent(e.target.value); setError('') }}
                placeholder="e.g. magnus_fan_2024"
              />
            </div>
            <div className="field">
              <label className="field-label">Result</label>
              <select className="field-input" value={result} onChange={e => setResult(e.target.value as GameResult)}>
                <option value="win">Win</option>
                <option value="loss">Loss</option>
                <option value="draw">Draw</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field-label">Platform</label>
            <select className="field-input" value={platform} onChange={e => setPlatform(e.target.value)}>
              <option value="chess.com">chess.com</option>
              <option value="lichess">lichess</option>
              <option value="other">Other</option>
            </select>
          </div>

          {error && (
            <div style={{ padding: '8px 12px', background: 'var(--red-dim)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--red)', fontWeight: 500, marginTop: 8 }}>
              {error}
            </div>
          )}

          {progress && (
            <div style={{ padding: '8px 12px', background: 'var(--accent-dim)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--accent)', fontWeight: 500, marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 14, height: 14, border: '2px solid var(--bg3)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
              {progress}
            </div>
          )}

          <div style={{ marginTop: 24, display: 'flex', gap: 12 }}>
            <button
              className="save-btn"
              onClick={handleImport}
              disabled={loading}
              style={{ opacity: loading ? 0.6 : 1, minWidth: 160 }}
            >
              {loading ? 'Analyzing...' : 'Import & Analyze'}
            </button>
            <button
              onClick={() => navigate('/')}
              style={{ padding: '9px 20px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'var(--bg1)', fontFamily: 'var(--sans)', fontSize: 13, fontWeight: 500, color: 'var(--text1)', cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </div>

        {!settings.apiKey && (
          <div style={{ padding: '12px 16px', background: 'var(--blue-dim)', borderRadius: 'var(--radius)', fontSize: 12, color: 'var(--blue)', lineHeight: 1.6 }}>
            <strong>Tip:</strong> Add your Anthropic API key in{' '}
            <span onClick={() => navigate('/settings')} style={{ textDecoration: 'underline', cursor: 'pointer', fontWeight: 600 }}>Settings</span>
            {' '}to get AI-powered coaching tips. Without it, you'll still get engine analysis.
          </div>
        )}
      </div>
    </>
  )
}
