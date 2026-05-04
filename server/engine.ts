import { Chess } from 'chess.js'

interface EngineResult {
  bestMove: string
  bestMoveSan: string
  eval: number
  mate: number | null
  topLines: { move: string; eval: number }[]
  depth: number
}

/**
 * Call chess-api.com for engine analysis. Free API, no key needed.
 * Docs: https://chess-api.com/
 */
export async function analyzePosition(fen: string, depth: number = 12): Promise<EngineResult> {
  try {
    const response = await fetch('https://chess-api.com/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen, depth }),
    })

    if (!response.ok) {
      throw new Error(`chess-api.com returned ${response.status}`)
    }

    const data = await response.json()

    // chess-api.com returns type:'error' for invalid FEN
    if (data.type === 'error') {
      console.warn('Chess engine rejected FEN:', data.error, data.text)
      return { bestMove: '', bestMoveSan: '', eval: 0, mate: null, topLines: [], depth: 0 }
    }

    // chess-api.com returns: { from, to, san, eval (already in pawns), depth, ... }
    return {
      bestMove: (data.from && data.to) ? `${data.from}${data.to}` : (data.lan || data.move || ''),
      bestMoveSan: data.san || data.move || data.lan || '',
      eval: typeof data.eval === 'number' ? data.eval : 0,
      mate: data.mate ?? null,
      topLines: data.topMoves
        ? data.topMoves.map((m: any) => ({ move: m.san || m.move, eval: m.eval || 0 }))
        : [{ move: data.san || '', eval: data.eval || 0 }],
      depth: data.depth || depth,
    }
  } catch (err) {
    console.error('Engine API error:', err)
    // Fallback: return a neutral result
    return {
      bestMove: '',
      bestMoveSan: '',
      eval: 0,
      mate: null,
      topLines: [],
      depth: 0,
    }
  }
}

type MoveClassification = 'brilliant' | 'great' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

interface AnalyzedMove {
  moveNumber: number
  san: string
  fen: string
  eval: number
  bestMove: string
  bestEval: number
  classification: MoveClassification
  isWhite: boolean
  from: string
  to: string
  tip?: string
}

/**
 * Classify a move based on evaluation loss compared to engine's best.
 */
function classifyMove(evalBefore: number, evalAfter: number, engineEval: number, isWhite: boolean): MoveClassification {
  // Eval from white's perspective
  const playerEvalBefore = isWhite ? evalBefore : -evalBefore
  const playerEvalAfter = isWhite ? evalAfter : -evalAfter
  const playerEngineEval = isWhite ? engineEval : -engineEval

  const loss = playerEngineEval - playerEvalAfter

  if (loss <= 0.02) {
    // Player found the best or near-best move
    if (playerEvalAfter - playerEvalBefore > 1.5) return 'brilliant'
    if (playerEvalAfter - playerEvalBefore > 0.5) return 'great'
    return 'best'
  }
  if (loss < 0.15) return 'good'
  if (loss < 0.5) return 'inaccuracy'
  if (loss < 1.5) return 'mistake'
  return 'blunder'
}

/**
 * Analyze a full game: parse PGN, get engine evaluation for each position,
 * classify each move. This is the main entry point for game analysis.
 */
export async function analyzeGame(pgn: string, depth: number = 12): Promise<{
  moves: AnalyzedMove[]
  winProb: [number, number][]
  accuracy: number
  opponentAccuracy: number
  opening: string
  variant: string
}> {
  const chess = new Chess()
  chess.loadPgn(pgn)
  const history = chess.history({ verbose: true })
  chess.reset()

  const moves: AnalyzedMove[] = []
  const winProb: [number, number][] = []

  let prevEval = 0

  // Analyze each position
  for (let i = 0; i < history.length; i++) {
    const h = history[i]
    const fenBefore = chess.fen()

    // Get engine's best for the position BEFORE the move
    const engineResult = await analyzePosition(fenBefore, depth)

    // Play the actual move
    chess.move(h.san)
    const fenAfter = chess.fen()

    // Get eval of position AFTER the move
    const afterResult = await analyzePosition(fenAfter, Math.max(8, depth - 4))
    const evalAfter = afterResult.eval

    const isWhite = h.color === 'w'
    const classification = classifyMove(prevEval, evalAfter, engineResult.eval, isWhite)

    moves.push({
      moveNumber: Math.floor(i / 2) + 1,
      san: h.san,
      fen: fenAfter,
      eval: evalAfter,
      bestMove: engineResult.bestMoveSan || h.san,
      bestEval: engineResult.eval,
      classification,
      isWhite,
      from: h.from,
      to: h.to,
    })

    // Win probability (sigmoid approximation of eval)
    const wp = Math.round(50 + 50 * (2 / (1 + Math.exp(-0.7 * evalAfter)) - 1))
    if (i % 2 === 1 || i === history.length - 1) {
      winProb.push([wp, 100 - wp])
    }

    prevEval = evalAfter

    // Small delay to be kind to the free API
    if (i < history.length - 1) {
      await new Promise(r => setTimeout(r, 300))
    }
  }

  // Calculate accuracy (percentage of good+ moves)
  const whiteMoves = moves.filter(m => m.isWhite)
  const blackMoves = moves.filter(m => !m.isWhite)
  const goodOrBetter = (ms: AnalyzedMove[]) =>
    ms.length > 0 ? Math.round((ms.filter(m => ['best', 'great', 'brilliant', 'good'].includes(m.classification)).length / ms.length) * 100) : 0

  // Detect opening from PGN (simple heuristic)
  const { opening, variant } = detectOpening(history.slice(0, 10).map(h => h.san))

  return {
    moves,
    winProb,
    accuracy: goodOrBetter(whiteMoves),
    opponentAccuracy: goodOrBetter(blackMoves),
    opening,
    variant,
  }
}

/**
 * Simple opening detection based on first few moves.
 */
function detectOpening(moves: string[]): { opening: string; variant: string } {
  const joined = moves.join(' ')

  if (joined.startsWith('e4 e5 Nf3 Nc6 Bb5')) return { opening: 'Ruy Lopez', variant: 'Classical' }
  if (joined.startsWith('e4 e5 Nf3 Nc6 Bc4 Bc5')) return { opening: 'Italian Game', variant: 'Giuoco Piano' }
  if (joined.startsWith('e4 e5 Nf3 Nc6 Bc4')) return { opening: 'Italian Game', variant: 'Main Line' }
  if (joined.startsWith('e4 e5 Nf3 Nf6')) return { opening: 'Petrov Defense', variant: 'Classical' }
  if (joined.startsWith('e4 c5 Nf3 d6')) return { opening: 'Sicilian Defense', variant: 'Najdorf Variation' }
  if (joined.startsWith('e4 c5')) return { opening: 'Sicilian Defense', variant: 'Open' }
  if (joined.startsWith('e4 e6 d4 d5')) return { opening: 'French Defense', variant: 'Classical' }
  if (joined.startsWith('e4 e6')) return { opening: 'French Defense', variant: 'Main Line' }
  if (joined.startsWith('e4 c6')) return { opening: 'Caro-Kann Defense', variant: 'Main Line' }
  if (joined.startsWith('d4 d5 c4 e6 Nc3 Nf6')) return { opening: "Queen's Gambit", variant: 'Declined' }
  if (joined.startsWith('d4 d5 c4 dxc4')) return { opening: "Queen's Gambit", variant: 'Accepted' }
  if (joined.startsWith('d4 d5 c4')) return { opening: "Queen's Gambit", variant: 'Main Line' }
  if (joined.startsWith('d4 Nf6 c4 g6')) return { opening: "King's Indian Defense", variant: 'Classical' }
  if (joined.startsWith('Nf3 d5 g3')) return { opening: 'Reti Opening', variant: 'Queenside Fianchetto' }
  if (joined.startsWith('Nf3')) return { opening: 'Reti Opening', variant: 'Main Line' }
  if (joined.startsWith('d4 d5')) return { opening: "Queen's Pawn Game", variant: 'Main Line' }
  if (joined.startsWith('e4 e5')) return { opening: "King's Pawn Game", variant: 'Open Game' }
  if (joined.startsWith('e4')) return { opening: "King's Pawn Opening", variant: 'Main Line' }
  if (joined.startsWith('d4')) return { opening: "Queen's Pawn Opening", variant: 'Main Line' }

  return { opening: 'Unknown Opening', variant: '' }
}
