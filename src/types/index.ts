export type GameResult = 'win' | 'loss' | 'draw'

export type MoveClassification = 'brilliant' | 'great' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

export interface GameMove {
  moveNumber: number
  san: string
  fen: string
  eval: number
  bestMove: string
  bestEval: number
  classification: MoveClassification
  isWhite: boolean
  tip?: string
  from?: string
  to?: string
}

export interface GameData {
  id: string
  opponent: string
  date: string
  time: string
  result: GameResult
  opening: string
  variant: string
  moves: GameMove[]
  totalMoves: number
  duration: string
  accuracy: number
  opponentAccuracy: number
  platform: string
  pgn: string
  winProb: [number, number][]
  keyMoments: KeyMoment[]
  coachNotes: CoachNote[]
  summary: string
}

export interface KeyMoment {
  moveNumber: number
  san: string
  description: string
  videoTimestamp: number
  classification: MoveClassification
  side: 'user' | 'opponent'
}

export interface CoachNote {
  text: string
  isWarning: boolean
}

export interface EngineAnalysis {
  bestMove: string
  bestMoveSan: string
  eval: number
  mate: number | null
  topLines: { move: string; eval: number }[]
  depth: number
}

export interface SessionState {
  isActive: boolean
  currentFen: string
  moveHistory: GameMove[]
  elapsedSeconds: number
  playerColor: 'white' | 'black'
  opponent: string
}

export interface AppSettings {
  name: string
  videodbApiKey: string
  videodbCollectionId: string
  coachPersonality: string
  skillLevel: 'beginner' | 'intermediate' | 'advanced' | 'expert'
  engineDepth: '8' | '12' | '18' | '22'
}
