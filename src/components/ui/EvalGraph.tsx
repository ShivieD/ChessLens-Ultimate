import { useMemo } from 'react'
import type { GameMove } from '../../types'

interface Props {
  moves: GameMove[]
  activeIndex?: number
  onMoveClick?: (index: number) => void
  height?: number
}

export function EvalGraph({ moves, activeIndex, onMoveClick, height = 120 }: Props) {
  const width = 600
  const padding = { top: 10, bottom: 20, left: 30, right: 10 }
  const chartW = width - padding.left - padding.right
  const chartH = height - padding.top - padding.bottom

  const data = useMemo(() => {
    const maxAbs = Math.max(3, ...moves.map(m => Math.min(Math.abs(m.eval), 5)))
    return moves.map((m, i) => {
      const clampedEval = Math.max(-maxAbs, Math.min(maxAbs, m.eval))
      const x = padding.left + (i / Math.max(1, moves.length - 1)) * chartW
      const y = padding.top + ((maxAbs - clampedEval) / (2 * maxAbs)) * chartH
      return { x, y, eval: m.eval, index: i, classification: m.classification }
    })
  }, [moves, chartW, chartH])

  const midY = padding.top + chartH / 2

  // Build path
  const pathD = data.length > 0
    ? `M${data[0].x},${midY} ` + data.map(d => `L${d.x},${d.y}`).join(' ') + ` L${data[data.length - 1].x},${midY} Z`
    : ''

  const lineD = data.length > 0
    ? `M${data[0].x},${data[0].y} ` + data.slice(1).map(d => `L${d.x},${d.y}`).join(' ')
    : ''

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      style={{ height }}
    >
      {/* Zero line */}
      <line x1={padding.left} y1={midY} x2={width - padding.right} y2={midY} stroke="rgba(0,0,0,0.1)" strokeWidth="1" strokeDasharray="4,4" />

      {/* Labels */}
      <text x={padding.left - 4} y={padding.top + 8} textAnchor="end" fontSize="9" fontFamily="'JetBrains Mono', monospace" fill="#8a857f">+</text>
      <text x={padding.left - 4} y={padding.top + chartH - 2} textAnchor="end" fontSize="9" fontFamily="'JetBrains Mono', monospace" fill="#8a857f">-</text>

      {/* Fill area */}
      {data.map((d, i) => {
        if (i === 0) return null
        const prev = data[i - 1]
        const aboveMid = d.y < midY
        return (
          <path
            key={`fill-${i}`}
            d={`M${prev.x},${midY} L${prev.x},${prev.y} L${d.x},${d.y} L${d.x},${midY} Z`}
            fill={aboveMid ? 'rgba(45,158,107,0.15)' : 'rgba(201,76,76,0.15)'}
          />
        )
      })}

      {/* Line */}
      <path d={lineD} fill="none" stroke="#4a4642" strokeWidth="1.5" />

      {/* Blunder/mistake markers */}
      {data.filter(d => ['blunder', 'mistake'].includes(d.classification)).map(d => (
        <circle
          key={`marker-${d.index}`}
          cx={d.x} cy={d.y} r="3.5"
          fill={d.classification === 'blunder' ? '#c94c4c' : '#c49a20'}
          stroke="white" strokeWidth="1"
        />
      ))}

      {/* Active indicator */}
      {activeIndex !== undefined && data[activeIndex] && (
        <>
          <line
            x1={data[activeIndex].x} y1={padding.top}
            x2={data[activeIndex].x} y2={padding.top + chartH}
            stroke="#e8734a" strokeWidth="1.5" opacity="0.6"
          />
          <circle
            cx={data[activeIndex].x} cy={data[activeIndex].y} r="4"
            fill="#e8734a" stroke="white" strokeWidth="1.5"
          />
        </>
      )}

      {/* Click targets */}
      {data.map(d => (
        <rect
          key={`click-${d.index}`}
          x={d.x - chartW / moves.length / 2}
          y={padding.top}
          width={chartW / moves.length}
          height={chartH}
          fill="transparent"
          className="cursor-pointer"
          onClick={() => onMoveClick?.(d.index)}
        />
      ))}

      {/* Move numbers along bottom */}
      {data.filter((_, i) => i % 10 === 0).map(d => (
        <text
          key={`num-${d.index}`}
          x={d.x} y={height - 4}
          textAnchor="middle" fontSize="8"
          fontFamily="'JetBrains Mono', monospace" fill="#c0bbb5"
        >
          {Math.floor(d.index / 2) + 1}
        </text>
      ))}
    </svg>
  )
}
