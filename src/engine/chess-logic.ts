import { Chess } from 'chess.js'
import type { GameMove, MoveClassification } from '../types'

/**
 * Parse a PGN string and return real FEN positions + move data for each half-move.
 */
export function parsePgn(pgn: string): {
  moves: GameMove[]
  fenHistory: string[]
} {
  const chess = new Chess()
  chess.loadPgn(pgn)

  // Get the move history with full detail
  const history = chess.history({ verbose: true })

  // Reset to replay and build FEN history
  chess.reset()
  const fenHistory: string[] = [chess.fen()]
  const moves: GameMove[] = []

  for (let i = 0; i < history.length; i++) {
    const h = history[i]
    chess.move(h.san)
    fenHistory.push(chess.fen())

    moves.push({
      moveNumber: Math.floor(i / 2) + 1,
      san: h.san,
      fen: chess.fen(),
      eval: 0,
      bestMove: h.san,
      bestEval: 0,
      classification: 'good',
      isWhite: h.color === 'w',
      from: h.from,
      to: h.to,
    })
  }

  return { moves, fenHistory }
}

/**
 * Convert algebraic square notation (e.g., "e4") to board coordinates [row, col].
 * Row 0 = rank 8 (top), Row 7 = rank 1 (bottom).
 */
export function squareToCoords(square: string): [number, number] {
  const file = square.charCodeAt(0) - 97 // 'a' = 0, 'h' = 7
  const rank = parseInt(square[1])        // 1-8
  const row = 8 - rank                    // rank 8 = row 0, rank 1 = row 7
  return [row, file]
}

/**
 * Generate mock evaluation data overlaid onto real parsed moves.
 * This simulates engine analysis — in Phase 2 this will come from chess-api.com.
 */
export function generateAnalysis(
  moves: GameMove[],
  seed: number,
  classificationOverrides?: Record<number, { cls: MoveClassification; tip?: string; bestMove?: string; bestEval?: number }>
): GameMove[] {
  const classifications: MoveClassification[] = [
    'best', 'great', 'good', 'good', 'inaccuracy', 'best', 'good',
    'mistake', 'best', 'good', 'blunder', 'best', 'great', 'good',
    'inaccuracy', 'best', 'brilliant'
  ]

  const tips: Record<MoveClassification, string> = {
    brilliant: 'An exceptional move that creates a winning position through a deep tactical idea.',
    great: 'A strong move that improves your position significantly.',
    best: "The engine's top choice. You found the strongest continuation.",
    good: 'A solid move that maintains your position well.',
    inaccuracy: 'A small imprecision. The position is still manageable but slightly worse.',
    mistake: "This move loses some advantage. Consider the engine's suggestion next time.",
    blunder: 'A serious error that changes the evaluation dramatically. Check for tactics before moving.',
  }

  return moves.map((m, i) => {
    const override = classificationOverrides?.[i]

    const evalBase = Math.sin((i + seed) * 0.7) * 1.5
    const evalNoise = Math.sin((i + seed) * 2.3) * 0.5
    const evalVal = Math.round((evalBase + evalNoise) * 100) / 100
    const bestEvalVal = override?.bestEval ?? Math.round((evalVal + Math.abs(Math.sin(i * 1.1)) * 0.3) * 100) / 100

    const cls = override?.cls ?? classifications[(i + seed) % classifications.length]
    const bestMove = override?.bestMove ?? (cls === 'best' || cls === 'good' || cls === 'great' || cls === 'brilliant' ? m.san : moves[(i + 1) % moves.length]?.san ?? m.san)

    return {
      ...m,
      eval: evalVal,
      bestMove,
      bestEval: bestEvalVal,
      classification: cls,
      tip: override?.tip ?? (['brilliant', 'mistake', 'blunder', 'inaccuracy'].includes(cls) ? tips[cls] : undefined),
    }
  })
}

/**
 * Validate a FEN string.
 */
export function isValidFen(fen: string): boolean {
  try {
    new Chess(fen)
    return true
  } catch {
    return false
  }
}

/**
 * Get legal moves for a FEN position.
 */
export function getLegalMoves(fen: string): string[] {
  try {
    const chess = new Chess(fen)
    return chess.moves()
  } catch {
    return []
  }
}

/**
 * Try to make a move from a FEN position. Returns new FEN or null.
 */
export function tryMove(fen: string, san: string): { newFen: string; from: string; to: string } | null {
  try {
    const chess = new Chess(fen)
    const result = chess.move(san)
    if (!result) return null
    return { newFen: chess.fen(), from: result.from, to: result.to }
  } catch {
    return null
  }
}
