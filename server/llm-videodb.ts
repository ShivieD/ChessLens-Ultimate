/**
 * LLM Service via VideoDB Proxy — OpenAI-compatible API at api.videodb.io
 * Used for GPT-5.4 vision FEN extraction and coaching text generation.
 */

import OpenAI from 'openai'

const VIDEODB_API_BASE = 'https://api.videodb.io'
const VISION_MODEL = 'openai/gpt-5.4'
const VISION_TIMEOUT_MS = 12000
const COACHING_TIMEOUT_MS = 60000

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms),
    ),
  ])
}

let clientInstance: OpenAI | null = null
let clientApiKey: string | null = null

function getClient(apiKey: string): OpenAI {
  if (clientInstance && clientApiKey === apiKey) return clientInstance
  clientInstance = new OpenAI({
    apiKey,
    baseURL: VIDEODB_API_BASE,
    timeout: 15000,
  })
  clientApiKey = apiKey
  return clientInstance
}

// ── FEN extraction indexing prompt (from original repo's game-coaching.ts) ────

const FEN_EXTRACTION_PROMPT = `You are an expert chess analysis AI.
Your task is to analyze the image of a chessboard and extract the pieces EXACTLY as they appear visually, from TOP to BOTTOM, LEFT to RIGHT.
Do NOT try to determine FEN orientation. Just act as a strict visual scanner.

STEP 1: DETERMINE PERSPECTIVE
Look at the board. Are the White pieces at the visual bottom, or are the Black pieces at the visual bottom?
State your answer clearly inside <perspective> tags. Output exactly either "white" or "black".

STEP 2: VISUAL ROW-BY-ROW MAPPING
Scan the board visually from the top row to the bottom row (8 rows).
For each row, scan strictly from the left edge to the right edge.
Use uppercase for White pieces (P, N, B, R, Q, K), lowercase for Black (p, n, b, r, q, k). Use single digits for consecutive empty squares.
List your visual scan inside <board_mapping> tags. Verify that the sum of pieces and empty squares in every single visual row exactly equals 8.

STEP 3: GENERATE RAW STRING
Combine the 8 visual rows using the '/' separator and output the raw string inside <raw_board> tags. Do not include anything else.

STEP 4: DETERMINE WHOSE TURN IT IS
Use the last-move highlight to determine who just moved, then the OPPOSITE side is to move next.

HOW TO READ THE HIGHLIGHT:
On Chess.com (game review, live game, or analysis), the last move is shown by TWO highlighted squares:
  - The ORIGIN square: where the piece WAS before — this square is highlighted but NOW EMPTY (no piece on it).
  - The DESTINATION square: where the piece MOVED TO — this square is highlighted and HAS A PIECE on it.

To determine whose turn it is:
  1. Find the DESTINATION square (highlighted square that contains a piece).
  2. Identify whether that piece is White (uppercase: P N B R Q K) or Black (lowercase: p n b r q k).
  3. If the piece on the destination square is WHITE -> White just moved -> it is now BLACK's turn -> output "black".
  4. If the piece on the destination square is BLACK -> Black just moved -> it is now WHITE's turn -> output "white".

CRITICAL: The origin square is EMPTY. Do not use the empty highlighted square — use only the one that has a piece on it.

If you cannot find any highlighted squares or cannot determine which piece moved, omit the <turn> tag entirely.

Output exactly "white" or "black" inside <turn> tags.

IMPORTANT: ALWAYS ensure each row strictly sums to 8. ALWAYS scan Top-to-Bottom, Left-to-Right.`

/**
 * Extract FEN from a screenshot (base64 PNG) using GPT-5.4 vision via VideoDB proxy.
 */
export async function extractFenFromImage(
  apiKey: string,
  imageBase64: string,
): Promise<{
  fen: string | null
  perspective: 'white' | 'black'
  turn: 'w' | 'b' | null
  rawBoard: string | null
}> {
  const client = getClient(apiKey)

  const dataUrl = imageBase64.startsWith('data:')
    ? imageBase64
    : `data:image/png;base64,${imageBase64}`

  try {
    const response = await withTimeout(
      client.chat.completions.create({
        model: VISION_MODEL,
        max_tokens: 1200,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: FEN_EXTRACTION_PROMPT },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
      VISION_TIMEOUT_MS,
      'extractFenFromImage',
    )

    const text = response.choices[0]?.message?.content || ''

    // Parse XML tags from response
    const perspectiveMatch = text.match(/<perspective>\s*(white|black)\s*<\/perspective>/i)
    const rawBoardMatch = text.match(/<raw_board>\s*([^\s<]+)\s*<\/raw_board>/i)
    const turnMatch = text.match(/<turn>\s*(white|black)\s*<\/turn>/i)

    const perspective = (perspectiveMatch?.[1]?.toLowerCase() || 'white') as 'white' | 'black'
    const rawBoard = rawBoardMatch?.[1] || null

    if (!rawBoard) {
      console.warn('[llm-videodb] No raw_board found in vision response')
      return { fen: null, perspective, turn: null, rawBoard: null }
    }

    // Validate board math: each rank must sum to 8
    const ranks = rawBoard.split('/')
    if (ranks.length !== 8) {
      console.warn('[llm-videodb] Invalid rank count:', ranks.length)
      return { fen: null, perspective, turn: null, rawBoard }
    }

    for (const rank of ranks) {
      let count = 0
      for (const ch of rank) {
        if (/[1-8]/.test(ch)) count += parseInt(ch)
        else if (/[prnbqkPRNBQK]/.test(ch)) count += 1
        else { count = -1; break }
      }
      if (count !== 8) {
        console.warn('[llm-videodb] Rank sum != 8:', rank)
        return { fen: null, perspective, turn: null, rawBoard }
      }
    }

    // Transform board if black perspective (flip)
    let board = rawBoard
    if (perspective === 'black') {
      board = rawBoard.split('/').reverse().map(rank =>
        rank.split('').reverse().join('')
      ).join('/')
    }

    // Determine turn
    const turnRaw = turnMatch?.[1]?.toLowerCase()
    const turn = turnRaw === 'white' ? 'w' : turnRaw === 'black' ? 'b' : null

    // Build minimal FEN (board + turn, default castling/en passant)
    const fen = `${board} ${turn || 'w'} KQkq - 0 1`

    return { fen, perspective, turn, rawBoard: board }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[llm-videodb] extractFenFromImage failed:', msg)
    return { fen: null, perspective: 'white', turn: null, rawBoard: null }
  }
}

/**
 * Generate a coaching tip via VideoDB proxy LLM.
 */
export async function generateCoachingTip(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  responseFormat: 'json' | 'text' = 'json',
): Promise<string | null> {
  const client = getClient(apiKey)

  try {
    const response = await withTimeout(
      client.chat.completions.create({
        model: 'pro',
        max_tokens: 500,
        temperature: 0.7,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        ...(responseFormat === 'json' ? { response_format: { type: 'json_object' } } : {}),
      }),
      COACHING_TIMEOUT_MS,
      'generateCoachingTip',
    )

    return response.choices[0]?.message?.content || null
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[llm-videodb] generateCoachingTip failed:', msg)
    return null
  }
}
