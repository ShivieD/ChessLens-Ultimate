import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { MOCK_GAMES, getStats as getMockStats } from '../mocks/games'
import { fetchGames, fetchStats } from '../services/api'
import type { GameResult, GameData } from '../types'

type Filter = 'all' | GameResult

export function Library() {
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [apiGames, setApiGames] = useState<GameData[]>([])
  const [apiStats, setApiStats] = useState<{ total: number; wins: number; winRate: number; avgAccuracy: number; avgMoves: number } | null>(null)
  const [backendAvailable, setBackendAvailable] = useState(false)

  // Try to load from backend
  useEffect(() => {
    let cancelled = false
    Promise.all([fetchGames(), fetchStats()])
      .then(([games, stats]) => {
        if (cancelled) return
        setApiGames(games)
        setApiStats(stats)
        setBackendAvailable(true)
      })
      .catch(() => {
        if (!cancelled) setBackendAvailable(false)
      })
    return () => { cancelled = true }
  }, [])

  // Combine API games + mock games (mock games shown when no API games exist, or always as demos)
  const allGames = useMemo(() => {
    if (backendAvailable && apiGames.length > 0) {
      // Show API games first, then mock games labeled as demos
      return [...apiGames, ...MOCK_GAMES]
    }
    return MOCK_GAMES
  }, [apiGames, backendAvailable])

  const stats = useMemo(() => {
    if (apiStats && apiStats.total > 0) return apiStats
    return getMockStats()
  }, [apiStats])

  const filtered = useMemo(() => {
    let games = allGames
    if (filter !== 'all') games = games.filter(g => g.result === filter)
    if (search) {
      const q = search.toLowerCase()
      games = games.filter(g => g.opponent.toLowerCase().includes(q) || g.opening.toLowerCase().includes(q) || g.variant.toLowerCase().includes(q))
    }
    return games
  }, [allGames, filter, search])

  const filters: { label: string; value: Filter }[] = [
    { label: 'All', value: 'all' }, { label: 'Win', value: 'win' }, { label: 'Loss', value: 'loss' }, { label: 'Draw', value: 'draw' },
  ]

  return (
    <>
      <div className="lib-header">
        <div className="lib-header-top">
          <div className="lib-title">Game Library</div>
          <button className="new-game-btn" onClick={() => navigate('/session')}>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>
            Live Session
          </button>
        </div>
        <div className="stats-strip">
          <div className="stat-card"><div className="stat-val" style={{ color: 'var(--text0)' }}>{stats.total}</div><div className="stat-lbl">Total Games</div></div>
          <div className="stat-card"><div className="stat-val" style={{ color: 'var(--green)' }}>{stats.winRate}%</div><div className="stat-lbl">Win Rate</div></div>
          <div className="stat-card"><div className="stat-val" style={{ color: 'var(--accent)' }}>{stats.avgAccuracy}%</div><div className="stat-lbl">Avg Accuracy</div></div>
          <div className="stat-card"><div className="stat-val" style={{ color: 'var(--text1)' }}>{stats.avgMoves}</div><div className="stat-lbl">Avg Moves</div></div>
        </div>
        <div className="filter-bar">
          <input className="lib-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search opponents, openings..." />
          <div className="filter-pills">
            {filters.map(f => (
              <button key={f.value} className={`filter-pill ${filter === f.value ? 'active' : ''}`} onClick={() => setFilter(f.value)}>{f.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="lib-body">
        {!backendAvailable && (
          <div style={{ padding: '8px 12px', marginBottom: 12, background: 'var(--yellow-dim)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: '#92400e', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 600 }}>Demo mode</span> — Backend not running. Start with: <code style={{ fontFamily: 'var(--mono)', background: 'rgba(0,0,0,0.06)', padding: '2px 6px', borderRadius: 3 }}>npx tsx server/index.ts</code>
          </div>
        )}
        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text3)' }}>
            <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text1)', marginBottom: 4 }}>No games found</p>
            <span style={{ fontSize: 12 }}>Try a different search or filter</span>
          </div>
        ) : (
          <div className="game-grid">
            {filtered.map(game => (
              <div key={game.id} className="game-card" onClick={() => navigate(`/game/${game.id}`)}>
                <div className="game-card-top">
                  <div className="game-opponent">{game.opponent}</div>
                  <div className={`game-badge ${game.result}`}>{game.result.charAt(0).toUpperCase() + game.result.slice(1)}</div>
                </div>
                <div className="game-card-mid">
                  <div className="game-opening">{game.opening}</div>
                  <div className="game-meta">
                    <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                      <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                      {game.date}
                    </span>
                    <span>&middot;</span>
                    <span>{game.platform}</span>
                  </div>
                </div>
                <div className="game-card-bottom">
                  <span>{game.accuracy}%</span>
                  <span>&middot;</span>
                  <span>{game.totalMoves} moves</span>
                  <span>&middot;</span>
                  <span>{game.duration}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
