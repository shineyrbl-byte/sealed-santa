import { test } from 'node:test'
import assert from 'node:assert/strict'
import { draw, isValid, removePerson, addPerson, key } from '../lib/draw.js'

const ids = (n) => Array.from({ length: n }, (_, i) => `p${i}`)
const pairs = (...ps) => new Set(ps.flatMap(([a, b]) => [key(a, b), key(b, a)]))

test('draw is a valid derangement respecting exclusions, many times', () => {
  const people = ids(12)
  const ex = pairs(['p0', 'p1'], ['p2', 'p3'], ['p4', 'p5'], ['p0', 'p6'])
  for (let i = 0; i < 300; i++) {
    const r = draw(people, ex)
    assert.ok(r.ok)
    assert.ok(isValid(r.assignment, people, ex))
  }
})

test('impossible draw names the blocking group (Hall witness)', () => {
  const people = ids(4)
  // p0 is excluded from everyone
  const ex = pairs(['p0', 'p1'], ['p0', 'p2'], ['p0', 'p3'])
  const r = draw(people, ex)
  assert.equal(r.ok, false)
  assert.ok(r.witness.givers.length > r.witness.canOnlyGiveTo.length)
})

test('too few people', () => {
  assert.equal(draw(ids(2), new Set()).reason, 'too_few')
})

test('dropout splice changes exactly one envelope when possible', () => {
  const people = ids(10)
  for (let i = 0; i < 200; i++) {
    const { assignment } = draw(people, new Set())
    const gone = people[i % 10]
    const res = removePerson(assignment, gone, new Set())
    assert.equal(res.changed.length, 1)
    const rest = people.filter((p) => p !== gone)
    assert.ok(isValid(res.assignment, rest, new Set()))
    // nobody else's recipient moved
    for (const g of rest) if (!res.changed.includes(g)) assert.equal(res.assignment.get(g), assignment.get(g))
  }
})

test('dropout falls back to a 2-envelope swap when the splice is excluded', () => {
  const people = ['a', 'b', 'c', 'd', 'e']
  const assignment = new Map([['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'a']])
  const ex = pairs(['a', 'c']) // a drew b; b drops; a can't inherit c
  const res = removePerson(assignment, 'b', ex)
  assert.equal(res.strategy, 'swap')
  assert.equal(res.changed.length, 2)
  assert.ok(isValid(res.assignment, ['a', 'c', 'd', 'e'], ex))
})

test('late RSVP slots in with one changed envelope', () => {
  const people = ids(8)
  for (let i = 0; i < 100; i++) {
    const { assignment } = draw(people, new Set())
    const res = addPerson(assignment, 'late', new Set())
    assert.equal(res.changed.length, 1)
    assert.ok(isValid(res.assignment, [...people, 'late'], new Set()))
  }
})
