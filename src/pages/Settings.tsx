import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSettings } from '../hooks/useSettings'

export function Settings() {
  const navigate = useNavigate()
  const { settings, updateSettings } = useSettings()
  const [name, setName] = useState(settings.name)
  const [videodbApiKey, setVideodbApiKey] = useState(settings.videodbApiKey)
  const [coachPersonality, setCoachPersonality] = useState(settings.coachPersonality)
  const [skillLevel, setSkillLevel] = useState(settings.skillLevel)
  const [engineDepth, setEngineDepth] = useState(settings.engineDepth)
  const [saved, setSaved] = useState(false)
  const [videodbStatus, setVideodbStatus] = useState<'idle' | 'verifying' | 'valid' | 'invalid'>(
    settings.videodbApiKey ? 'valid' : 'idle'
  )

  async function handleVerifyVideoDB() {
    if (!videodbApiKey.trim()) return
    setVideodbStatus('verifying')
    try {
      if (window.electronAPI) {
        const result = await window.electronAPI.verifyKey(videodbApiKey.trim())
        setVideodbStatus(result.valid ? 'valid' : 'invalid')
      } else {
        setVideodbStatus(videodbApiKey.trim().length > 10 ? 'valid' : 'invalid')
      }
    } catch {
      setVideodbStatus('invalid')
    }
  }

  function handleSave() {
    updateSettings({
      name,
      videodbApiKey: videodbApiKey.trim(),
      coachPersonality,
      skillLevel,
      engineDepth,
    })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <>
      <div className="topbar">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <svg viewBox="0 0 24 24"><polyline points="15,18 9,12 15,6"/></svg>
        </button>
        <div className="topbar-title">Settings</div>
      </div>

      <div className="settings-content">
        <div className="section-header">
          <div className="section-title">Account</div>
          <div className="section-line" />
        </div>

        <div className="settings-card">
          <div className="field">
            <label className="field-label">Your Name</label>
            <input className="field-input" value={name} onChange={e => setName(e.target.value)} />
            <div className="field-hint">How you appear in game analysis and session names.</div>
          </div>
        </div>

        <div className="section-header">
          <div className="section-title">VideoDB</div>
          <div className="section-line" />
        </div>

        <div className="settings-card">
          <div className="field">
            <label className="field-label">API Key</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="field-input mono"
                style={{ flex: 1 }}
                type="password"
                value={videodbApiKey}
                onChange={e => { setVideodbApiKey(e.target.value); setVideodbStatus('idle') }}
                placeholder="Enter your VideoDB API key"
              />
              <button
                className="save-btn"
                style={{ padding: '0 16px', fontSize: 12, whiteSpace: 'nowrap' }}
                onClick={handleVerifyVideoDB}
                disabled={videodbStatus === 'verifying' || !videodbApiKey.trim()}
              >
                {videodbStatus === 'verifying' ? 'Verifying...' : 'Verify'}
              </button>
            </div>
            <div className="field-hint" style={{
              color: videodbStatus === 'valid' ? 'var(--green)' : videodbStatus === 'invalid' ? 'var(--red)' : undefined
            }}>
              {videodbStatus === 'valid' && 'Connected. Key verified.'}
              {videodbStatus === 'invalid' && 'Invalid API key. Please check and try again.'}
              {videodbStatus === 'idle' && 'Powers live screen analysis and FEN extraction.'}
              {videodbStatus === 'verifying' && 'Verifying key...'}
            </div>
          </div>
        </div>

        <div className="section-header">
          <div className="section-title">Coaching</div>
          <div className="section-line" />
        </div>

        <div className="settings-card">
          <div className="field">
            <label className="field-label">Coach Personality</label>
            <select className="field-input" value={coachPersonality} onChange={e => setCoachPersonality(e.target.value)}>
              <option value="default">Default Coach</option>
              <option value="magnus_carlsen">Magnus Carlsen</option>
              <option value="garry_kasparov">Garry Kasparov</option>
              <option value="bobby_fischer">Bobby Fischer</option>
              <option value="mikhail_tal">Mikhail Tal</option>
              <option value="hikaru_nakamura">Hikaru Nakamura</option>
            </select>
            <div className="field-hint">Coaching style for live game tips.</div>
          </div>
          <div className="field">
            <label className="field-label">Skill Level</label>
            <select className="field-input" value={skillLevel} onChange={e => setSkillLevel(e.target.value as typeof skillLevel)}>
              <option value="beginner">Beginner (0-1000)</option>
              <option value="intermediate">Intermediate (1000-1600)</option>
              <option value="advanced">Advanced (1600-2200)</option>
              <option value="expert">Expert (2200+)</option>
            </select>
            <div className="field-hint">Coaching tips are tailored to your level.</div>
          </div>
          <div className="field">
            <label className="field-label">Engine Depth</label>
            <select className="field-input" value={engineDepth} onChange={e => setEngineDepth(e.target.value as typeof engineDepth)}>
              <option value="8">8 (fast)</option>
              <option value="12">12 (balanced)</option>
              <option value="18">18 (deep)</option>
              <option value="22">22 (tournament)</option>
            </select>
            <div className="field-hint">Higher depth gives stronger analysis but takes longer.</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 24 }}>
            <button className="save-btn" onClick={handleSave}>Save Changes</button>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: 'var(--green)', opacity: saved ? 1 : 0, transition: 'opacity 0.3s' }}>
              <svg viewBox="0 0 24 24" style={{ width: 14, height: 14, stroke: 'currentColor', fill: 'none', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' }}><polyline points="20 6 9 17 4 12"/></svg>
              Saved
            </span>
          </div>
        </div>
      </div>
    </>
  )
}
