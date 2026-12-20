// Shared helpers for every page. Secrets live in the URL hash (never sent to the server in
// request logs) and in this browser's localStorage.
async function api(path, data, method) {
  const opts = data ? { method: method || 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}
  const r = await fetch(path, opts)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || 'Something went wrong')
  return j
}
const $ = (id) => document.getElementById(id)
const val = (id) => $(id).value
const show = (id) => $(id).classList.remove('hidden')
const hide = (id) => $(id).classList.add('hidden')
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}
function showErr(id, msg) { const el = $(id); el.textContent = msg; el.classList.remove('hidden') }
function hashParam(k) { return new URLSearchParams(location.hash.slice(1)).get(k) }

function recall() {
  try { return JSON.parse(localStorage.getItem('sealed-santa') || '[]') } catch { return [] }
}
function remember(kind, token, name) {
  try {
    const list = recall().filter((m) => m.token !== token)
    list.unshift({ kind, token, name })
    localStorage.setItem('sealed-santa', JSON.stringify(list.slice(0, 20)))
  } catch {}
}
function forget(token) {
  try { localStorage.setItem('sealed-santa', JSON.stringify(recall().filter((m) => m.token !== token))) } catch {}
}
function money(g, n) { return `${g.currency}${Number(n).toLocaleString('en-IN')}` }
function prettyDate(d) {
  if (!d) return ''
  try { return new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) } catch { return d }
}
