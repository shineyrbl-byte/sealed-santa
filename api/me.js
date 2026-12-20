// Participant API. An invite link is single-use: opening it mints a private secret that only
// this person's browser holds. If anyone (say, a nosy organiser) opens the invite first, the
// real person sees "already opened" — the seal is tamper-evident.
import { q, token } from '../lib/db.js'
import { body, send, clean, cleanBlock, handler, fail } from '../lib/http.js'

export async function personBySecret(s) {
  if (!s) fail(401, 'Missing link')
  const [p] = await q("SELECT * FROM people WHERE secret_token = ? AND status = 'in'", [s])
  if (!p) fail(404, 'This envelope link is no longer valid')
  const [g] = await q('SELECT * FROM groups WHERE id = ?', [p.group_id])
  return { p, g }
}

export async function recipientOf(p) {
  const [r] = await q(
    `SELECT pe.name, pe.city, pe.wishlist FROM assignments a JOIN people pe ON pe.id = a.receiver
      WHERE a.group_id = ? AND a.giver = ?`,
    [p.group_id, p.id]
  )
  return r || null
}

export default handler(async (req, res) => {
  if (req.method === 'GET') {
    const { p, g } = await personBySecret(new URL(req.url, 'http://x').searchParams.get('s'))
    const r = g.status === 'drawn' ? await recipientOf(p) : null
    return send(res, 200, {
      me: { name: p.name, city: p.city, wishlist: p.wishlist },
      group: { name: g.name, budget: g.budget, currency: g.currency, date: g.exchange_date, status: g.status },
      recipient: r && { name: r.name, city: r.city, wishlist: r.wishlist },
      resealed: !!p.resealed_at && (p.resealed_seen_at ?? 0) < p.resealed_at,
    })
  }
  const b = await body(req)
  if (b.action === 'claim') {
    const [p] = await q('SELECT id, secret_token, status FROM people WHERE invite_token = ?', [clean(b.invite, 40)])
    if (!p || p.status !== 'in') fail(404, 'This invite is not valid any more')
    if (p.secret_token) fail(409, 'This invite was already opened on another device. Ask your organiser to send you a fresh one.')
    const s = token(24)
    await q('UPDATE people SET secret_token = ? WHERE id = ? AND secret_token IS NULL', [s, p.id])
    return send(res, 200, { s })
  }
  const { p } = await personBySecret(b.s)
  if (b.action === 'save') {
    await q('UPDATE people SET city = ?, wishlist = ? WHERE id = ?', [clean(b.city, 60), cleanBlock(b.wishlist, 1200), p.id])
  } else if (b.action === 'ack') {
    await q('UPDATE people SET resealed_seen_at = ? WHERE id = ?', [Date.now(), p.id])
  } else fail(400, 'Unknown action')
  send(res, 200, { ok: true })
})
