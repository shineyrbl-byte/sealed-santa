// Organiser API. Holds the organiser token. Deliberately never returns assignments:
// the organiser can run the whole exchange without ever learning who drew whom.
import { q, tx, id, token } from '../lib/db.js'
import { body, send, clean, handler, fail } from '../lib/http.js'
import { draw, removePerson, addPerson, key } from '../lib/draw.js'

const now = () => Date.now()

async function loadGroup(k) {
  if (!k) fail(400, 'Missing organiser key')
  const [g] = await q('SELECT * FROM groups WHERE org_token = ?', [k])
  if (!g) fail(404, 'No exchange found for this link')
  return g
}

async function active(groupId) {
  return q("SELECT id, name FROM people WHERE group_id = ? AND status = 'in' ORDER BY created_at, name", [groupId])
}

async function exclusionSet(groupId) {
  const rows = await q('SELECT a, b FROM exclusions WHERE group_id = ?', [groupId])
  return new Set(rows.map((r) => key(r.a, r.b)))
}

async function currentAssignment(groupId) {
  const rows = await q('SELECT giver, receiver FROM assignments WHERE group_id = ?', [groupId])
  return new Map(rows.map((r) => [r.giver, r.receiver]))
}

function explain(witness, names) {
  const n = (ids) => ids.map((x) => names.get(x)).join(', ')
  if (!witness) return 'You need at least 3 people for a draw.'
  if (witness.canOnlyGiveTo.length === 0)
    return `${n(witness.givers)} can't give to anyone with the current rules. Remove an off-limits pair.`
  return `${n(witness.givers)} (${witness.givers.length} people) can only give to ${n(witness.canOnlyGiveTo)} between them (${witness.canOnlyGiveTo.length}), so someone would be left without a recipient. Remove one of their off-limits pairs.`
}

function saveAssignmentStmts(groupId, assignment) {
  return [
    { sql: 'DELETE FROM assignments WHERE group_id = ?', args: [groupId] },
    ...[...assignment].map(([g, r]) => ({
      sql: 'INSERT INTO assignments (group_id, giver, receiver) VALUES (?, ?, ?)',
      args: [groupId, g, r],
    })),
  ]
}

const logStmt = (groupId, text) => ({ sql: 'INSERT INTO log (group_id, ts, text) VALUES (?, ?, ?)', args: [groupId, now(), text] })
const resealStmts = (changed) =>
  changed.map((p) => ({ sql: 'UPDATE people SET resealed_at = ? WHERE id = ?', args: [now(), p] }))
const env = (n) => (n === 1 ? '1 envelope was' : `${n} envelopes were`)

async function view(g) {
  const people = await q(
    `SELECT id, name, city, invite_token, secret_token IS NOT NULL AS claimed, length(wishlist) > 0 AS has_wishlist, status
       FROM people WHERE group_id = ? ORDER BY created_at, name`,
    [g.id]
  )
  const ex = await q('SELECT a, b FROM exclusions WHERE group_id = ?', [g.id])
  const log = await q('SELECT ts, text FROM log WHERE group_id = ? ORDER BY ts DESC LIMIT 30', [g.id])
  // collapse mutual exclusions into pairs for display
  const seen = new Set()
  const pairs = []
  for (const { a, b } of ex) {
    if (seen.has(key(a, b))) continue
    const mutual = ex.some((e) => e.a === b && e.b === a)
    seen.add(key(a, b)); if (mutual) seen.add(key(b, a))
    pairs.push({ a, b, mutual })
  }
  return {
    group: { name: g.name, budget: g.budget, currency: g.currency, date: g.exchange_date, status: g.status },
    people: people.map((p) => ({
      id: p.id, name: p.name, city: p.city, status: p.status,
      claimed: !!p.claimed, hasWishlist: !!p.has_wishlist,
      // the invite works once; after the person claims it, it is dead (see api/me.js)
      invite: p.claimed ? null : p.invite_token,
    })),
    exclusions: pairs,
    log,
  }
}

export default handler(async (req, res) => {
  if (req.method === 'GET') {
    const g = await loadGroup(new URL(req.url, 'http://x').searchParams.get('k'))
    return send(res, 200, await view(g))
  }
  const b = await body(req)

  if (b.action === 'create') {
    const name = clean(b.name, 60) || 'Secret Santa'
    const budget = Math.max(1, Math.min(1000000, parseInt(b.budget, 10) || 500))
    const currency = clean(b.currency, 4) || '₹'
    const names = [...new Set((b.people || []).map((p) => clean(p, 40)).filter(Boolean))].slice(0, 80)
    if (names.length < 3) fail(400, 'Add at least 3 people')
    const g = { id: id(), org: token() }
    const ids = names.map(() => id())
    const stmts = [
      { sql: 'INSERT INTO groups (id, name, budget, currency, exchange_date, org_token, created_at) VALUES (?,?,?,?,?,?,?)',
        args: [g.id, name, budget, currency, clean(b.date, 20) || null, g.org, now()] },
      ...names.map((n, i) => ({
        sql: 'INSERT INTO people (id, group_id, name, invite_token, created_at) VALUES (?,?,?,?,?)',
        args: [ids[i], g.id, n, token(), now() + i],
      })),
      logStmt(g.id, `Exchange created with ${names.length} people.`),
    ]
    await tx(stmts)
    return send(res, 200, { k: g.org })
  }

  const g = await loadGroup(b.k)
  const ppl = await active(g.id)
  const names = new Map(ppl.map((p) => [p.id, p.name]))
  const inGroup = (pid) => names.has(pid) || fail(400, 'That person is not in this exchange')

  if (b.action === 'exclude') {
    inGroup(b.a); inGroup(b.b)
    if (b.a === b.b) fail(400, 'Pick two different people')
    const stmts = [{ sql: 'INSERT OR IGNORE INTO exclusions VALUES (?,?,?)', args: [g.id, b.a, b.b] }]
    if (b.mutual !== false) stmts.push({ sql: 'INSERT OR IGNORE INTO exclusions VALUES (?,?,?)', args: [g.id, b.b, b.a] })
    if (g.status === 'drawn') {
      // Respect the new rule on the existing draw with the fewest changes
      const ex = await exclusionSet(g.id)
      stmts.forEach((s) => ex.add(key(s.args[1], s.args[2])))
      const cur = await currentAssignment(g.id)
      const broken = [...cur].filter(([x, y]) => ex.has(key(x, y)))
      if (broken.length) fail(409, 'The draw has already happened and this pair is currently matched. Redraw first, or keep the rule for next year.')
    }
    stmts.push(logStmt(g.id, `Off-limits: ${names.get(b.a)} ${b.mutual !== false ? '⇄' : '→'} ${names.get(b.b)}.`))
    await tx(stmts)
  } else if (b.action === 'unexclude') {
    await tx([
      { sql: 'DELETE FROM exclusions WHERE group_id = ? AND ((a = ? AND b = ?) OR (a = ? AND b = ?))', args: [g.id, b.a, b.b, b.b, b.a] },
      logStmt(g.id, `Rule removed: ${names.get(b.a) ?? '?'} / ${names.get(b.b) ?? '?'}.`),
    ])
  } else if (b.action === 'draw') {
    if (g.status === 'drawn' && !b.redraw) fail(409, 'Already drawn')
    const ex = await exclusionSet(g.id)
    const r = draw([...names.keys()], ex)
    if (!r.ok) return send(res, 422, { error: explain(r.witness, names) })
    await tx([
      ...saveAssignmentStmts(g.id, r.assignment),
      { sql: "UPDATE groups SET status = 'drawn' WHERE id = ?", args: [g.id] },
      ...(g.status === 'drawn' ? resealStmts([...names.keys()]) : []),
      logStmt(g.id, g.status === 'drawn'
        ? `Full redraw. All ${names.size} envelopes were resealed.`
        : `Names drawn for ${names.size} people. Every envelope is sealed — not even you can see them.`),
    ])
  } else if (b.action === 'add') {
    const n = clean(b.name, 40)
    if (!n) fail(400, 'Name required')
    const pid = id()
    const stmts = [{ sql: 'INSERT INTO people (id, group_id, name, invite_token, created_at) VALUES (?,?,?,?,?)', args: [pid, g.id, n, token(), now()] }]
    if (g.status === 'drawn') {
      const r = addPerson(await currentAssignment(g.id), pid, await exclusionSet(g.id))
      if (!r.assignment) return send(res, 422, { error: `Couldn't fit ${n} in with the current rules.` })
      stmts.push(...saveAssignmentStmts(g.id, r.assignment), ...resealStmts(r.changed),
        logStmt(g.id, `${n} joined late. ${env(r.changed.length)} quietly resealed so they slot in; nobody else's draw changed.`))
    } else stmts.push(logStmt(g.id, `${n} added.`))
    await tx(stmts)
  } else if (b.action === 'drop') {
    inGroup(b.id)
    const n = names.get(b.id)
    const stmts = [{ sql: "UPDATE people SET status = 'dropped', secret_token = NULL WHERE id = ?", args: [b.id] }]
    if (g.status === 'drawn') {
      if (names.size - 1 < 3) fail(400, 'You need at least 3 people left')
      const r = removePerson(await currentAssignment(g.id), b.id, await exclusionSet(g.id))
      if (!r.assignment) return send(res, 422, { error: explain(r.witness, names) })
      const others = names.size - 1 - r.changed.length
      stmts.push(...saveAssignmentStmts(g.id, r.assignment), ...resealStmts(r.changed),
        logStmt(g.id, `${n} dropped out. ${env(r.changed.length)} quietly resealed; the other ${others} draws are untouched.`))
    } else stmts.push(logStmt(g.id, `${n} removed.`))
    stmts.push({ sql: 'DELETE FROM exclusions WHERE group_id = ? AND (a = ? OR b = ?)', args: [g.id, b.id, b.id] })
    await tx(stmts)
  } else fail(400, 'Unknown action')

  const [fresh] = await q('SELECT * FROM groups WHERE id = ?', [g.id])
  send(res, 200, await view(fresh))
})
