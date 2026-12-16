import project from '../data/balance.json'

// Flat, stable field keys keep patches small and leave all unedited defaults in code.
export const fields = new Map()
let overrides = project
if (import.meta.env.DEV && typeof window !== 'undefined' && location.search.includes('studioPreview=1')) {
  try { overrides = JSON.parse(sessionStorage.getItem('studio:preview')) || project } catch { /* use project */ }
}

export function tune(group, id, path, initial, rules = {}) {
  const key = `${group}/${id}/${path}`
  if (import.meta.env.DEV && !fields.has(key)) fields.set(key, { key, group, id, path, initial, ...rules })
  return Object.hasOwn(overrides, key) ? overrides[key] : initial
}

export function tuneRows(group, rows, paths) {
  for (const [id, row] of Object.entries(rows)) {
    for (const [path, rules] of Object.entries(paths)) {
      const keys = path.split('.')
      const field = keys.pop()
      const parent = keys.reduce((o,k) => o?.[k], row)
      if (parent && ['string','number'].includes(typeof parent[field])) {
        parent[field] = tune(group, row.id ?? row.key ?? id, path, parent[field], rules)
      }
    }
  }
}

export function tuneNumbers(group, id, row, rules = {}, prefix = '') {
  for (const [k, value] of Object.entries(row)) {
    const path = prefix + k
    if (typeof value === 'number') row[k] = tune(group, id, path, value, rules[k] ?? {integer:Number.isInteger(value)})
    else if (value && typeof value === 'object') tuneNumbers(group, id, value, rules, path + '.')
  }
}
