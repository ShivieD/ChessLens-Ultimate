import type { GameData, KeyMoment, CoachNote, MoveClassification } from '../types'
import { parsePgn, generateAnalysis } from '../engine/chess-logic'

// Full PGNs for each game — chess.js will parse these into real FEN positions
const PGNS = {
  'game-1': '1. Nf3 d5 2. g3 Nf6 3. Bg2 c6 4. O-O Bg4 5. b3 e6 6. Bb2 Nbd7 7. d4 Bd6 8. c4 O-O 9. Nbd2 Re8 10. Rc1 Bh5 11. e3 Qe7 12. Qc2 a5 13. a3',
  'game-2': '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be2 e5 7. Nb3 Be7 8. O-O O-O 9. Be3 Be6 10. f4 exf4 11. Bxf4 Nc6 12. Kh1 Rc8 13. Qd2 Nb4 14. a3 Nc6 15. Rad1 Qb6 16. Nd4 Nxd4 17. Qxd4',
  'game-3': '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7 7. Rc1 c6 8. Bd3 dxc4 9. Bxc4 Nd5 10. Bxe7 Qxe7 11. O-O Nxc3 12. Rxc3 e5 13. Bb3 exd4 14. Nxd4 Nf6 15. Qf3 Bd7 16. Rfc1 Rac8 17. h3 Rfd8 18. Nf5 Bxf5 19. Qxf5 Qe5 20. Qxe5',
  'game-4': '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 d5 9. exd5 Nxd5 10. Qb3 Nce7 11. O-O O-O',
  'game-5': '1. e4 e6 2. d4 d5 3. Nc3 Bb4 4. e5 c5 5. a3 Bxc3+ 6. bxc3 Ne7 7. Qg4 Qc7 8. Qxg7 Rg8 9. Qxh7 cxd4 10. Ne2 Nbc6 11. f4 dxc3 12. Qd3 Bd7 13. Nxc3 a6 14. Rb1 O-O-O',
}

// Classification overrides for specific moves to make analysis feel realistic
const OVERRIDES: Record<string, Record<number, { cls: MoveClassification; tip?: string; bestMove?: string; bestEval?: number }>> = {
  'game-1': {
    0: { cls: 'best', tip: "Nf3 is a flexible first move — keeps options open for Reti, King's Indian Attack, or transpositions." },
    6: { cls: 'best' },
    9: { cls: 'inaccuracy', tip: 'Rc1 is slow here. Qc2 or e4 would have been more active.', bestMove: 'Qc2', bestEval: 0.4 },
    14: { cls: 'best' },
    18: { cls: 'inaccuracy', tip: 'Nbd2 is passive. cxd5 opens the position favorably.', bestMove: 'cxd5', bestEval: 0.55 },
    22: { cls: 'best' },
    24: { cls: 'best' },
  },
  'game-2': {
    0: { cls: 'best' },
    2: { cls: 'best' },
    4: { cls: 'good' },
    10: { cls: 'best' },
    18: { cls: 'mistake', tip: 'exf4 gives up central tension. Maintaining with Qc7 was stronger.', bestMove: 'Qc7', bestEval: -0.3 },
    22: { cls: 'brilliant', tip: 'Rc8! A strong prophylactic move, securing the c-file.', bestMove: 'Rc8' },
    26: { cls: 'mistake', tip: 'Nb4 overextends the knight. Nd7 would have maintained solid structure.', bestMove: 'Nd7', bestEval: 0.1 },
    32: { cls: 'blunder', tip: 'Nxd4 drops the exchange! Qc7 was necessary to hold the position.', bestMove: 'Qc7', bestEval: -1.5 },
  },
  'game-3': {
    4: { cls: 'best' },
    10: { cls: 'best' },
    16: { cls: 'best' },
    22: { cls: 'brilliant', tip: 'exd4! opens the position perfectly when you have the better developed pieces.' },
    28: { cls: 'best' },
    34: { cls: 'best' },
    38: { cls: 'best' },
  },
  'game-4': {
    0: { cls: 'best' },
    4: { cls: 'best' },
    6: { cls: 'best' },
    12: { cls: 'inaccuracy', tip: 'cxd4 allows White good central control. Better was Bb6.', bestMove: 'Bb6', bestEval: 0.2 },
    14: { cls: 'best' },
    18: { cls: 'best' },
    20: { cls: 'best' },
  },
  'game-5': {
    6: { cls: 'best' },
    8: { cls: 'mistake', tip: 'Bxc3+ trades the bishop pair too early. Qa5 maintains pressure.', bestMove: 'Qa5', bestEval: -0.1 },
    12: { cls: 'inaccuracy', tip: 'Qc7 is passive. Ne7 with plans of Ng6 is more dynamic.', bestMove: 'Ne7', bestEval: -0.2 },
    20: { cls: 'blunder', tip: 'dxc3 leaves the king too exposed. Nf5 was needed to block the diagonal.', bestMove: 'Nf5', bestEval: -1.8 },
  },
}

function buildGame(
  id: string,
  meta: Omit<GameData, 'id' | 'moves' | 'totalMoves' | 'winProb' | 'keyMoments' | 'coachNotes' | 'summary' | 'pgn'>,
  pgn: string,
  seed: number,
  winProb: [number, number][],
  keyMoments: KeyMoment[],
  coachNotes: CoachNote[],
  summary: string,
): GameData {
  const { moves: rawMoves } = parsePgn(pgn)
  const moves = generateAnalysis(rawMoves, seed, OVERRIDES[id])

  // Pad win probability to match move count if needed
  while (winProb.length < moves.length) {
    const last = winProb[winProb.length - 1] || [50, 50]
    winProb.push(last)
  }

  return {
    id,
    ...meta,
    pgn,
    moves,
    totalMoves: Math.ceil(moves.length / 2),
    winProb: winProb.slice(0, Math.ceil(moves.length / 2)),
    keyMoments,
    coachNotes,
    summary,
  }
}

export const MOCK_GAMES: GameData[] = [
  buildGame(
    'game-1',
    {
      opponent: 'garvtyagi88262',
      date: '2 May 2026',
      time: '2:00 PM',
      result: 'win',
      opening: 'Reti Opening',
      variant: 'Queenside Fianchetto',
      duration: '45 min',
      accuracy: 82,
      opponentAccuracy: 71,
      platform: 'chess.com',
    },
    PGNS['game-1'],
    1,
    [[52,48],[53,47],[53,47],[57,43],[57,43],[54,46],[55,45],[62,38],[65,35],[60,40],[72,28],[85,15],[94,6]],
    [
      { moveNumber: 3, san: 'Bg2', description: 'Fianchetto establishes long diagonal control.', videoTimestamp: 95, classification: 'best', side: 'user' },
      { moveNumber: 5, san: 'b3', description: 'Preparing Bb2 — textbook Reti setup.', videoTimestamp: 165, classification: 'best', side: 'user' },
      { moveNumber: 10, san: 'Rc1', description: 'Slightly slow — Qc2 or e4 was more active.', videoTimestamp: 310, classification: 'inaccuracy', side: 'user' },
      { moveNumber: 12, san: 'Qc2', description: 'Centralizing the queen and eyeing the kingside.', videoTimestamp: 400, classification: 'best', side: 'user' },
    ],
    [
      { text: '<strong>Reti repertoire developing well</strong> — hypermodern setup executed comfortably. Control center with pieces, not pawns.', isWarning: false },
      { text: '<strong>Rook activation after castling</strong> — Rfe1 or Rfd1 should be automatic. Connect before the queen.', isWarning: true },
      { text: '<strong>Eliminate waiting moves</strong> — Rc1 was slightly slow. Every move must activate or threaten.', isWarning: true },
      { text: '<strong>Queenside pressure is strong</strong> — good understanding of the Reti plans with b3 + Bb2.', isWarning: false },
    ],
    'Shivani opened with the Reti, establishing a queenside fianchetto with <strong>Bg2</strong> and <strong>Bb2</strong>. The setup was clean, maintaining flexible pawn structures. A slightly slow <strong>Rc1</strong> was the main imprecision — <strong>Qc2</strong> would have been more active. Overall a well-played opening with 82% accuracy.',
  ),
  buildGame(
    'game-2',
    {
      opponent: 'magnus_fan_2024',
      date: '30 Apr 2026',
      time: '7:30 PM',
      result: 'loss',
      opening: 'Sicilian Defense',
      variant: 'Najdorf Variation',
      duration: '28 min',
      accuracy: 74,
      opponentAccuracy: 86,
      platform: 'chess.com',
    },
    PGNS['game-2'],
    2,
    [[50,50],[52,48],[51,49],[48,52],[47,53],[45,55],[42,58],[40,60],[38,62],[36,64],[30,70],[28,72],[32,68],[30,70],[25,75],[20,80],[15,85]],
    [
      { moveNumber: 10, san: 'exf4', description: 'Gives up central tension too early.', videoTimestamp: 280, classification: 'mistake', side: 'user' },
      { moveNumber: 12, san: 'Rc8', description: 'Strong prophylactic move, controlling the c-file.', videoTimestamp: 340, classification: 'brilliant', side: 'user' },
      { moveNumber: 17, san: 'Nxd4', description: 'Drops the exchange. Qc7 was necessary.', videoTimestamp: 520, classification: 'blunder', side: 'user' },
    ],
    [
      { text: '<strong>Najdorf theory is solid through move 8</strong> — preparation is good up to the middlegame.', isWarning: false },
      { text: '<strong>Maintain central tension</strong> — taking on f4 released the pressure too early. Keep pawns flexible.', isWarning: true },
      { text: '<strong>Calculate exchanges carefully</strong> — the Nxd4 capture lost material. Always check what recaptures are available.', isWarning: true },
    ],
    'A sharp Najdorf that went wrong in the middlegame. The opening was solid through move 8, but <strong>exf4</strong> released central tension too early. A bright spot was <strong>Rc8</strong> — excellent prophylactic play. The game ended when <strong>Nxd4</strong> dropped the exchange.',
  ),
  buildGame(
    'game-3',
    {
      opponent: 'chessmaster99',
      date: '28 Apr 2026',
      time: '11:15 AM',
      result: 'win',
      opening: "Queen's Gambit",
      variant: 'Declined',
      duration: '52 min',
      accuracy: 79,
      opponentAccuracy: 72,
      platform: 'lichess',
    },
    PGNS['game-3'],
    3,
    [[50,50],[52,48],[52,48],[55,45],[54,46],[56,44],[58,42],[55,45],[57,43],[60,40],[62,38],[58,42],[60,40],[65,35],[68,32],[66,34],[70,30],[72,28],[78,22],[80,20]],
    [
      { moveNumber: 12, san: 'exd4', description: 'Opens the position at the perfect moment.', videoTimestamp: 380, classification: 'brilliant', side: 'user' },
      { moveNumber: 19, san: 'Qxf5', description: 'Wins a pawn cleanly with the queen.', videoTimestamp: 680, classification: 'best', side: 'user' },
    ],
    [
      { text: "<strong>QGD setup was textbook</strong> — piece coordination through the opening was excellent.", isWarning: false },
      { text: '<strong>Timing of central breaks</strong> — exd4 was perfectly timed. Keep practicing this pattern.', isWarning: false },
      { text: '<strong>Endgame technique</strong> — convert faster when up material. Avoid unnecessary moves.', isWarning: true },
    ],
    "A well-played Queen's Gambit Declined. Patient maneuvering with <strong>Nc3</strong>, <strong>Bg5</strong>, and <strong>Bd3</strong> gave a stable position. The key break <strong>exd4</strong> opened the position at the right moment, leading to a winning endgame.",
  ),
  buildGame(
    'game-4',
    {
      opponent: 'rookie_knight',
      date: '25 Apr 2026',
      time: '4:00 PM',
      result: 'win',
      opening: 'Italian Game',
      variant: 'Giuoco Piano',
      duration: '18 min',
      accuracy: 85,
      opponentAccuracy: 64,
      platform: 'chess.com',
    },
    PGNS['game-4'],
    4,
    [[50,50],[52,48],[54,46],[56,44],[55,45],[58,42],[60,40],[62,38],[65,35],[68,32],[70,30]],
    [
      { moveNumber: 3, san: 'Bc4', description: 'Classic Italian development — targets f7.', videoTimestamp: 80, classification: 'best', side: 'user' },
      { moveNumber: 5, san: 'd4', description: 'Central pawn break at the right moment.', videoTimestamp: 160, classification: 'best', side: 'user' },
      { moveNumber: 10, san: 'Qb3', description: 'Queen puts pressure on b7 and d5.', videoTimestamp: 320, classification: 'best', side: 'user' },
    ],
    [
      { text: '<strong>Italian Game execution was precise</strong> — Bc4, d4, and Qb3 are all thematic.', isWarning: false },
      { text: '<strong>Good use of piece activity</strong> — developed all pieces before launching the attack.', isWarning: false },
    ],
    "A dominant Italian Game. <strong>Bc4</strong> and <strong>d4</strong> established strong central control. <strong>Qb3</strong> created dual threats on b7 and d5. The opponent's pieces never found active squares, and the game was won convincingly.",
  ),
  buildGame(
    'game-5',
    {
      opponent: 'dark_bishop_42',
      date: '22 Apr 2026',
      time: '9:45 PM',
      result: 'loss',
      opening: 'French Defense',
      variant: 'Winawer Variation',
      duration: '35 min',
      accuracy: 68,
      opponentAccuracy: 81,
      platform: 'lichess',
    },
    PGNS['game-5'],
    5,
    [[50,50],[48,52],[46,54],[44,56],[42,58],[38,62],[35,65],[30,70],[28,72],[25,75],[22,78],[20,80],[18,82],[15,85]],
    [
      { moveNumber: 5, san: 'Bxc3+', description: "Trades the bishop pair too early. Qa5 maintains pressure.", videoTimestamp: 160, classification: 'mistake', side: 'user' },
      { moveNumber: 11, san: 'dxc3', description: 'Opens the position when the king is still in the center.', videoTimestamp: 380, classification: 'blunder', side: 'user' },
    ],
    [
      { text: '<strong>French Winawer theory is fine</strong> — the opening moves were all book.', isWarning: false },
      { text: '<strong>Preserve the bishop pair</strong> — Bxc3+ was premature. Keep the dark-squared bishop for longer.', isWarning: true },
      { text: '<strong>King safety first</strong> — opening the position with the king in the center is dangerous. Castle before creating tension.', isWarning: true },
    ],
    'A French Winawer that went wrong after <strong>Bxc3+</strong> traded the bishop pair too early. The critical error was <strong>dxc3</strong> which opened lines while the king was still uncastled. The opponent punished with precise attacking play.',
  ),
]

export function getGameById(id: string): GameData | undefined {
  return MOCK_GAMES.find(g => g.id === id)
}

export function getStats() {
  const total = MOCK_GAMES.length
  const wins = MOCK_GAMES.filter(g => g.result === 'win').length
  const winRate = Math.round((wins / total) * 100)
  const avgAccuracy = Math.round(MOCK_GAMES.reduce((s, g) => s + g.accuracy, 0) / total)
  const avgMoves = Math.round(MOCK_GAMES.reduce((s, g) => s + g.totalMoves, 0) / total)
  return { total, wins, winRate, avgAccuracy, avgMoves }
}
