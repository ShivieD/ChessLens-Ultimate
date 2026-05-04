import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { MOCK_GAMES } from '../../mocks/games'

interface Props { isOpen: boolean; onClose: () => void }

export function SearchOverlay({ isOpen, onClose }: Props) {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  useEffect(() => { if (isOpen) { setTimeout(() => inputRef.current?.focus(), 50); setQuery('') } }, [isOpen])

  const filtered = query.length > 0
    ? MOCK_GAMES.filter(g => g.opponent.toLowerCase().includes(query.toLowerCase()) || g.opening.toLowerCase().includes(query.toLowerCase()) || g.variant.toLowerCase().includes(query.toLowerCase()))
    : []

  return (
    <div className={`search-overlay ${isOpen ? 'open' : ''}`} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="search-modal">
        <div className="search-header">
          <div className="search-header-title">Search</div>
          <button className="search-close-btn" onClick={onClose}>
            <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <input ref={inputRef} className="search-input" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search opponents, openings, moves..." />
        <div className="search-results">
          {query.length === 0 ? (
            <div className="search-placeholder">Type to search across all your games</div>
          ) : filtered.length === 0 ? (
            <div className="search-placeholder">No results for "{query}"</div>
          ) : (
            filtered.map(g => (
              <div key={g.id} className="search-result-item" onClick={() => { onClose(); navigate(`/game/${g.id}`) }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text0)' }}>{g.opponent}</div>
                  <div style={{ fontSize: 11, color: 'var(--text2)' }}>{g.opening} &middot; {g.date}</div>
                </div>
                <span className={`result-badge ${g.result}`}>{g.result.charAt(0).toUpperCase() + g.result.slice(1)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
