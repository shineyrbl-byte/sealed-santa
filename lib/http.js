export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body
  const chunks = []
  for await (const c of req) chunks.push(c)
  const s = Buffer.concat(chunks).toString('utf8')
  return s ? JSON.parse(s) : {}
}

export function send(res, status, data) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(data))
}

export const clean = (s, max = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
export const cleanBlock = (s, max = 1200) => String(s ?? '').replace(/\r/g, '').trim().slice(0, max)

export function handler(fn) {
  return async (req, res) => {
    try {
      await fn(req, res)
    } catch (e) {
      if (e.status) return send(res, e.status, { error: e.message })
      console.error(e)
      send(res, 500, { error: 'Something went wrong. Try again.' })
    }
  }
}

export function fail(status, message) {
  const e = new Error(message)
  e.status = status
  throw e
}
