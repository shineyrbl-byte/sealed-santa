import { q } from '../lib/db.js'
import { body, send, handler, fail } from '../lib/http.js'
import { personBySecret, recipientOf } from './me.js'
import { askElf } from '../lib/elf.js'

const LIMIT = 12

export default handler(async (req, res) => {
  if (req.method !== 'POST') fail(405, 'POST only')
  const b = await body(req)
  const { p, g } = await personBySecret(b.s)
  if (g.status !== 'drawn') fail(409, 'Names have not been drawn yet')
  if (p.elf_calls >= LIMIT) fail(429, 'The Elf needs a nap — you have used all your gift-idea requests.')
  const recipient = await recipientOf(p)
  if (!recipient) fail(409, 'No recipient yet')
  await q('UPDATE people SET elf_calls = elf_calls + 1 WHERE id = ?', [p.id])
  const started = Date.now()
  const out = await askElf({ giver: p, recipient, group: g, message: b.message })
  send(res, 200, { ...out, ms: Date.now() - started, left: LIMIT - p.elf_calls - 1 })
})
