/**
 * ChessLens Electron Main Process
 *
 * Two windows:
 *   1. Main window — onboarding, settings, library
 *   2. Widget window — alwaysOnTop floating overlay with board + coaching
 *
 * Services:
 *   - Screenshot loop via desktopCapturer (1s)
 *   - FEN extraction via GPT-5.4 (VideoDB proxy)
 *   - Engine analysis via chess-api.com
 */

import { app, BrowserWindow, ipcMain, desktopCapturer, screen } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url'
import { createHash } from 'crypto'
import OpenAI from 'openai'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// ── State ─────────────────────────────────────────────────────────────────────

let mainWindow: BrowserWindow | null = null
let widgetWindow: BrowserWindow | null = null

// Recording state
let isRecording = false
let screenshotTimer: ReturnType<typeof setInterval> | null = null
let lastFrameHash: string | null = null
let lastConfirmedFen: string | null = null
let playerColor: 'white' | 'black' = 'white'
let videodbApiKey: string = ''
let llmClient: OpenAI | null = null

const VITE_DEV_URL = 'http://localhost:5173'
const isDev = !app.isPackaged

// ── FEN Extraction Prompt ─────────────────────────────────────────────────────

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
If the piece on the destination square is WHITE -> it is now BLACK's turn -> output "black".
If the piece on the destination square is BLACK -> it is now WHITE's turn -> output "white".
If you cannot determine, omit the <turn> tag.

Output exactly "white" or "black" inside <turn> tags.

IMPORTANT: ALWAYS ensure each row strictly sums to 8. ALWAYS scan Top-to-Bottom, Left-to-Right.`

// ── Window Creation ───────────────────────────────────────────────────────────

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 16 },
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.cjs'),
      contextIsolation: true,
      sandbox: false,
    },
    show: false,
  })

  mainWindow.webContents.on('preload-error', (_e, preloadPath, error) => {
    console.error('[main] Preload error:', preloadPath, error)
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())

  if (isDev) {
    mainWindow.loadURL(VITE_DEV_URL)
    mainWindow.webContents.on('did-finish-load', () => {
      mainWindow?.webContents.executeJavaScript(
        'typeof window.electronAPI'
      ).then(r => console.log('[main] electronAPI:', r)).catch(() => {})
    })
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'))
  }
}

function createWidgetWindow() {
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize

  widgetWindow = new BrowserWindow({
    width: 360,
    height: 600,
    minWidth: 360,
    maxWidth: 360,
    minHeight: 300,
    x: screenW - 360 - 20,
    y: 60,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'widget.cjs'),
      contextIsolation: true,
      sandbox: false,
    },
    show: false,
  })

  if (process.platform === 'darwin') {
    widgetWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    widgetWindow.setAlwaysOnTop(true, 'screen-saver')
  }

  if (isDev) {
    widgetWindow.loadURL(`${VITE_DEV_URL}/widget.html`)
  } else {
    widgetWindow.loadFile(path.join(__dirname, '..', 'renderer', 'widget.html'))
  }
}

// ── Screenshot → FEN Pipeline ─────────────────────────────────────────────────

function hashFrame(buffer: Buffer): string {
  const hash = createHash('sha1')
  // Stride sampling for speed
  const stride = 512
  for (let i = 0; i < buffer.length; i += stride) {
    hash.update(buffer.subarray(i, i + 1))
  }
  return hash.digest('hex')
}

async function captureScreenshot(): Promise<string | null> {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 },
    })
    if (sources.length === 0) return null
    const img = sources[0].thumbnail
    if (img.isEmpty()) return null
    return img.toPNG().toString('base64')
  } catch (err) {
    console.error('[screenshot] Capture failed:', err)
    return null
  }
}

async function extractFen(base64: string): Promise<{
  fen: string | null
  perspective: 'white' | 'black'
  turn: 'w' | 'b' | null
} | null> {
  if (!llmClient) return null

  try {
    const response = await Promise.race([
      llmClient.chat.completions.create({
        model: 'openai/gpt-5.4',
        max_tokens: 1200,
        temperature: 0,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: FEN_EXTRACTION_PROMPT },
            { type: 'image_url', image_url: { url: `data:image/png;base64,${base64}` } },
          ],
        }],
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Vision timeout')), 12000)),
    ])

    const text = response.choices[0]?.message?.content || ''
    const perspectiveMatch = text.match(/<perspective>\s*(white|black)\s*<\/perspective>/i)
    const rawBoardMatch = text.match(/<raw_board>\s*([^\s<]+)\s*<\/raw_board>/i)
    const turnMatch = text.match(/<turn>\s*(white|black)\s*<\/turn>/i)

    const perspective = (perspectiveMatch?.[1]?.toLowerCase() || 'white') as 'white' | 'black'
    const rawBoard = rawBoardMatch?.[1] || null
    if (!rawBoard) return null

    // Validate ranks
    const ranks = rawBoard.split('/')
    if (ranks.length !== 8) return null
    for (const rank of ranks) {
      let count = 0
      for (const ch of rank) {
        if (/[1-8]/.test(ch)) count += parseInt(ch)
        else if (/[prnbqkPRNBQK]/.test(ch)) count += 1
        else return null
      }
      if (count !== 8) return null
    }

    // Flip if black perspective
    let board = rawBoard
    if (perspective === 'black') {
      board = rawBoard.split('/').reverse().map(r => r.split('').reverse().join('')).join('/')
    }

    const turnRaw = turnMatch?.[1]?.toLowerCase()
    const turn = turnRaw === 'white' ? 'w' : turnRaw === 'black' ? 'b' : null
    const fen = `${board} ${turn || 'w'} KQkq - 0 1`

    return { fen, perspective, turn }
  } catch (err) {
    console.error('[fen-extract] Failed:', err instanceof Error ? err.message : err)
    return null
  }
}

async function analyzePosition(fen: string): Promise<{
  bestMove: string
  bestMoveSan: string
  eval: number
  mate: number | null
} | null> {
  try {
    const res = await fetch('https://chess-api.com/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen, depth: 12 }),
      signal: AbortSignal.timeout(2000),
    })
    if (!res.ok) return null
    const data = await res.json() as any
    if (data.type === 'error') return null

    return {
      bestMove: (data.from && data.to) ? `${data.from}${data.to}` : (data.lan || ''),
      bestMoveSan: data.san || data.move || '',
      eval: typeof data.eval === 'number' ? data.eval : 0,
      mate: data.mate ?? null,
    }
  } catch {
    return null
  }
}

async function runScreenshotCycle() {
  if (!isRecording) return

  try {
    // 1. Capture
    const base64 = await captureScreenshot()
    if (!base64) return

    // 2. Deduplicate
    const hash = hashFrame(Buffer.from(base64, 'base64'))
    if (hash === lastFrameHash) return
    lastFrameHash = hash

    sendToWidget('widget:status', 'Analyzing board...')

    // 3. Extract FEN
    const extraction = await extractFen(base64)
    if (!extraction?.fen) {
      sendToWidget('widget:status', 'Scanning for chess board...')
      return
    }

    // 4. Skip if same position
    if (extraction.fen === lastConfirmedFen) {
      sendToWidget('widget:status', 'Waiting for next move...')
      return
    }

    lastConfirmedFen = extraction.fen

    // 5. Send FEN to widget immediately (fast board update)
    sendToWidget('widget:fen', {
      fen: extraction.fen,
      perspective: extraction.perspective,
      turn: extraction.turn,
    })

    // 6. Engine analysis
    sendToWidget('widget:status', 'Engine analyzing...')
    const engine = await analyzePosition(extraction.fen)
    if (engine) {
      sendToWidget('widget:engine', {
        fen: extraction.fen,
        bestMove: engine.bestMove,
        bestMoveSan: engine.bestMoveSan,
        eval: engine.eval,
        mate: engine.mate,
      })
      sendToWidget('widget:status', `Best: ${engine.bestMoveSan} (${engine.eval > 0 ? '+' : ''}${engine.eval})`)
    } else {
      sendToWidget('widget:status', 'Position detected. Engine unavailable.')
    }

    // Also notify main window
    sendToMain('main:position-update', {
      fen: extraction.fen,
      engine,
    })

  } catch (err) {
    console.error('[cycle] Error:', err)
  }
}

// ── IPC Helpers ───────────────────────────────────────────────────────────────

function sendToWidget(channel: string, data: any) {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.webContents.send(channel, data)
  }
}

function sendToMain(channel: string, data: any) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, data)
  }
}

// ── IPC Handlers ──────────────────────────────────────────────────────────────

function setupIPC() {
  // ── Recording control ───────────────────────────────────────────────────
  ipcMain.handle('start-recording', async (_e, opts: { apiKey: string; playerColor: 'white' | 'black' }) => {
    if (isRecording) return { ok: false, error: 'Already recording' }

    videodbApiKey = opts.apiKey
    playerColor = opts.playerColor
    llmClient = new OpenAI({
      apiKey: videodbApiKey,
      baseURL: 'https://api.videodb.io',
      timeout: 15000,
    })

    isRecording = true
    lastFrameHash = null
    lastConfirmedFen = null

    // Show widget
    if (!widgetWindow || widgetWindow.isDestroyed()) {
      createWidgetWindow()
    }
    widgetWindow!.show()
    sendToWidget('widget:session-state', { isRecording: true, playerColor })

    // Start screenshot loop (every 2 seconds)
    screenshotTimer = setInterval(() => {
      runScreenshotCycle()
    }, 2000)

    // First cycle after a short delay
    setTimeout(() => runScreenshotCycle(), 500)

    console.log('[main] Recording started')
    return { ok: true }
  })

  ipcMain.handle('stop-recording', async () => {
    isRecording = false
    if (screenshotTimer) { clearInterval(screenshotTimer); screenshotTimer = null }

    sendToWidget('widget:session-state', { isRecording: false })

    // Hide widget after a brief delay
    setTimeout(() => {
      if (widgetWindow && !widgetWindow.isDestroyed()) {
        widgetWindow.hide()
      }
    }, 500)

    console.log('[main] Recording stopped')
    return { ok: true }
  })

  // ── VideoDB key verification ────────────────────────────────────────────
  ipcMain.handle('verify-videodb-key', async (_e, apiKey: string) => {
    try {
      const client = new OpenAI({ apiKey, baseURL: 'https://api.videodb.io', timeout: 10000 })
      // Quick test: list models (lightweight)
      await client.models.list()
      return { valid: true }
    } catch {
      return { valid: false }
    }
  })

  // ── Widget controls ─────────────────────────────────────────────────────
  ipcMain.on('widget:stop', () => {
    ipcMain.emit('stop-recording')
    // Also invoke the handler directly
    isRecording = false
    if (screenshotTimer) { clearInterval(screenshotTimer); screenshotTimer = null }
    sendToWidget('widget:session-state', { isRecording: false })
    sendToMain('main:recording-stopped', {})
    setTimeout(() => widgetWindow?.hide(), 500)
  })

  ipcMain.on('widget:hide', () => {
    widgetWindow?.hide()
  })

  ipcMain.on('widget:content-height', (_e, height: number) => {
    if (widgetWindow && !widgetWindow.isDestroyed()) {
      const [w] = widgetWindow.getSize()
      widgetWindow.setSize(w, Math.max(300, Math.min(height + 40, 900)))
    }
  })

  ipcMain.on('widget:show-main', () => {
    mainWindow?.show()
    mainWindow?.focus()
  })
}

// ── App Lifecycle ─────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  setupIPC()
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    } else {
      mainWindow?.show()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  isRecording = false
  if (screenshotTimer) clearInterval(screenshotTimer)
})
