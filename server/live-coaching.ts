/**
 * Live Coaching Pipeline
 *
 * Takes a screenshot (base64) or FEN, runs:
 *   1. GPT-5.4 vision FEN extraction (if screenshot)
 *   2. Chess engine analysis via chess-api.com
 *   3. LLM coaching tip generation
 *
 * Returns a coaching response: { say_this, ask_this, fen, bestMove, eval }
 */

import { extractFenFromImage, generateCoachingTip } from './llm-videodb.js'
import { analyzePosition } from './engine.js'

// Chess personalities (from original repo)
const PERSONALITIES: Record<string, { name: string; promptStyle: string }> = {
  default: {
    name: 'Default Coach',
    promptStyle: 'You are a strong chess coach. Explain the engine-approved move clearly and concisely with concrete positional or tactical reasoning.',
  },
  magnus_carlsen: {
    name: 'Magnus Carlsen',
    promptStyle: 'Coach in the style of Magnus Carlsen: calm, pragmatic, and endgame-aware. Emphasise practical piece activity, small but lasting advantages, and prophylactic thinking.',
  },
  garry_kasparov: {
    name: 'Garry Kasparov',
    promptStyle: 'Coach in the style of Garry Kasparov: energetic, aggressive, and deeply calculated. Highlight dynamic piece play, the initiative, and concrete tactical threats.',
  },
  bobby_fischer: {
    name: 'Bobby Fischer',
    promptStyle: 'Coach in the style of Bobby Fischer: direct, logical, and uncompromising. Explain every move as if it is the only correct square.',
  },
  anatoly_karpov: {
    name: 'Anatoly Karpov',
    promptStyle: 'Coach in the style of Anatoly Karpov: methodical, positional, and prophylactic. Stress restricting the opponent\'s pieces and accumulating small advantages.',
  },
  mikhail_tal: {
    name: 'Mikhail Tal',
    promptStyle: 'Coach in the style of Mikhail Tal: bold, imaginative, and attack-first. If a sacrifice creates complications, advocate for it.',
  },
  viswanathan_anand: {
    name: 'Viswanathan Anand',
    promptStyle: 'Coach in the style of Viswanathan Anand: quick-thinking and adaptable. Emphasise rapid development, tempo, and keeping options open.',
  },
  hikaru_nakamura: {
    name: 'Hikaru Nakamura',
    promptStyle: 'Coach in the style of Hikaru Nakamura: resourceful, creative under pressure, and unafraid of unconventional moves.',
  },
}

const CHESS_SYSTEM_PROMPT = `You are a strong chess coach giving real-time guidance during a live game.
Respond with ONLY a raw JSON object - no markdown, no code fences, no explanation before or after.
Format: {"say_this":"<2-3 sentences>","ask_this":"<one short calculation drill>"}
Rules for say_this:
- Explain the engine's best move with concrete board-specific reasons.
- Mention at least one concrete chess detail (piece, square, file, diagonal, threat, etc.).
- Do NOT invent a different move. Use the engine's recommended move exactly.
- Keep it under 150 words.
Rules for ask_this:
- Ask one concrete follow-up question about the next 1-2 moves, threat, or plan.
- Keep it under 20 words.`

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

/**
 * Full coaching pipeline from screenshot.
 */
export async function coachFromScreenshot(
  apiKey: string,
  imageBase64: string,
  personalityId: string = 'default',
  playerColor: 'white' | 'black' = 'white',
): Promise<CoachingResult | null> {
  // Step 1: Extract FEN from screenshot
  console.log('[live-coaching] Extracting FEN from screenshot...')
  const extraction = await extractFenFromImage(apiKey, imageBase64)

  if (!extraction.fen) {
    console.warn('[live-coaching] FEN extraction failed')
    return null
  }

  console.log('[live-coaching] FEN extracted:', extraction.fen)
  return coachFromFen(apiKey, extraction.fen, personalityId, playerColor, extraction.perspective)
}

/**
 * Coaching pipeline from a known FEN.
 */
export async function coachFromFen(
  apiKey: string,
  fen: string,
  personalityId: string = 'default',
  playerColor: 'white' | 'black' = 'white',
  perspective?: 'white' | 'black',
): Promise<CoachingResult | null> {
  // Step 2: Engine analysis
  console.log('[live-coaching] Analyzing position...')
  let engine
  try {
    engine = await analyzePosition(fen, 12)
  } catch (err) {
    console.warn('[live-coaching] Engine analysis failed:', err)
    return {
      fen,
      bestMove: null,
      bestMoveSan: null,
      eval: null,
      mate: null,
      sayThis: 'Position detected but engine analysis is unavailable right now.',
      askThis: 'What piece would you move in this position?',
      personality: personalityId,
      perspective,
    }
  }

  if (!engine || !engine.bestMove) {
    return {
      fen,
      bestMove: null,
      bestMoveSan: null,
      eval: null,
      mate: null,
      sayThis: 'Position detected but no engine evaluation available.',
      askThis: 'What do you think is the best plan here?',
      personality: personalityId,
      perspective,
    }
  }

  // Step 3: Generate coaching tip
  const personality = PERSONALITIES[personalityId] || PERSONALITIES.default
  const turnFromFen = fen.split(' ')[1]
  const isPlayerTurn = (turnFromFen === 'w' && playerColor === 'white') ||
                       (turnFromFen === 'b' && playerColor === 'black')

  const engineSummary = [
    `Best move: ${engine.bestMoveSan} (${engine.bestMove})`,
    `Eval: ${engine.eval}`,
    engine.mate !== null ? `Mate in: ${engine.mate}` : '',
    engine.topLines?.length ? `Top lines: ${engine.topLines.map((l, i) => `${i+1}. ${l.move} (${l.eval})`).join(', ')}` : '',
  ].filter(Boolean).join('\n')

  const contextPrompt = [
    `FEN: ${fen}`,
    `Player color: ${playerColor}`,
    `Turn to move: ${turnFromFen === 'w' ? 'White' : 'Black'}`,
    isPlayerTurn ? "It is the PLAYER's turn." : "It is the OPPONENT's turn.",
    `\nEngine analysis:\n${engineSummary}`,
    `\nCoaching style: ${personality.promptStyle}`,
    `\nExplain the engine's best move "${engine.bestMoveSan}" with concrete positional or tactical reasoning.`,
  ].join('\n')

  console.log('[live-coaching] Generating coaching tip...')
  const tipRaw = await generateCoachingTip(apiKey, CHESS_SYSTEM_PROMPT, contextPrompt, 'json')

  let sayThis = `The engine recommends ${engine.bestMoveSan}. Eval: ${engine.eval > 0 ? '+' : ''}${engine.eval}.`
  let askThis = 'What would you play in this position?'

  if (tipRaw) {
    try {
      // Strip markdown fences if present
      const cleaned = tipRaw.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim()
      const parsed = JSON.parse(cleaned)
      if (parsed.say_this) sayThis = parsed.say_this
      if (parsed.ask_this) askThis = parsed.ask_this
    } catch {
      // If JSON parse fails, use raw text as say_this
      if (tipRaw.length > 10) sayThis = tipRaw
    }
  }

  return {
    fen,
    bestMove: engine.bestMove,
    bestMoveSan: engine.bestMoveSan,
    eval: engine.eval,
    mate: engine.mate ?? null,
    sayThis,
    askThis,
    personality: personalityId,
    perspective,
    topLines: engine.topLines,
  }
}

export function getPersonalities() {
  return Object.entries(PERSONALITIES).map(([id, p]) => ({ id, name: p.name }))
}
