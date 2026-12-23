// One-to-one matching: most matches first, then least total error.
export function match(reference, predicted, toleranceMs) {
  const r = reference.toSorted((a, b) => a - b), p = predicted.toSorted((a, b) => a - b)
  const better = (a, b) => a.n > b.n || (a.n === b.n && a.error <= b.error) ? a : b
  let row = Array(p.length + 1).fill({n: 0, error: 0, prev: null})
  for (const start of r) {
    const next = [row[0]]
    for (let j = 1; j <= p.length; j++) {
      let best = better(row[j], next[j - 1])
      const error = Math.abs(start - p[j - 1])
      if (error <= toleranceMs) best = better(best, {n: row[j - 1].n + 1, error: row[j - 1].error + error, last: error, prev: row[j - 1]})
      next.push(best)
    }
    row = next
  }
  const errors = []
  for (let cell = row[p.length]; cell; cell = cell.prev) if (cell.last !== undefined) errors.push(cell.last)
  return {matched: row[p.length].n, reference: r.length, predicted: p.length, errors}
}

export function summarize(results) {
  const sum = key => results.reduce((n, r) => n + r[key], 0)
  const matched = sum('matched'), reference = sum('reference'), predicted = sum('predicted')
  const errors = results.flatMap(r => r.errors).sort((a, b) => a - b)
  const quantile = q => errors.length ? errors[Math.min(errors.length - 1, Math.ceil(q * errors.length) - 1)] / 1000 : null
  return {
    matched, reference, predicted,
    precision: predicted ? matched / predicted : null, recall: reference ? matched / reference : null,
    f1: reference + predicted ? 2 * matched / (reference + predicted) : null,
    medianErrorSec: quantile(0.5), p90ErrorSec: quantile(0.9),
    bothEmpty: results.filter(r => !r.reference && !r.predicted).length,
  }
}

// Episodes of one show, and reposts of one recording, must share a split.
export function checkSplits(episodes) {
  const seen = new Map(), problems = []
  for (const e of episodes) for (const key of ['id:' + e.id, 'group:' + e.group]) {
    if (key.startsWith('id:') && seen.has(key)) problems.push('Repeated ' + key)
    if (seen.has(key) && seen.get(key) !== e.split) problems.push(key + ' is in both splits')
    seen.set(key, e.split)
  }
  return problems
}
