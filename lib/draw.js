// Sealed Santa — the draw engine.
// Pure functions, no I/O. Everything the server decides about who gives to whom lives here.
//
// ids:        array of participant ids (strings)
// excluded:   Set of "a>b" strings meaning a may NOT give to b (exclusions are stored both ways
//             for couples, one way for "never again"-style rules)
// assignment: Map giver -> receiver

import { randomInt } from 'node:crypto'

export const key = (a, b) => `${a}>${b}`

export function allowed(a, b, excluded) {
  return a !== b && !excluded.has(key(a, b))
}

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Try to find one big gift loop (A→B→C→…→A). A single loop is what makes a late dropout
// cheap to repair: the person who drew the dropout simply inherits the dropout's recipient.
function findCycle(ids, excluded, budget = 200000) {
  const n = ids.length
  if (n < 2) return null
  const start = ids[randomInt(n)]
  const path = [start]
  const used = new Set([start])
  let steps = 0
  const dfs = () => {
    if (++steps > budget) return false
    const cur = path[path.length - 1]
    if (path.length === n) return allowed(cur, start, excluded)
    for (const next of shuffle(ids)) {
      if (used.has(next) || !allowed(cur, next, excluded)) continue
      used.add(next); path.push(next)
      if (dfs()) return true
      used.delete(next); path.pop()
    }
    return false
  }
  if (!dfs()) return null
  const m = new Map()
  for (let i = 0; i < n; i++) m.set(path[i], path[(i + 1) % n])
  return m
}

// Maximum bipartite matching (Kuhn) over a random order. Used as the fallback when no single
// loop exists, and to explain *why* a draw is impossible when no perfect matching exists.
function maxMatching(ids, excluded) {
  const matchOfReceiver = new Map() // receiver -> giver
  const order = shuffle(ids)
  const tryKuhn = (g, seen) => {
    for (const r of shuffle(ids)) {
      if (!allowed(g, r, excluded) || seen.has(r)) continue
      seen.add(r)
      if (!matchOfReceiver.has(r) || tryKuhn(matchOfReceiver.get(r), seen)) {
        matchOfReceiver.set(r, g)
        return true
      }
    }
    return false
  }
  for (const g of order) tryKuhn(g, new Set())
  const m = new Map()
  for (const [r, g] of matchOfReceiver) m.set(g, r)
  return m
}

// Hall's theorem witness: a group of givers who, between them, are allowed to give to fewer
// people than there are of them. That is the human-readable reason a draw is impossible.
function hallWitness(ids, excluded, matching) {
  const unmatched = ids.find((g) => !matching.has(g))
  const giverOf = new Map([...matching].map(([g, r]) => [r, g]))
  const S = new Set([unmatched])
  const N = new Set()
  const queue = [unmatched]
  while (queue.length) {
    const g = queue.shift()
    for (const r of ids) {
      if (!allowed(g, r, excluded) || N.has(r)) continue
      N.add(r)
      const g2 = giverOf.get(r)
      if (g2 && !S.has(g2)) { S.add(g2); queue.push(g2) }
    }
  }
  return { givers: [...S], canOnlyGiveTo: [...N] }
}

export function draw(ids, excluded) {
  if (ids.length < 3) return { ok: false, reason: 'too_few', witness: null }
  const cycle = findCycle(ids, excluded)
  if (cycle) return { ok: true, assignment: cycle, shape: 'loop' }
  const m = maxMatching(ids, excluded)
  if (m.size === ids.length) return { ok: true, assignment: m, shape: 'matching' }
  return { ok: false, reason: 'impossible', witness: hallWitness(ids, excluded, m) }
}

export function isValid(assignment, ids, excluded) {
  if (assignment.size !== ids.length) return false
  const receivers = new Set()
  for (const g of ids) {
    const r = assignment.get(g)
    if (!r || !ids.includes(r) || !allowed(g, r, excluded) || receivers.has(r)) return false
    receivers.add(r)
  }
  return true
}

// Someone drops out after the draw. Find the repair that changes the FEWEST envelopes, so that
// the fewest people learn anything. Returns { assignment, changed: [giverIds whose recipient changed] }.
export function removePerson(assignment, gone, excluded) {
  const ids = [...assignment.keys()].filter((x) => x !== gone)
  const giver = [...assignment].find(([, r]) => r === gone)?.[0]
  const orphan = assignment.get(gone) // the person who was going to receive from `gone`
  const next = new Map(assignment)
  next.delete(gone)

  // 1. Splice: giver inherits the orphan. One envelope changes.
  if (giver && orphan && allowed(giver, orphan, excluded)) {
    next.set(giver, orphan)
    return { assignment: next, changed: [giver], strategy: 'splice' }
  }

  // 2. Swap: giver takes someone else's recipient x, and that someone (h) takes the orphan.
  //    Two envelopes change.
  for (const h of shuffle(ids)) {
    if (h === giver) continue
    const x = next.get(h)
    if (allowed(giver, x, excluded) && allowed(h, orphan, excluded)) {
      next.set(giver, x)
      next.set(h, orphan)
      return { assignment: next, changed: [giver, h], strategy: 'swap' }
    }
  }

  // 3. Last resort: redraw everyone.
  const res = draw(ids, excluded)
  if (!res.ok) return { assignment: null, changed: [], strategy: 'impossible', witness: res.witness }
  const changed = ids.filter((g) => res.assignment.get(g) !== assignment.get(g))
  return { assignment: res.assignment, changed, strategy: 'redraw' }
}

// A late RSVP after the draw. Slot them into the loop between some giver g and their recipient r:
// g → new → r. Only g's envelope changes (and the newcomer gets a fresh one).
export function addPerson(assignment, fresh, excluded) {
  const next = new Map(assignment)
  for (const [g, r] of shuffle([...assignment])) {
    if (allowed(g, fresh, excluded) && allowed(fresh, r, excluded)) {
      next.set(g, fresh)
      next.set(fresh, r)
      return { assignment: next, changed: [g], strategy: 'insert' }
    }
  }
  const ids = [...assignment.keys(), fresh]
  const res = draw(ids, excluded)
  if (!res.ok) return { assignment: null, changed: [], strategy: 'impossible', witness: res.witness }
  const changed = [...assignment.keys()].filter((g) => res.assignment.get(g) !== assignment.get(g))
  return { assignment: res.assignment, changed, strategy: 'redraw' }
}
