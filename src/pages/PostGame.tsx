import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getGameById } from '../mocks/games'
import { fetchGame } from '../services/api'
import { Chessboard } from '../components/ui/Chessboard'
import { useKeyboard } from '../hooks/useKeyboard'
import { useSettings } from '../hooks/useSettings'
import { squareToCoords } from '../engine/chess-logic'
import type { MoveClassification, GameData } from '../types'

type RightMode = 'replay' | 'explorer'

export function PostGame() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { settings } = useSettings()

  // Try mock data first (for demo games), then try API
  const mockGame = getGameById(id || '')
  const [apiGame, setApiGame] = useState<GameData | null>(null)
  const [loading, setLoading] = useState(!mockGame)

  useEffect(() => {
    if (mockGame || !id) return
    fetchGame(id)
      .then(g => { setApiGame(g); setLoading(false) })
      .catch(() => setLoading(false))
  }, [id, mockGame])

  const game = mockGame || apiGame

  const [activeMove, setActiveMove] = useState(0)
  const [rightMode, setRightMode] = useState<RightMode>('replay')
  const [isPlaying, setIsPlaying] = useState(false)
  const [videoTime, setVideoTime] = useState(0)
  const movesScrollRef = useRef<HTMLDivElement>(null)
  const winChartRef = useRef<HTMLCanvasElement>(null)
  const barChartRef = useRef<HTMLCanvasElement>(null)

  const handlers = useMemo(() => ({
    'left': () => setActiveMove(prev => Math.max(0, prev - 1)),
    'right': () => setActiveMove(prev => game ? Math.min(game.moves.length - 1, prev + 1) : prev),
  }), [game])
  useKeyboard(handlers)

  // Auto-scroll move list
  useEffect(() => {
    if (!movesScrollRef.current) return
    const row = movesScrollRef.current.querySelector('.pg2-move-active')
    if (row) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [activeMove])

  // Draw win probability chart
  const drawWinChart = useCallback(() => {
    const canvas = winChartRef.current
    if (!canvas || !game) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const w = canvas.offsetWidth
    const h = 140
    canvas.width = w * dpr
    canvas.height = h * dpr
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    ctx.scale(dpr, dpr)

    const pad = { top: 8, right: 8, bottom: 24, left: 36 }
    const cw = w - pad.left - pad.right
    const ch = h - pad.top - pad.bottom
    const prob = game.winProb
    const n = prob.length
    if (n < 2) return
    const stepX = cw / (n - 1)

    // Grid lines
    ctx.strokeStyle = 'rgba(0,0,0,0.06)'
    ctx.lineWidth = 0.5
    for (const pct of [25, 50, 75]) {
      const y = pad.top + ch - (pct / 100) * ch
      ctx.beginPath()
      ctx.moveTo(pad.left, y)
      ctx.lineTo(pad.left + cw, y)
      ctx.stroke()
      ctx.fillStyle = '#c0bbb5'
      ctx.font = '9px JetBrains Mono, monospace'
      ctx.textAlign = 'right'
      ctx.fillText(pct + '%', pad.left - 4, y + 3)
    }

    // 50% dashed line
    ctx.strokeStyle = 'rgba(0,0,0,0.1)'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 3])
    const midY = pad.top + ch / 2
    ctx.beginPath()
    ctx.moveTo(pad.left, midY)
    ctx.lineTo(pad.left + cw, midY)
    ctx.stroke()
    ctx.setLineDash([])

    // User fill
    ctx.beginPath()
    prob.forEach((d, i) => {
      const x = pad.left + i * stepX
      const y = pad.top + ch - (d[0] / 100) * ch
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    })
    ctx.lineTo(pad.left + cw, pad.top + ch)
    ctx.lineTo(pad.left, pad.top + ch)
    ctx.closePath()
    ctx.fillStyle = 'rgba(45,158,107,0.10)'
    ctx.fill()

    // User line
    ctx.beginPath()
    prob.forEach((d, i) => {
      const x = pad.left + i * stepX
      const y = pad.top + ch - (d[0] / 100) * ch
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    })
    ctx.strokeStyle = '#2d9e6b'
    ctx.lineWidth = 2
    ctx.stroke()

    // Opponent dashed line
    ctx.beginPath()
    prob.forEach((d, i) => {
      const x = pad.left + i * stepX
      const y = pad.top + ch - (d[1] / 100) * ch
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    })
    ctx.strokeStyle = '#e8734a'
    ctx.lineWidth = 1.5
    ctx.setLineDash([4, 3])
    ctx.stroke()
    ctx.setLineDash([])

    // Key moment dots
    game.keyMoments.forEach(km => {
      const idx = km.moveNumber - 1
      if (idx >= 0 && idx < n) {
        const x = pad.left + idx * stepX
        const y = pad.top + ch - (prob[idx][0] / 100) * ch
        const color = km.classification === 'blunder' ? '#c94c4c' : km.classification === 'mistake' ? '#c49a20' : '#2d9e6b'
        ctx.beginPath()
        ctx.arc(x, y, 4, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    })

    // X labels
    ctx.fillStyle = '#c0bbb5'
    ctx.font = '9px JetBrains Mono, monospace'
    ctx.textAlign = 'center'
    const labelStep = n > 20 ? Math.ceil(n / 12) : 1
    for (let i = 0; i < n; i += labelStep) {
      const x = pad.left + i * stepX
      ctx.fillText((i + 1).toString(), x, h - 4)
    }
  }, [game])

  // Draw bar chart
  const drawBarChart = useCallback(() => {
    const canvas = barChartRef.current
    if (!canvas || !game) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const w = canvas.offsetWidth
    const h = canvas.offsetHeight
    canvas.width = w * dpr
    canvas.height = h * dpr
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    ctx.scale(dpr, dpr)

    const pad = { top: 10, right: 10, bottom: 20, left: 10 }
    const cw = w - pad.left - pad.right
    const ch = h - pad.top - pad.bottom
    const prob = game.winProb
    const n = prob.length
    const barWidth = Math.max(3, (cw / (n * 2)) - 2)
    const gap = 1
    const pairWidth = barWidth * 2 + gap
    const totalWidth = n * pairWidth + (n - 1) * 2
    const startX = pad.left + (cw - totalWidth) / 2
    const baseY = pad.top + ch / 2

    // Baseline
    ctx.strokeStyle = 'rgba(0,0,0,0.1)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(pad.left, baseY)
    ctx.lineTo(w - pad.right, baseY)
    ctx.stroke()

    prob.forEach((d, i) => {
      const x = startX + i * (pairWidth + 2)
      const userHeight = (d[0] / 100) * (ch / 2)
      ctx.fillStyle = '#2d9e6b'
      ctx.fillRect(x, baseY - userHeight, barWidth, userHeight)
      const oppHeight = (d[1] / 100) * (ch / 2)
      ctx.fillStyle = '#e8734a'
      ctx.fillRect(x + barWidth + gap, baseY, barWidth, oppHeight)
    })

    ctx.fillStyle = '#8a857f'
    ctx.font = '9px JetBrains Mono, monospace'
    ctx.textAlign = 'center'
    const labelStep = n > 20 ? Math.ceil(n / 12) : 1
    prob.forEach((_d, i) => {
      if (i % labelStep !== 0) return
      const x = startX + i * (pairWidth + 2) + pairWidth / 2
      ctx.fillText((i + 1).toString(), x, h - pad.bottom + 12)
    })
  }, [game])

  useEffect(() => {
    drawWinChart()
    drawBarChart()
    const onResize = () => { drawWinChart(); drawBarChart() }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [drawWinChart, drawBarChart])

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
        <div style={{ width: 24, height: 24, border: '3px solid var(--bg3)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 0.9s linear infinite' }} />
        <p style={{ fontSize: 13, color: 'var(--text2)' }}>Loading game analysis...</p>
      </div>
    )
  }

  if (!game) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8 }}>
        <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--text1)' }}>Game not found</p>
        <button onClick={() => navigate('/')} style={{ color: 'var(--accent)', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: 'none', border: 'none', fontFamily: 'var(--sans)' }}>Back to Library</button>
      </div>
    )
  }

  const currentMove = game.moves[activeMove]
  const userName = settings.name || 'You'

  const classCounts = (() => {
    const c: Record<MoveClassification, number> = { brilliant: 0, great: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }
    game.moves.forEach(m => c[m.classification]++)
    return c
  })()

  const chipData: { cls: MoveClassification; label: string; cssClass: string }[] = [
    { cls: 'best', label: 'Best', cssClass: 'chip-best' },
    { cls: 'great', label: 'Great', cssClass: 'chip-best' },
    { cls: 'brilliant', label: 'Brilliant', cssClass: 'chip-good' },
    { cls: 'good', label: 'Good', cssClass: 'chip-good' },
    { cls: 'inaccuracy', label: 'Inaccuracies', cssClass: 'chip-inaccuracy' },
    { cls: 'mistake', label: 'Mistakes', cssClass: 'chip-mistake' },
    { cls: 'blunder', label: 'Blunders', cssClass: 'chip-blunder' },
  ]

  const formatVideoTime = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0')
    const s = (sec % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  const seekVideo = (sec: number) => {
    setVideoTime(sec)
    setRightMode('replay')
  }

  const jumpToMoment = (moveNumber: number, san: string, videoTimestamp: number) => {
    // Find the move index matching this key moment
    const idx = game.moves.findIndex(m => m.moveNumber === moveNumber && m.san === san)
    if (idx >= 0) {
      setActiveMove(idx)
      setRightMode('explorer')
    }
    setVideoTime(videoTimestamp)
  }

  // Group moves into pairs for the all-moves table
  const movePairs = (() => {
    const pairs: { n: number; white?: typeof game.moves[0]; black?: typeof game.moves[0]; whiteIdx: number; blackIdx: number }[] = []
    for (let i = 0; i < game.moves.length; i++) {
      const m = game.moves[i]
      if (m.isWhite) {
        pairs.push({ n: m.moveNumber, white: m, whiteIdx: i, black: undefined, blackIdx: -1 })
      } else {
        if (pairs.length > 0 && pairs[pairs.length - 1].n === m.moveNumber) {
          pairs[pairs.length - 1].black = m
          pairs[pairs.length - 1].blackIdx = i
        } else {
          pairs.push({ n: m.moveNumber, white: undefined, whiteIdx: -1, black: m, blackIdx: i })
        }
      }
    }
    return pairs
  })()

  const tagClass = (cls: MoveClassification) => {
    const map: Record<MoveClassification, string> = {
      best: 'tag-best', great: 'tag-best', brilliant: 'tag-best',
      good: 'tag-good', inaccuracy: 'tag-inaccuracy', mistake: 'tag-mistake', blunder: 'tag-blunder',
    }
    return map[cls]
  }

  const showTag = (cls: MoveClassification) => ['best', 'brilliant', 'great', 'inaccuracy', 'mistake', 'blunder'].includes(cls)

  return (
    <div className="pg2-shell">
      {/* Topbar */}
      <header className="pg2-topbar">
        <button className="back-btn" onClick={() => navigate('/')}>
          <svg viewBox="0 0 24 24"><polyline points="15,18 9,12 15,6"/></svg>
        </button>
        <span className="pg2-game-title">vs {game.opponent}</span>
        <div className="pg2-topbar-meta">
          <span>Rapid 10+0</span><span className="pg2-sep">&middot;</span>
          <span>{game.date}</span><span className="pg2-sep">&middot;</span>
          <span>{game.duration}</span>
        </div>
        <span className={`pg2-topbar-badge badge-${game.result}`}>
          {game.result === 'win' ? `${userName} Wins` : game.result === 'loss' ? `${game.opponent} Wins` : 'Draw'}
        </span>
      </header>

      {/* Analysis column */}
      <div className="pg2-analysis">
        {/* Accuracy strip */}
        <div className="pg2-acc-strip">
          <div className="pg2-acc-block">
            <div className="pg2-acc-label">Your accuracy</div>
            <div className="pg2-acc-val" style={{ color: 'var(--green)' }}>
              {game.accuracy}<span className="pg2-acc-pct">%</span>
            </div>
            <div className="pg2-acc-bar-track">
              <div className="pg2-acc-bar-fill" style={{ width: `${game.accuracy}%`, background: 'var(--green)' }} />
            </div>
          </div>
          <div className="pg2-acc-divider" />
          <div className="pg2-acc-block">
            <div className="pg2-acc-label">Opponent accuracy</div>
            <div className="pg2-acc-val" style={{ color: 'var(--accent)' }}>
              {game.opponentAccuracy}<span className="pg2-acc-pct">%</span>
            </div>
            <div className="pg2-acc-bar-track">
              <div className="pg2-acc-bar-fill" style={{ width: `${game.opponentAccuracy}%`, background: 'var(--accent)' }} />
            </div>
          </div>
          <div className="pg2-acc-divider" />
          <div style={{ minWidth: 140 }}>
            <div className="pg2-acc-label">Opening</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text0)', marginBottom: 8 }}>
              {game.opening} &middot; {game.variant}
            </div>
            <div className="pg2-acc-label">Total moves</div>
            <div style={{ fontFamily: 'var(--mono)', fontSize: 24, fontWeight: 600, color: 'var(--text0)' }}>
              {game.totalMoves}
            </div>
          </div>
        </div>

        {/* Quality chips */}
        <div className="pg2-quality-row">
          {chipData.filter(c => classCounts[c.cls] > 0).map(c => (
            <div key={c.cls} className={`pg2-quality-chip ${c.cssClass}`}>
              <span className="pg2-chip-count">{classCounts[c.cls]}</span> {c.label}
            </div>
          ))}
        </div>

        {/* Win probability chart */}
        <div className="pg2-chart-section">
          <div className="pg2-chart-header">
            <div className="pg2-chart-title">Win probability</div>
            <div className="pg2-chart-legend">
              <div className="pg2-legend-item">
                <div className="pg2-legend-dot" style={{ background: 'var(--green)' }} />{userName}
              </div>
              <div className="pg2-legend-item">
                <div className="pg2-legend-dot" style={{ background: 'var(--accent)' }} />{game.opponent}
              </div>
            </div>
          </div>
          <canvas
            ref={winChartRef}
            style={{ width: '100%', height: 140, display: 'block', cursor: 'pointer' }}
            onClick={(e) => {
              const canvas = winChartRef.current
              if (!canvas) return
              const rect = canvas.getBoundingClientRect()
              const clickX = e.clientX - rect.left
              const pad = { left: 36, right: 8 }
              const cw = rect.width - pad.left - pad.right
              const n = game.winProb.length
              if (n < 2) return
              const relX = (clickX - pad.left) / cw
              const moveIdx = Math.round(relX * (n - 1))
              const clampedIdx = Math.max(0, Math.min(n - 1, moveIdx))
              // winProb is per full move, so map to half-move index
              const halfMoveIdx = Math.min(clampedIdx * 2, game.moves.length - 1)
              setActiveMove(halfMoveIdx)
              setRightMode('explorer')
            }}
          />
        </div>

        {/* Match summary */}
        <div className="pg2-section">
          <div className="pg2-section-header">
            <div className="pg2-section-title">Match summary</div>
            <div className="pg2-section-line" />
          </div>
          <p className="pg2-summary-text" dangerouslySetInnerHTML={{ __html: game.summary }} />
        </div>

        {/* Key moments */}
        <div className="pg2-section">
          <div className="pg2-section-header">
            <div className="pg2-section-title">Key moments</div>
            <div className="pg2-section-line" />
            <div className="pg2-section-hint">click to jump in recording</div>
          </div>
          {game.keyMoments.map((km, i) => (
            <div key={i} className="pg2-moment-card" onClick={() => jumpToMoment(km.moveNumber, km.san, km.videoTimestamp)}>
              <div className="pg2-moment-move">
                <span className="pg2-moment-move-n">Move {km.moveNumber}</span>
                <span className="pg2-moment-notation">{km.san}</span>
              </div>
              <div>
                <div className="pg2-moment-desc">{km.description}</div>
                <div className="pg2-moment-video-hint">
                  <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                  Jump to {formatVideoTime(km.videoTimestamp)}
                </div>
              </div>
              <span className={`pg2-moment-badge cls-badge ${km.classification}`}>
                {km.classification.toUpperCase()}
              </span>
            </div>
          ))}
        </div>

        {/* Insights */}
        <div className="pg2-section">
          <div className="pg2-section-header">
            <div className="pg2-section-title">Coach notes</div>
            <div className="pg2-section-line" />
          </div>
          <div className="pg2-insight-grid">
            {game.coachNotes.map((note, i) => (
              <div key={i} className="pg2-insight-row">
                <div className="pg2-tip-dot" style={{ background: note.isWarning ? 'var(--accent)' : 'var(--green)' }} />
                <div className="pg2-insight-text" dangerouslySetInnerHTML={{ __html: note.text }} />
              </div>
            ))}
          </div>
        </div>

        {/* All moves table */}
        <div className="pg2-section">
          <div className="pg2-section-header">
            <div className="pg2-section-title">All moves</div>
            <div className="pg2-section-line" />
          </div>
          <div className="pg2-moves-col-header">
            <div />
            <div className="pg2-player-col you">{userName} (White)</div>
            <div className="pg2-player-col opp">{game.opponent} (Black)</div>
          </div>
          <div ref={movesScrollRef} className="pg2-moves-table-wrap">
            <table className="pg2-moves-table">
              <tbody>
                {movePairs.map(pair => {
                  const isActiveRow = pair.whiteIdx === activeMove || pair.blackIdx === activeMove
                  return (
                    <tr key={pair.n} className={isActiveRow ? 'pg2-move-active' : ''}>
                      <td className="pg2-move-num-cell">{pair.n}</td>
                      <td
                        className="pg2-move-cell"
                        onClick={() => { if (pair.whiteIdx >= 0) { setActiveMove(pair.whiteIdx); setRightMode('explorer') } }}
                        style={{ cursor: pair.white ? 'pointer' : 'default' }}
                      >
                        {pair.white && (
                          <>
                            <span className="pg2-move-notation">{pair.white.san}</span>
                            {showTag(pair.white.classification) && (
                              <span className={`pg2-move-tag ${tagClass(pair.white.classification)}`}>
                                {pair.white.classification === 'brilliant' ? 'Brilliant' :
                                 pair.white.classification === 'great' ? 'Great' :
                                 pair.white.classification.charAt(0).toUpperCase() + pair.white.classification.slice(1)}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td
                        className="pg2-move-cell"
                        onClick={() => { if (pair.blackIdx >= 0) { setActiveMove(pair.blackIdx); setRightMode('explorer') } }}
                        style={{ cursor: pair.black ? 'pointer' : 'default' }}
                      >
                        {pair.black && (
                          <>
                            <span className="pg2-move-notation">{pair.black.san}</span>
                            {showTag(pair.black.classification) && (
                              <span className={`pg2-move-tag ${tagClass(pair.black.classification)}`}>
                                {pair.black.classification === 'brilliant' ? 'Brilliant' :
                                 pair.black.classification === 'great' ? 'Great' :
                                 pair.black.classification.charAt(0).toUpperCase() + pair.black.classification.slice(1)}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right panel */}
      <div className="pg2-right">
        {/* Mode tabs */}
        <div className="pg2-mode-tabs">
          <div
            className={`pg2-mode-tab ${rightMode === 'replay' ? 'active' : ''}`}
            onClick={() => setRightMode('replay')}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none" />
            </svg>
            Game Replay
          </div>
          <div
            className={`pg2-mode-tab ${rightMode === 'explorer' ? 'active' : ''}`}
            onClick={() => setRightMode('explorer')}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 3h6l3 4-6 5-6-5 3-4zm3 9l-7 9h14l-7-9z" />
            </svg>
            Move Explorer
          </div>
        </div>

        {rightMode === 'replay' ? (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            {/* Video player */}
            <div className="pg2-video-section">
              <div className="pg2-video-player">
                <div className="pg2-video-label">GAME RECORDING</div>
                <div className="pg2-video-play-btn" onClick={() => setIsPlaying(!isPlaying)}>
                  <svg viewBox="0 0 24 24">
                    {isPlaying
                      ? <><rect x="6" y="4" width="4" height="16" fill="#fff"/><rect x="14" y="4" width="4" height="16" fill="#fff"/></>
                      : <polygon points="5 3 19 12 5 21 5 3" fill="#fff"/>
                    }
                  </svg>
                </div>
                <div className="pg2-video-time">{formatVideoTime(videoTime)} / {game.duration}</div>
              </div>
            </div>

            {/* Bar chart */}
            <div className="pg2-bar-chart-section">
              <div className="pg2-bar-chart-label">Move-by-move win probability</div>
              <div className="pg2-bar-chart-wrap">
                <canvas ref={barChartRef} style={{ width: '100%', height: '100%', display: 'block' }} />
              </div>
            </div>

            {/* Coach tips */}
            <div className="pg2-tips-section">
              <div className="pg2-section-header" style={{ marginBottom: 9 }}>
                <div className="pg2-section-title">Coach notes</div>
                <div className="pg2-section-line" />
              </div>
              {game.coachNotes.map((note, i) => (
                <div key={i} className="pg2-tip-item">
                  <div className="pg2-tip-dot" style={{ background: note.isWarning ? 'var(--accent)' : 'var(--green)' }} />
                  <div className="pg2-tip-text" dangerouslySetInnerHTML={{ __html: note.text }} />
                </div>
              ))}
            </div>

            {/* Bottom buttons */}
            <div className="pg2-bottom-buttons">
              <button className="pg2-bottom-btn">
                <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                Chat with game
              </button>
              <button className="pg2-bottom-btn">
                <svg viewBox="0 0 24 24">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                Share link
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            {/* Explorer hint */}
            <div className="pg2-explore-hint">
              <p><strong>Explore mode</strong> — step through the game, then play out alternative lines from any position.</p>
            </div>

            {/* Board */}
            <div className="pg2-board-section">
              <Chessboard
                fen={currentMove?.fen}
                size={320}
                highlightFrom={currentMove?.from ? squareToCoords(currentMove.from) : undefined}
                highlightTo={currentMove?.to ? squareToCoords(currentMove.to) : undefined}
              />
            </div>

            {/* Move navigation */}
            <div className="pg2-nav-row">
              <button className="pg2-nav-btn" onClick={() => setActiveMove(0)}>&laquo;</button>
              <button className="pg2-nav-btn" onClick={() => setActiveMove(p => Math.max(0, p - 1))}>&lsaquo;</button>
              <div className="pg2-nav-counter">
                Move {currentMove?.moveNumber} &middot; {currentMove?.isWhite ? 'White' : 'Black'} &middot; {currentMove?.san}
              </div>
              <button className="pg2-nav-btn" onClick={() => setActiveMove(p => Math.min(game.moves.length - 1, p + 1))}>&rsaquo;</button>
              <button className="pg2-nav-btn" onClick={() => setActiveMove(game.moves.length - 1)}>&raquo;</button>
            </div>

            {/* Annotation */}
            <div className="pg2-annotation">
              {currentMove && (
                <>
                  <div className="pg2-ann-move-row">
                    <div className="pg2-ann-notation">{currentMove.san}</div>
                    <span className={`cls-badge ${currentMove.classification}`}>{currentMove.classification}</span>
                    <div className="pg2-ann-eval">
                      {currentMove.eval >= 0 ? '+' : ''}{currentMove.eval.toFixed(2)}
                    </div>
                  </div>
                  {currentMove.san !== currentMove.bestMove && (
                    <div className="pg2-ann-engine">
                      <div className="pg2-ann-engine-label">Engine best</div>
                      <div className="pg2-ann-engine-move">{currentMove.bestMove}</div>
                      <div className="pg2-ann-engine-delta">
                        {currentMove.bestEval >= 0 ? '+' : ''}{currentMove.bestEval.toFixed(2)}
                      </div>
                    </div>
                  )}
                  {currentMove.tip && (
                    <div className="pg2-ann-text">{currentMove.tip}</div>
                  )}
                </>
              )}
            </div>

            {/* Bottom buttons */}
            <div className="pg2-bottom-buttons">
              <button className="pg2-bottom-btn">
                <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                Chat with game
              </button>
              <button className="pg2-bottom-btn">
                <svg viewBox="0 0 24 24">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                Share link
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
