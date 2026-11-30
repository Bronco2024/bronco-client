import { calcPourStart, formatDrip } from './calc.js'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

// Example from Bronco: unload 05:00, drip 10h → pour 19:00 previous day
const unload = new Date('2026-12-01T05:00:00')
const pour = calcPourStart(unload.toISOString(), 10)
assert(pour instanceof Date, 'pour should be Date')
assert(pour.getHours() === 19, `expected hour 19, got ${pour.getHours()}`)
assert(pour.getDate() === 30, `expected day 30, got ${pour.getDate()}`)
assert(pour.getMonth() === 10, `expected November (10), got ${pour.getMonth()}`)

assert(formatDrip(10) === '10 שעות', 'format whole hours')
assert(formatDrip(10.5) === '10 שעות ו-30 דקות', 'format half hour')

console.log('calc.test.js: all passed')
