// Drives the real UI end to end with system Chrome and saves screenshots to video/shots.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
const base = process.env.BASE || 'http://localhost:3000'
const out = process.env.OUT || 'video/shots'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
const shot = (n) => page.screenshot({ path: `${out}/${n}.png`, fullPage: false })

await page.goto(base)
await shot('01-home')
await page.fill('#name', 'Hostel Wing C · Christmas 2026')
await page.fill('#budget', '800')
await page.fill('#people', 'Aanya\nKabir\nMeera\nRohan\nZoya\nDev')
await page.click('#create button')
await page.waitForSelector('#people li')
// couple rule Aanya ⇄ Kabir
await page.selectOption('#ra', { label: 'Aanya' }); await page.selectOption('#rb', { label: 'Kabir' })
await page.click('#ruleForm button')
await page.waitForSelector('#rules li >> text=Kabir')
await shot('02-organise')
// invites
const invites = await page.$$eval('[data-copy]', (b) => b.map((x) => x.dataset.copy))
const names = await page.$$eval('#people li .who', (w) => w.map((x) => x.firstChild.textContent.trim()))
const orgUrl = page.url()
// Meera opens her envelope before the draw, writes wishlist
const meera = await ctx.newPage()
await meera.goto(`${base}/envelope#i=${invites[names.indexOf('Meera')]}`)
await meera.waitForSelector('#hello:not(:empty)')
await meera.fill('#city', 'Goa'); await meera.fill('#wishlist', 'Fuzzy socks\nCardamom anything\nA Ruskin Bond paperback')
await meera.click('#mineForm button'); await meera.waitForSelector('#saved:not(.hidden)')
await meera.screenshot({ path: `${out}/03-envelope-wait.png` })
// everyone else fills a wishlist too
const cities = { Aanya: 'Pune', Kabir: 'Delhi', Rohan: 'Bengaluru', Zoya: 'Kolkata', Dev: 'Mumbai' }
const wishes = { Aanya: 'Board games\nA good scarf', Kabir: 'Filter coffee kit\nWool beanie', Rohan: 'Running gloves\nDark chocolate', Zoya: 'Watercolour set\nWarm slippers', Dev: 'Hot water bottle\nSci-fi paperbacks' }
const secrets = {}
for (const n of Object.keys(cities)) {
  const p = await ctx.newPage()
  await p.goto(`${base}/envelope#i=${invites[names.indexOf(n)]}`)
  await p.waitForSelector('#hello:not(:empty)')
  await p.fill('#city', cities[n]); await p.fill('#wishlist', wishes[n])
  await p.click('#mineForm button'); await p.waitForSelector('#saved:not(.hidden)')
  secrets[n] = new URLSearchParams(new URL(p.url()).hash.slice(1)).get('s')
  await p.close()
}
// tamper evidence: reopening Meera's invite fails
const snoop = await ctx.newPage()
await snoop.goto(`${base}/envelope#i=${invites[names.indexOf('Meera')]}`)
await snoop.waitForSelector('#loadErr:not(.hidden)')
await snoop.screenshot({ path: `${out}/04-tamper.png` }); await snoop.close()
// draw
await page.reload(); await page.waitForSelector('#people li')
await page.click('#drawBtn'); await page.waitForSelector('#status >> text=Sealed')
await shot('05-drawn')
// Meera opens
await meera.reload(); await meera.waitForSelector('#env')
await meera.screenshot({ path: `${out}/06-sealed-envelope.png` })
await meera.click('#env'); await meera.waitForSelector('#reveal:not(.hidden)')
const drew = await meera.textContent('#rname')
await meera.screenshot({ path: `${out}/07-reveal.png` })
await meera.fill('#elfMsg', 'they are always cold')
await meera.click('#elfBtn'); await meera.waitForSelector('.idea', { timeout: 60000 })
await meera.evaluate(() => document.querySelector('#ideas').scrollIntoView())
await meera.screenshot({ path: `${out}/08-elf.png` })
// the person Meera drew drops out
page.on('dialog', (d) => d.accept())
await page.click(`[data-drop][data-name="${drew}"]`)
await page.waitForSelector('#log li >> text=dropped out')
await shot('09-dropout')
console.log('log:', await page.textContent('#log li'))
await meera.reload(); await meera.waitForSelector('#resealed:not(.hidden)')
await meera.screenshot({ path: `${out}/10-resealed.png` })
console.log('Meera drew', drew, '→ now', await meera.textContent('#rname'))
await page.fill('#newName', 'Ishaan'); await page.click('#addForm button')
await page.waitForSelector('#log li >> text=joined late')
console.log('log:', await page.textContent('#log li'))
await shot('11-late')
console.log('organiser:', orgUrl)
await browser.close()
