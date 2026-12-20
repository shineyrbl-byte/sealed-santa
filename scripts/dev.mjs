// Local dev server: serves public/ and routes /api/<name> to api/<name>.js (same shape as Vercel).
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' }
const port = process.env.PORT || 3000
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname.startsWith('/api/')) {
    const mod = await import(`../api/${url.pathname.slice(5).replace(/[^a-z]/g, '')}.js`)
    return mod.default(req, res)
  }
  let p = url.pathname === '/' ? '/index.html' : url.pathname
  if (!extname(p)) p += '.html'
  try {
    const data = await readFile(join('public', p))
    res.setHeader('content-type', types[extname(p)] || 'application/octet-stream'); res.end(data)
  } catch { res.statusCode = 404; res.end('not found') }
}).listen(port, () => console.log(`http://localhost:${port}`))
