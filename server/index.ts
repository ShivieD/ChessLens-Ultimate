import express from 'express'
import cors from 'cors'
import { v4 as uuid } from 'uuid'
import { Chess } from 'chess.js'
import db from './db.js'
import { analyzeGame, analyzePosition } from './engine.js'
import { generateCoaching } from './coaching.js'
import { VideoDBService } from './videodb.js'
import { coachFromScreenshot, coachFromFen, getPersonalities } from './live-coaching.js'

const app = express()
app.use(cors())
app.use(express.json({ limit: '10mb' })) // 10mb for base64 screenshots

const PORT = 3111

// ─── GAMES ─────────────────────────────────────────────────────────────────────

/**
 * GET /api/games — List all games
 */
app.get('/api/games', (_req, res) => {
  const games = db.prepare(`
    SELECT id, opponent, date, time, result, opening, variant, pgn,
           total_moves, duration, accuracy, opponent_accuracy, platform, summary, created_at
    FROM games ORDER BY created_at DESC
  `).all()

  res.json(games.map(formatGameRow))
})

/**
 * GET /api/games/stats — Aggregate stats
 */
app.get('/api/games/stats', (_req, res) => {
  const games = db.prepare('SELECT result, accuracy, total_moves FROM games').all() as any[]
  const total = games.length
  if (total === 0) {
    return res.json({ total: 0, wins: 0, winRate: 0, avgAccuracy: 0, avgMoves: 0 })
  }
  const wins = games.filter((g: any) => g.result === 'win').length
  const winRate = Math.round((wins / total) * 100)
  const avgAccuracy = Math.round(games.reduce((s: number, g: any) => s + g.accuracy, 0) / total)
  const avgMoves = Math.round(games.reduce((s: number, g: any) => s + g.total_moves, 0) / total)
  res.json({ total, wins, winRate, avgAccuracy, avgMoves })
})

/**
 * GET /api/games/:id — Full game with moves, moments, notes
 */
app.get('/api/games/:id', (req, res) => {
  const game = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id) as any
  if (!game) return res.status(404).json({ error: 'Game not found' })

  const moves = db.prepare('SELECT * FROM moves WHERE game_id = ? ORDER BY sequence_index').all(game.id)
  const keyMoments = db.prepare('SELECT * FROM key_moments WHERE game_id = ? ORDER BY move_number').all(game.id)
  const coachNotes = db.prepare('SELECT * FROM coach_notes WHERE game_id = ? ORDER BY sequence_index').all(game.id)
  const winProb = db.prepare('SELECT user_pct, opponent_pct FROM win_prob WHERE game_id = ? ORDER BY move_index').all(game.id)

  res.json({
    ...formatGameRow(game),
    moves: (moves as any[]).map(m => ({
      moveNumber: m.move_number,
      san: m.san,
      fen: m.fen,
      eval: m.eval,
      bestMove: m.best_move,
      bestEval: m.best_eval,
      classification: m.classification,
      isWhite: !!m.is_white,
      tip: m.tip || undefined,
      from: m.square_from || undefined,
      to: m.square_to || undefined,
    })),
    keyMoments: (keyMoments as any[]).map(km => ({
      moveNumber: km.move_number,
      san: km.san,
      description: km.description,
      videoTimestamp: km.video_timestamp,
      classification: km.classification,
      side: km.side,
    })),
    coachNotes: (coachNotes as any[]).map(cn => ({
      text: cn.text,
      isWarning: !!cn.is_warning,
    })),
    winProb: (winProb as any[]).map(wp => [wp.user_pct, wp.opponent_pct]),
  })
})

/**
 * POST /api/games/import — Import a PGN, run engine analysis + coaching
 * Body: { pgn, opponent, result, platform, duration, apiKey?, playerName?, skillLevel? }
 */
app.post('/api/games/import', async (req, res) => {
  const { pgn, opponent, result, platform, duration, apiKey, playerName, skillLevel } = req.body

  if (!pgn || !opponent || !result) {
    return res.status(400).json({ error: 'pgn, opponent, and result are required' })
  }

  // Validate PGN
  try {
    const chess = new Chess()
    chess.loadPgn(pgn)
    if (chess.history().length === 0) {
      return res.status(400).json({ error: 'PGN contains no moves' })
    }
  } catch {
    return res.status(400).json({ error: 'Invalid PGN format' })
  }

  const gameId = uuid()

  try {
    // Step 1: Engine analysis (this calls chess-api.com for each position)
    console.log(`[${gameId}] Starting engine analysis...`)
    const analysis = await analyzeGame(pgn, 12)
    console.log(`[${gameId}] Engine analysis complete: ${analysis.moves.length} moves`)

    // Step 2: AI coaching (if API key provided)
    let coaching
    if (apiKey) {
      console.log(`[${gameId}] Generating coaching tips...`)
      coaching = await generateCoaching(
        apiKey,
        pgn,
        analysis.moves,
        analysis.opening,
        result,
        opponent,
        playerName || 'Player',
        skillLevel || 'intermediate',
      )
      console.log(`[${gameId}] Coaching complete`)
    } else {
      // Fallback: basic analysis without LLM
      coaching = {
        keyMoments: analysis.moves
          .filter(m => ['brilliant', 'blunder', 'mistake'].includes(m.classification))
          .slice(0, 5)
          .map(m => ({
            moveNumber: m.moveNumber,
            san: m.san,
            description: `${m.classification.charAt(0).toUpperCase() + m.classification.slice(1)} — engine preferred ${m.bestMove}.`,
            videoTimestamp: m.moveNumber * 30,
            classification: m.classification,
            side: (m.isWhite ? 'user' : 'opponent') as 'user' | 'opponent',
          })),
        coachNotes: [
          { text: `<strong>${analysis.opening}</strong> — opening identified.`, isWarning: false },
          { text: `Game analyzed with depth 12. Add your Anthropic API key in Settings for personalized coaching.`, isWarning: true },
        ],
        summary: `Game analyzed: <strong>${analysis.opening}</strong> (${analysis.variant}). ${analysis.moves.length} half-moves, accuracy ${analysis.accuracy}%.`,
      }
    }

    // Step 3: Persist to database
    const now = new Date()
    const dateStr = now.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
    const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

    db.prepare(`
      INSERT INTO games (id, opponent, date, time, result, opening, variant, pgn, total_moves, duration, accuracy, opponent_accuracy, platform, summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      gameId, opponent, dateStr, timeStr, result,
      analysis.opening, analysis.variant, pgn,
      Math.ceil(analysis.moves.length / 2),
      duration || `${Math.ceil(analysis.moves.length / 2)} moves`,
      analysis.accuracy, analysis.opponentAccuracy,
      platform || 'chess.com',
      coaching.summary,
    )

    // Insert moves
    const insertMove = db.prepare(`
      INSERT INTO moves (game_id, sequence_index, move_number, san, fen, is_white, eval, best_move, best_eval, classification, tip, square_from, square_to)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const insertMoves = db.transaction((moves: any[]) => {
      moves.forEach((m, i) => {
        insertMove.run(gameId, i, m.moveNumber, m.san, m.fen, m.isWhite ? 1 : 0, m.eval, m.bestMove, m.bestEval, m.classification, m.tip || null, m.from, m.to)
      })
    })
    insertMoves(analysis.moves)

    // Insert key moments
    const insertKM = db.prepare(`
      INSERT INTO key_moments (game_id, move_number, san, description, video_timestamp, classification, side)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    coaching.keyMoments.forEach((km: any) => {
      insertKM.run(gameId, km.moveNumber, km.san, km.description, km.videoTimestamp, km.classification, km.side)
    })

    // Insert coach notes
    const insertCN = db.prepare(`
      INSERT INTO coach_notes (game_id, text, is_warning, sequence_index)
      VALUES (?, ?, ?, ?)
    `)
    coaching.coachNotes.forEach((cn: any, i: number) => {
      insertCN.run(gameId, cn.text, cn.isWarning ? 1 : 0, i)
    })

    // Insert win probability
    const insertWP = db.prepare(`
      INSERT INTO win_prob (game_id, move_index, user_pct, opponent_pct)
      VALUES (?, ?, ?, ?)
    `)
    analysis.winProb.forEach((wp: any, i: number) => {
      insertWP.run(gameId, i, wp[0], wp[1])
    })

    console.log(`[${gameId}] Game saved successfully`)
    res.json({ id: gameId, message: 'Game imported and analyzed' })

  } catch (err: any) {
    console.error(`[${gameId}] Import error:`, err)
    // Clean up partial data
    db.prepare('DELETE FROM games WHERE id = ?').run(gameId)
    res.status(500).json({ error: 'Analysis failed: ' + (err.message || 'unknown error') })
  }
})

/**
 * DELETE /api/games/:id — Delete a game
 */
app.delete('/api/games/:id', (req, res) => {
  db.prepare('DELETE FROM win_prob WHERE game_id = ?').run(req.params.id)
  db.prepare('DELETE FROM coach_notes WHERE game_id = ?').run(req.params.id)
  db.prepare('DELETE FROM key_moments WHERE game_id = ?').run(req.params.id)
  db.prepare('DELETE FROM moves WHERE game_id = ?').run(req.params.id)
  db.prepare('DELETE FROM games WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

// ─── ENGINE ────────────────────────────────────────────────────────────────────

/**
 * POST /api/engine/analyze — Single position analysis
 * Body: { fen, depth? }
 */
app.post('/api/engine/analyze', async (req, res) => {
  const { fen, depth } = req.body
  if (!fen) return res.status(400).json({ error: 'fen is required' })

  try {
    const result = await analyzePosition(fen, depth || 12)
    res.json(result)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ─── VIDEODB ──────────────────────────────────────────────────────────────────

/**
 * POST /api/videodb/verify — Verify a VideoDB API key
 * Body: { apiKey }
 */
app.post('/api/videodb/verify', async (req, res) => {
  const { apiKey } = req.body
  if (!apiKey) return res.status(400).json({ error: 'apiKey is required' })

  const service = new VideoDBService(apiKey)
  const valid = await service.verifyApiKey()
  res.json({ valid })
})

/**
 * POST /api/videodb/setup — Verify key + find/create Chess Lens collection
 * Body: { apiKey }
 * Returns: { valid, collectionId }
 */
app.post('/api/videodb/setup', async (req, res) => {
  const { apiKey } = req.body
  if (!apiKey) return res.status(400).json({ error: 'apiKey is required' })

  const service = new VideoDBService(apiKey)
  const valid = await service.verifyApiKey()
  if (!valid) return res.json({ valid: false, collectionId: null })

  try {
    const collectionId = await service.findOrCreateChessLensCollection()
    res.json({ valid: true, collectionId })
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to setup collection: ' + (err.message || 'unknown') })
  }
})

/**
 * POST /api/videodb/token — Generate a client session token
 * Body: { apiKey, expiresIn? }
 */
app.post('/api/videodb/token', async (req, res) => {
  const { apiKey, expiresIn } = req.body
  if (!apiKey) return res.status(400).json({ error: 'apiKey is required' })

  try {
    const service = new VideoDBService(apiKey)
    const token = await service.createSessionToken(expiresIn || 86400)
    res.json(token)
  } catch (err: any) {
    res.status(500).json({ error: 'Token generation failed: ' + (err.message || 'unknown') })
  }
})

/**
 * POST /api/videodb/capture-session — Create a capture session for recording
 * Body: { apiKey, collectionId, endUserId?, metadata? }
 */
app.post('/api/videodb/capture-session', async (req, res) => {
  const { apiKey, collectionId, endUserId, metadata } = req.body
  if (!apiKey || !collectionId) return res.status(400).json({ error: 'apiKey and collectionId are required' })

  try {
    const service = new VideoDBService(apiKey, undefined, collectionId)
    const session = await service.createCaptureSession(endUserId || 'chess-lens-user', metadata)
    res.json(session)
  } catch (err: any) {
    res.status(500).json({ error: 'Capture session failed: ' + (err.message || 'unknown') })
  }
})

// ─── LIVE COACHING ────────────────────────────────────────────────────────────

/**
 * POST /api/coaching/from-screenshot — Full pipeline: screenshot → FEN → engine → coaching tip
 * Body: { apiKey, imageBase64, personalityId?, playerColor? }
 */
app.post('/api/coaching/from-screenshot', async (req, res) => {
  const { apiKey, imageBase64, personalityId, playerColor } = req.body
  if (!apiKey || !imageBase64) return res.status(400).json({ error: 'apiKey and imageBase64 are required' })

  try {
    const result = await coachFromScreenshot(apiKey, imageBase64, personalityId, playerColor)
    if (!result) return res.status(422).json({ error: 'Could not extract position from screenshot' })
    res.json(result)
  } catch (err: any) {
    res.status(500).json({ error: 'Coaching failed: ' + (err.message || 'unknown') })
  }
})

/**
 * POST /api/coaching/from-fen — Engine + coaching from a known FEN
 * Body: { apiKey, fen, personalityId?, playerColor? }
 */
app.post('/api/coaching/from-fen', async (req, res) => {
  const { apiKey, fen, personalityId, playerColor } = req.body
  if (!apiKey || !fen) return res.status(400).json({ error: 'apiKey and fen are required' })

  try {
    const result = await coachFromFen(apiKey, fen, personalityId, playerColor)
    if (!result) return res.status(422).json({ error: 'Coaching generation failed' })
    res.json(result)
  } catch (err: any) {
    res.status(500).json({ error: 'Coaching failed: ' + (err.message || 'unknown') })
  }
})

/**
 * GET /api/coaching/personalities — List available coaching personalities
 */
app.get('/api/coaching/personalities', (_req, res) => {
  res.json(getPersonalities())
})

// ─── HELPERS ───────────────────────────────────────────────────────────────────

function formatGameRow(row: any) {
  return {
    id: row.id,
    opponent: row.opponent,
    date: row.date,
    time: row.time,
    result: row.result,
    opening: row.opening,
    variant: row.variant,
    pgn: row.pgn,
    totalMoves: row.total_moves,
    duration: row.duration,
    accuracy: row.accuracy,
    opponentAccuracy: row.opponent_accuracy,
    platform: row.platform,
    summary: row.summary,
  }
}

// ─── START ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`ChessLens API running on http://localhost:${PORT}`)
  const count = (db.prepare('SELECT COUNT(*) as c FROM games').get() as any).c
  console.log(`Database: ${count} games stored`)
})
