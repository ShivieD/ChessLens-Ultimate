import { useState, useEffect, useRef } from 'react'
import { Chessboard } from '../components/ui/Chessboard'

// Type for the widget API exposed by preload
declare global {
  interface Window {
    widgetAPI: {
      stop: () => void
      hide: () => void
      showMain: () => void
      reportHeight: (h: number) => void
      onSessionState: (cb: (data: { isRecording: boolean; playerColor?: string }) => void) => void
      onFen: (cb: (data: { fen: string; perspective: string; turn: string | null }) => void) => void
      onEngine: (cb: (data: { fen: string; bestMove: string; bestMoveSan: string; eval: number; mate: number | null }) => void) => void
      onStatus: (cb: (msg: string) => void) => void
    }
  }
}

interface EngineData {
  bestMove: string
  bestMoveSan: string
  eval: number
  mate: number | null
}

interface FeedItem {
  id: number
  san: string
  eval: number
}

function squareToCoords(sq: string): { col: number; row: number } | undefined {
  if (!sq || sq.length < 2) return undefined
  const col = sq.charCodeAt(0) - 97
  const row = 8 - parseInt(sq[1])
  if (col < 0 || col > 7 || row < 0 || row > 7) return undefined
  return { col, row }
}

export function WidgetApp() {
  const [isRecording, setIsRecording] = useState(false)
  const [fen, setFen] = useState('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
  const [engine, setEngine] = useState<EngineData | null>(null)
  const [status, setStatus] = useState('Waiting...')
  const [seconds, setSeconds] = useState(0)
  const [feed, setFeed] = useState<FeedItem[]>([])
  const feedIdRef = useRef(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Subscribe to IPC events
  useEffect(() => {
    const api = window.widgetAPI
    if (!api) return

    api.onSessionState((data) => {
      setIsRecording(data.isRecording)
      if (data.isRecording) {
        setSeconds(0)
        setEngine(null)
        setFeed([])
        setStatus('Scanning for chess board...')
      }
    })

    api.onFen((data) => {
      setFen(data.fen)
    })

    api.onEngine((data) => {
      setEngine({ bestMove: data.bestMove, bestMoveSan: data.bestMoveSan, eval: data.eval, mate: data.mate })
      feedIdRef.current++
      setFeed(prev => [{ id: feedIdRef.current, san: data.bestMoveSan, eval: data.eval }, ...prev.slice(0, 9)])
    })

    api.onStatus((msg) => setStatus(msg))
  }, [])

  // Timer
  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000)
    } else {
      if (timerRef.current) clearInterval(timerRef.current)
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [isRecording])

  // Report height for auto-resize
  useEffect(() => {
    if (!containerRef.current || !window.widgetAPI) return
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        window.widgetAPI.reportHeight(Math.ceil(entry.contentRect.height))
      }
    })
    obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [])

  const formatTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  const evalDisplay = engine ? `${engine.eval > 0 ? '+' : ''}${engine.eval}` : null
  const hlFrom = engine?.bestMove ? squareToCoords(engine.bestMove.slice(0, 2)) : undefined
  const hlTo = engine?.bestMove ? squareToCoords(engine.bestMove.slice(2, 4)) : undefined

  return (
    <div ref={containerRef} style={{ background: 'var(--bg1)', borderRadius: 16, overflow: 'hidden', border: '1.5px solid var(--border)', boxShadow: 'var(--shadow-md)' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid var(--border)', gap: 8, WebkitAppRegion: 'drag' } as any}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text0)', flex: 1, letterSpacing: '-0.01em' }}>
          Chess<span style={{ color: 'var(--accent)' }}>Lens</span>
        </div>
        {isRecording && (
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#00b450' }} />
        )}
      </div>

      {/* Board */}
      <div style={{ padding: '8px 12px 4px', display: 'flex', justifyContent: 'center' }}>
        <Chessboard fen={fen} size={330} highlightFrom={hlFrom} highlightTo={hlTo} />
      </div>

      {/* Content */}
      <div style={{ padding: '0 14px 10px', maxHeight: 280, overflowY: 'auto' }}>
        {/* Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0 4px' }}>
          {isRecording && !engine && (
            <div style={{ width: 14, height: 14, border: '2px solid var(--bg3)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          )}
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', letterSpacing: '0.04em', textTransform: 'uppercase' as const }}>
            {status}
          </div>
        </div>

        {/* Best move */}
        {engine && (
          <div style={{ padding: '6px 0' }}>
            <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--text2)', letterSpacing: '0.1em', textTransform: 'uppercase' as const, fontWeight: 600, marginBottom: 6 }}>
              Best Move
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent)', fontFamily: 'var(--mono)', letterSpacing: '-0.02em' }}>
                {engine.bestMoveSan || '?'}
              </div>
              {evalDisplay && (
                <div style={{
                  padding: '3px 9px', borderRadius: 20, fontSize: 11, fontFamily: 'var(--mono)', fontWeight: 600,
                  background: parseFloat(evalDisplay) >= 0 ? 'var(--green-dim)' : 'var(--red-dim)',
                  color: parseFloat(evalDisplay) >= 0 ? 'var(--green)' : 'var(--red)',
                  border: `1px solid ${parseFloat(evalDisplay) >= 0 ? 'rgba(45,158,107,0.2)' : 'rgba(201,76,76,0.2)'}`,
                }}>
                  {evalDisplay}
                </div>
              )}
              {engine.mate !== null && (
                <div style={{ padding: '3px 9px', borderRadius: 20, fontSize: 11, fontFamily: 'var(--mono)', fontWeight: 600, background: 'var(--red-dim)', color: 'var(--red)', border: '1px solid rgba(201,76,76,0.2)' }}>
                  M{engine.mate}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Feed */}
        {feed.length > 1 && (
          <>
            <div style={{ height: 1, background: 'var(--border)', margin: '8px 0' }} />
            <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--text2)', letterSpacing: '0.1em', textTransform: 'uppercase' as const, fontWeight: 600, marginBottom: 6 }}>
              History ({feed.length})
            </div>
            {feed.slice(1, 5).map(item => (
              <div key={item.id} style={{ display: 'flex', gap: 8, padding: '5px 10px', background: 'var(--bg2)', borderRadius: 8, marginBottom: 4, alignItems: 'center' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text0)', fontFamily: 'var(--mono)', minWidth: 40 }}>{item.san}</div>
                <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--text2)' }}>{item.eval > 0 ? '+' : ''}{item.eval}</div>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Footer */}
      {isRecording && (
        <div style={{ display: 'flex', alignItems: 'center', padding: '8px 14px', gap: 8, background: '#1e1e1e' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--red)', animation: 'pulse-rec 1.5s ease infinite', boxShadow: '0 0 0 2px rgba(201,76,76,0.3)' }} />
            <div style={{ fontSize: 12, fontFamily: 'var(--mono)', fontWeight: 600, color: '#fff' }}>{formatTime(seconds)}</div>
          </div>
          <button
            onClick={() => window.widgetAPI?.stop()}
            style={{ padding: '7px 16px', borderRadius: 8, border: 'none', background: 'var(--red)', color: '#fff', fontFamily: 'var(--sans)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <span style={{ width: 8, height: 8, borderRadius: 2, background: '#fff', display: 'inline-block' }} />
            Stop
          </button>
        </div>
      )}
    </div>
  )
}
