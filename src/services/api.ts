import type { GameData } from '../types'

const API_BASE = 'http://localhost:3111/api'

export async function fetchGames(): Promise<GameData[]> {
  const res = await fetch(`${API_BASE}/games`)
  if (!res.ok) throw new Error('Failed to fetch games')
  const rows = await res.json()
  // These come without moves/keyMoments/etc — just list metadata
  return rows.map((r: any) => ({
    ...r,
    moves: [],
    keyMoments: [],
    coachNotes: [],
    winProb: [],
  }))
}

export async function fetchGame(id: string): Promise<GameData> {
  const res = await fetch(`${API_BASE}/games/${id}`)
  if (!res.ok) throw new Error('Game not found')
  return res.json()
}

export async function fetchStats(): Promise<{
  total: number
  wins: number
  winRate: number
  avgAccuracy: number
  avgMoves: number
}> {
  const res = await fetch(`${API_BASE}/games/stats`)
  if (!res.ok) throw new Error('Failed to fetch stats')
  return res.json()
}

export async function importGame(data: {
  pgn: string
  opponent: string
  result: 'win' | 'loss' | 'draw'
  platform?: string
  duration?: string
  apiKey?: string
  playerName?: string
  skillLevel?: string
}): Promise<{ id: string }> {
  const res = await fetch(`${API_BASE}/games/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Import failed' }))
    throw new Error(err.error || 'Import failed')
  }
  return res.json()
}

export async function deleteGame(id: string): Promise<void> {
  await fetch(`${API_BASE}/games/${id}`, { method: 'DELETE' })
}

export async function analyzePosition(fen: string, depth?: number): Promise<{
  bestMove: string
  bestMoveSan: string
  eval: number
  mate: number | null
  topLines: { move: string; eval: number }[]
  depth: number
}> {
  const res = await fetch(`${API_BASE}/engine/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fen, depth }),
  })
  if (!res.ok) throw new Error('Engine analysis failed')
  return res.json()
}

// ─── VideoDB ──────────────────────────────────────────────────────────────────

export async function verifyVideoDBKey(apiKey: string): Promise<boolean> {
  const res = await fetch(`${API_BASE}/videodb/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  })
  const data = await res.json()
  return data.valid === true
}

export async function setupVideoDB(apiKey: string): Promise<{ valid: boolean; collectionId: string | null }> {
  const res = await fetch(`${API_BASE}/videodb/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  })
  return res.json()
}

export async function getVideoDBToken(apiKey: string): Promise<{ sessionToken: string; expiresAt: number }> {
  const res = await fetch(`${API_BASE}/videodb/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  })
  if (!res.ok) throw new Error('Token generation failed')
  return res.json()
}

export async function createCaptureSession(apiKey: string, collectionId: string): Promise<{
  sessionId: string
  collectionId: string
  endUserId: string
  status: string
}> {
  const res = await fetch(`${API_BASE}/videodb/capture-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey, collectionId }),
  })
  if (!res.ok) throw new Error('Capture session creation failed')
  return res.json()
}

// ─── Live Coaching ────────────────────────────────────────────────────────────

export interface CoachingResult {
  fen: string
  bestMove: string | null
  bestMoveSan: string | null
  eval: number | null
  mate: number | null
  sayThis: string
  askThis: string
  personality: string
  perspective?: 'white' | 'black'
  topLines?: { move: string; eval: number }[]
}

export async function coachFromScreenshot(
  apiKey: string,
  imageBase64: string,
  personalityId?: string,
  playerColor?: 'white' | 'black',
): Promise<CoachingResult> {
  const res = await fetch(`${API_BASE}/coaching/from-screenshot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey, imageBase64, personalityId, playerColor }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Coaching failed' }))
    throw new Error(err.error || 'Coaching failed')
  }
  return res.json()
}

export async function coachFromFen(
  apiKey: string,
  fen: string,
  personalityId?: string,
  playerColor?: 'white' | 'black',
): Promise<CoachingResult> {
  const res = await fetch(`${API_BASE}/coaching/from-fen`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey, fen, personalityId, playerColor }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Coaching failed' }))
    throw new Error(err.error || 'Coaching failed')
  }
  return res.json()
}

export async function getCoachingPersonalities(): Promise<{ id: string; name: string }[]> {
  const res = await fetch(`${API_BASE}/coaching/personalities`)
  return res.json()
}
