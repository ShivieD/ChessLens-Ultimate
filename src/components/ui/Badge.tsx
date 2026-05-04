import type { GameResult, MoveClassification } from '../../types'

export function ResultBadge({ result }: { result: GameResult }) {
  return <span className={`result-badge ${result}`}>{result.charAt(0).toUpperCase() + result.slice(1)}</span>
}

export function ClassBadge({ classification }: { classification: MoveClassification }) {
  return <span className={`cls-badge ${classification}`}>{classification}</span>
}
