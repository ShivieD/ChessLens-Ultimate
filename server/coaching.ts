import Anthropic from '@anthropic-ai/sdk'

interface AnalyzedMove {
  moveNumber: number
  san: string
  fen: string
  eval: number
  bestMove: string
  bestEval: number
  classification: string
  isWhite: boolean
}

interface CoachNote {
  text: string
  isWarning: boolean
}

interface KeyMoment {
  moveNumber: number
  san: string
  description: string
  videoTimestamp: number
  classification: string
  side: 'user' | 'opponent'
}

/**
 * Generate coaching analysis using Claude API.
 * Returns key moments, coach notes, and a game summary.
 */
export async function generateCoaching(
  apiKey: string,
  pgn: string,
  moves: AnalyzedMove[],
  opening: string,
  result: string,
  opponent: string,
  playerName: string,
  skillLevel: string,
): Promise<{
  keyMoments: KeyMoment[]
  coachNotes: CoachNote[]
  summary: string
}> {
  // Build a compact move summary for the prompt
  const criticalMoves = moves
    .filter(m => ['brilliant', 'great', 'blunder', 'mistake', 'inaccuracy'].includes(m.classification))
    .map(m => `Move ${m.moveNumber}${m.isWhite ? '.' : '...'} ${m.san} (${m.classification}, eval ${m.eval >= 0 ? '+' : ''}${m.eval.toFixed(2)}, engine preferred: ${m.bestMove} at ${m.bestEval >= 0 ? '+' : ''}${m.bestEval.toFixed(2)})`)
    .join('\n')

  const prompt = `You are a chess coach analyzing a game. Be direct, specific, and constructive. The player's skill level is ${skillLevel}.

Game: ${playerName} vs ${opponent}
Opening: ${opening}
Result: ${result}
PGN: ${pgn}

Critical moves:
${criticalMoves || 'No critical moments detected — solid play throughout.'}

Total moves analyzed: ${moves.length}

Respond in this exact JSON format (no markdown, no code fences):
{
  "keyMoments": [
    {
      "moveNumber": <number>,
      "san": "<move in SAN>",
      "description": "<1-2 sentence explanation of why this move matters>",
      "classification": "<brilliant|great|best|inaccuracy|mistake|blunder>",
      "side": "<user|opponent>"
    }
  ],
  "coachNotes": [
    {
      "text": "<HTML coaching note with <strong> for emphasis>",
      "isWarning": <true if it's about something to improve, false if positive>
    }
  ],
  "summary": "<2-4 sentence HTML game summary using <strong> for key moves>"
}

Rules:
- Return 3-5 key moments (the most instructive ones)
- Return 3-4 coach notes
- Keep descriptions concrete — reference specific moves, not abstract advice
- Tailor language to ${skillLevel} level
- For the summary, mention the opening, the turning point, and the outcome`

  try {
    const client = new Anthropic({ apiKey })

    const message = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    })

    const text = message.content[0].type === 'text' ? message.content[0].text : ''

    // Parse JSON from response
    const parsed = JSON.parse(text)

    // Add video timestamps (estimate based on move number, ~30 seconds per move)
    const keyMoments: KeyMoment[] = (parsed.keyMoments || []).map((km: any) => ({
      ...km,
      videoTimestamp: km.moveNumber * 30,
    }))

    return {
      keyMoments,
      coachNotes: parsed.coachNotes || [],
      summary: parsed.summary || '',
    }
  } catch (err) {
    console.error('Coaching generation error:', err)

    // Return basic fallback analysis
    return generateFallbackCoaching(moves, opening, result, playerName, opponent)
  }
}

/**
 * Fallback coaching when Claude API is unavailable.
 * Generates basic analysis from the engine data alone.
 */
function generateFallbackCoaching(
  moves: AnalyzedMove[],
  opening: string,
  result: string,
  playerName: string,
  opponent: string,
): { keyMoments: KeyMoment[]; coachNotes: CoachNote[]; summary: string } {
  const keyMoments: KeyMoment[] = moves
    .filter(m => ['brilliant', 'blunder', 'mistake'].includes(m.classification))
    .slice(0, 5)
    .map(m => ({
      moveNumber: m.moveNumber,
      san: m.san,
      description: m.classification === 'brilliant'
        ? `Excellent move — found a deep tactical idea.`
        : m.classification === 'blunder'
        ? `Serious error. ${m.bestMove} was much stronger (${m.bestEval >= 0 ? '+' : ''}${m.bestEval.toFixed(2)}).`
        : `Imprecision. ${m.bestMove} was better (${m.bestEval >= 0 ? '+' : ''}${m.bestEval.toFixed(2)}).`,
      videoTimestamp: m.moveNumber * 30,
      classification: m.classification,
      side: m.isWhite ? 'user' : 'opponent',
    }))

  const blunders = moves.filter(m => m.classification === 'blunder').length
  const mistakes = moves.filter(m => m.classification === 'mistake').length
  const bestMoves = moves.filter(m => m.classification === 'best').length

  const coachNotes: CoachNote[] = [
    { text: `<strong>${opening}</strong> — opening choice was solid.`, isWarning: false },
  ]

  if (blunders > 0) {
    coachNotes.push({ text: `<strong>${blunders} blunder${blunders > 1 ? 's' : ''}</strong> found. Always check for tactics before committing to a move.`, isWarning: true })
  }
  if (mistakes > 0) {
    coachNotes.push({ text: `<strong>${mistakes} mistake${mistakes > 1 ? 's' : ''}</strong> detected. Slow down on critical moves.`, isWarning: true })
  }
  if (bestMoves > 3) {
    coachNotes.push({ text: `<strong>${bestMoves} best moves</strong> found — good engine-level play in key positions.`, isWarning: false })
  }

  const summary = `${playerName} played the <strong>${opening}</strong> against ${opponent}. The game lasted ${Math.ceil(moves.length / 2)} moves and ended in a <strong>${result}</strong>.`

  return { keyMoments, coachNotes, summary }
}
