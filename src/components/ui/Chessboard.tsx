import { useMemo } from 'react'

const UNICODE: Record<string, string> = {
  K: '\u2654', Q: '\u2655', R: '\u2656', B: '\u2657', N: '\u2658', P: '\u2659',
  k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F',
}
const FILES = 'abcdefgh'
const LIGHT = '#eeeed2'
const DARK = '#769656'
const HIGHLIGHT_LIGHT = '#f6f680'
const HIGHLIGHT_DARK = '#bbcc44'
const ARROW_FROM_LIGHT = '#f6f680'
const ARROW_FROM_DARK = '#bbcc44'
const ARROW_TO_LIGHT = '#f5a050'
const ARROW_TO_DARK = '#d48030'

interface Props {
  fen?: string
  size?: number
  highlightFrom?: [number, number]
  highlightTo?: [number, number]
  flipped?: boolean
  interactive?: boolean
}

function parseFen(fen: string): string[][] {
  const ranks = fen.split(' ')[0].split('/')
  return ranks.map(rank => {
    const row: string[] = []
    for (const c of rank) {
      if (/\d/.test(c)) {
        for (let i = 0; i < parseInt(c); i++) row.push('')
      } else {
        row.push(c)
      }
    }
    return row
  })
}

export function Chessboard({ fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', size = 290, highlightFrom, highlightTo, flipped = false }: Props) {
  const board = useMemo(() => parseFen(fen), [fen])
  const sq = size / 8

  const getDisplayCoords = (r: number, c: number): [number, number] => {
    if (flipped) return [7 - r, 7 - c]
    return [r, c]
  }

  const elements: JSX.Element[] = []

  for (let displayR = 0; displayR < 8; displayR++) {
    for (let displayC = 0; displayC < 8; displayC++) {
      const [boardR, boardC] = flipped ? [7 - displayR, 7 - displayC] : [displayR, displayC]
      const isLight = (displayR + displayC) % 2 === 0
      const x = displayC * sq
      const y = displayR * sq

      let fill = isLight ? LIGHT : DARK

      if (highlightFrom && highlightFrom[0] === boardR && highlightFrom[1] === boardC) {
        fill = isLight ? ARROW_FROM_LIGHT : ARROW_FROM_DARK
      }
      if (highlightTo && highlightTo[0] === boardR && highlightTo[1] === boardC) {
        fill = isLight ? ARROW_TO_LIGHT : ARROW_TO_DARK
      }

      elements.push(
        <rect key={`sq-${displayR}-${displayC}`} x={x} y={y} width={sq} height={sq} fill={fill} />
      )

      const piece = board[boardR]?.[boardC]
      if (piece) {
        const isWhitePiece = piece === piece.toUpperCase()
        elements.push(
          <text
            key={`pc-${displayR}-${displayC}`}
            x={x + sq / 2}
            y={y + sq / 2 + 1.5}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={sq * 0.72}
            fill={isWhitePiece ? '#f2ede8' : '#1a1c23'}
            stroke={isWhitePiece ? '#706858' : '#c4bcb4'}
            strokeWidth="0.5"
            paintOrder="stroke"
            style={{ userSelect: 'none' }}
          >
            {UNICODE[piece] || piece}
          </text>
        )
      }

      // File labels on bottom rank
      if (displayR === 7) {
        elements.push(
          <text
            key={`file-${displayC}`}
            x={x + sq - 2}
            y={y + sq - 3}
            textAnchor="end"
            fontSize={sq * 0.2}
            fill={isLight ? DARK : LIGHT}
            fontFamily="'JetBrains Mono', monospace"
            fontWeight="600"
            style={{ userSelect: 'none' }}
          >
            {FILES[flipped ? 7 - displayC : displayC]}
          </text>
        )
      }

      // Rank labels on left column
      if (displayC === 0) {
        elements.push(
          <text
            key={`rank-${displayR}`}
            x={x + 2.5}
            y={y + sq * 0.26}
            textAnchor="start"
            fontSize={sq * 0.2}
            fill={isLight ? DARK : LIGHT}
            fontFamily="'JetBrains Mono', monospace"
            fontWeight="600"
            style={{ userSelect: 'none' }}
          >
            {flipped ? displayR + 1 : 8 - displayR}
          </text>
        )
      }
    }
  }

  // Arrow
  if (highlightFrom && highlightTo) {
    const fromDisplay = flipped ? [7 - highlightFrom[0], 7 - highlightFrom[1]] : highlightFrom
    const toDisplay = flipped ? [7 - highlightTo[0], 7 - highlightTo[1]] : highlightTo

    const fx = fromDisplay[1] * sq + sq / 2
    const fy = fromDisplay[0] * sq + sq / 2
    const tx = toDisplay[1] * sq + sq / 2
    const ty = toDisplay[0] * sq + sq / 2
    const dx = tx - fx, dy = ty - fy
    const len = Math.sqrt(dx * dx + dy * dy)
    const nx = dx / len, ny = dy / len
    const px = -ny, py = nx
    const bodyW = 3.5, headW = 10, headL = 14
    const sx = fx + nx * sq * 0.2, sy = fy + ny * sq * 0.2
    const neckX = tx - nx * headL, neckY = ty - ny * headL
    const tipX = tx - nx * sq * 0.1, tipY = ty - ny * sq * 0.1

    elements.push(
      <path
        key="arrow"
        d={`M${sx + px * bodyW},${sy + py * bodyW} L${neckX + px * bodyW},${neckY + py * bodyW} L${neckX + px * headW},${neckY + py * headW} L${tipX},${tipY} L${neckX - px * headW},${neckY - py * headW} L${neckX - px * bodyW},${neckY - py * bodyW} L${sx - px * bodyW},${sy - py * bodyW} Z`}
        fill="#e8734a"
        opacity="0.85"
      />
    )
  }

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', borderRadius: '6px', overflow: 'hidden' }}>
      {elements}
    </svg>
  )
}
