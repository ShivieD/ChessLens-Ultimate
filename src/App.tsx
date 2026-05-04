import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { Library } from './pages/Library'
import { Session } from './pages/Session'
import { PostGame } from './pages/PostGame'
import { Settings } from './pages/Settings'
import { Onboarding } from './pages/Onboarding'
import { useSettings } from './hooks/useSettings'

export default function App() {
  const { isOnboarded, updateSettings } = useSettings()

  return (
    <BrowserRouter>
      {!isOnboarded && (
        <Onboarding onComplete={(name, videodbApiKey) =>
          updateSettings({ name, videodbApiKey })
        } />
      )}
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Library />} />
          <Route path="/session" element={<Session />} />
          <Route path="/game/:id" element={<PostGame />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
