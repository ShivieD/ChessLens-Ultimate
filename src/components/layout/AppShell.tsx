import { useState, useMemo } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { SearchOverlay } from './SearchOverlay'
import { useKeyboard } from '../../hooks/useKeyboard'

export function AppShell() {
  const [searchOpen, setSearchOpen] = useState(false)

  const handlers = useMemo(() => ({
    'cmd+k': () => setSearchOpen(prev => !prev),
    'escape': () => setSearchOpen(false),
  }), [])

  useKeyboard(handlers)

  return (
    <>
      <Sidebar />
      <div className="main">
        <Outlet />
      </div>
      <SearchOverlay isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  )
}
