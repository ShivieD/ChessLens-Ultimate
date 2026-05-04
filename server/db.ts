import Database from 'better-sqlite3'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_PATH = path.join(__dirname, '..', 'chesslens.db')

const db = new Database(DB_PATH)

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL')

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    opponent TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL DEFAULT '',
    result TEXT NOT NULL CHECK (result IN ('win', 'loss', 'draw')),
    opening TEXT NOT NULL DEFAULT '',
    variant TEXT NOT NULL DEFAULT '',
    pgn TEXT NOT NULL,
    total_moves INTEGER NOT NULL DEFAULT 0,
    duration TEXT NOT NULL DEFAULT '',
    accuracy REAL NOT NULL DEFAULT 0,
    opponent_accuracy REAL NOT NULL DEFAULT 0,
    platform TEXT NOT NULL DEFAULT 'chess.com',
    summary TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS moves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    sequence_index INTEGER NOT NULL,
    move_number INTEGER NOT NULL,
    san TEXT NOT NULL,
    fen TEXT NOT NULL,
    is_white INTEGER NOT NULL,
    eval REAL NOT NULL DEFAULT 0,
    best_move TEXT NOT NULL DEFAULT '',
    best_eval REAL NOT NULL DEFAULT 0,
    classification TEXT NOT NULL DEFAULT 'good',
    tip TEXT,
    square_from TEXT,
    square_to TEXT
  );

  CREATE TABLE IF NOT EXISTS key_moments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    move_number INTEGER NOT NULL,
    san TEXT NOT NULL,
    description TEXT NOT NULL,
    video_timestamp INTEGER NOT NULL DEFAULT 0,
    classification TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('user', 'opponent'))
  );

  CREATE TABLE IF NOT EXISTS coach_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    is_warning INTEGER NOT NULL DEFAULT 0,
    sequence_index INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS win_prob (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    move_index INTEGER NOT NULL,
    user_pct REAL NOT NULL,
    opponent_pct REAL NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_moves_game ON moves(game_id);
  CREATE INDEX IF NOT EXISTS idx_key_moments_game ON key_moments(game_id);
  CREATE INDEX IF NOT EXISTS idx_coach_notes_game ON coach_notes(game_id);
  CREATE INDEX IF NOT EXISTS idx_win_prob_game ON win_prob(game_id);
`)

export default db
