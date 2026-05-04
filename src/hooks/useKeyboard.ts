import { useEffect } from 'react'

export function useKeyboard(handlers: Record<string, () => void>) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        handlers['cmd+k']?.()
      }
      if (e.key === 'Escape') {
        handlers['escape']?.()
      }
      if (e.key === 'ArrowLeft') {
        handlers['left']?.()
      }
      if (e.key === 'ArrowRight') {
        handlers['right']?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handlers])
}
