# ChessLens Ultimate

Real-time chess coaching desktop app. Captures your screen, reads the board position, runs engine analysis, and shows you the best move in a floating overlay — all while you play on chess.com or lichess.

## Quick Start

**Prerequisites:** [Node.js](https://nodejs.org/) (v18 or later)

```bash
# 1. Clone the repo
git clone https://github.com/ShivieD/ChessLens-Ultimate.git
cd ChessLens-Ultimate

# 2. Install dependencies
npm install

# 3. Launch the app
npm run electron:dev
```

That's it. The app will open automatically.

## First Run

1. Enter your name and [VideoDB API key](https://console.videodb.io) on the welcome screen
2. Click **Live Session**
3. Pick your color (White or Black)
4. Open a game on chess.com or lichess
5. Hit **Start Recording** — a floating widget appears with the best move

## How It Works

| Step | What happens |
|------|-------------|
| Screen Capture | Takes a screenshot every 2 seconds |
| FEN Extraction | GPT-5.4 vision reads the board position |
| Engine Analysis | Sends position to chess-api.com for the best move |
| Floating Widget | Always-on-top overlay shows the move + eval next to your game |

## Tech Stack

Electron + React + TypeScript + Vite
