import { sample, rule } from '../src/model.ts'
import { replay } from '../src/simulation.ts'
import { writeFileSync, mkdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const p = sample()
const inputs = []
function add(n, x = 0, z = 0, keys = []) {
  for (let i = 0; i < n; i++) inputs.push({ x, z, keys })
}
add(12)
add(14, 1)
add(19, 0, 1)
add(48)
add(20, 0, -1)
add(10, 1)
add(1, 0, 0, ['E'])
add(36)
add(62, -1)
add(19, 0, 1)
add(1, 0, 0, ['U'])
add(50)
const [hero, mill] = p.objects
mill.rules.push({
  ...rule(),
  event: '升级成功',
  action: '文字',
  text: '升级成功',
  pos: { x: 0, y: 3.5, z: 0, yaw: 0 },
})
mill.rules.push({ ...rule(), event: '升级成功', action: '粒子', count: 32, range: 2 })
function tone(name, frequency) {
  const rate = 24000,
    count = 7200,
    b = Buffer.alloc(44 + count * 2)
  b.write('RIFF')
  b.writeUInt32LE(b.length - 8, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(count * 2, 40)
  for (let i = 0; i < count; i++) {
    const t = i / rate,
      amp = Math.min(1, i / 120) * (1 - i / count) ** 2
    b.writeInt16LE(
      Math.round(
        7200 * amp * (Math.sin(t * frequency * Math.PI * 2) + 0.3 * Math.sin(t * frequency * Math.PI * 3)),
      ),
      44 + i * 2,
    )
  }
  p.assets.push({
    id: name,
    name,
    type: 'audio',
    data: 'data:audio/wav;base64,' + b.toString('base64'),
    bounds: [],
    bones: [],
    clips: [],
  })
  return name
}
hero.rules[0].sound = tone('拾取', 660)
p.objects.find((o) => o.kind === 'shop').rules[0].sound = tone('兑换', 970)
mill.rules[0].sound = tone('升级', 1240)
const result = replay(p, inputs),
  events = result.events
console.log('money', result.sim.p.money, 'hero', result.sim.hero.x, result.sim.hero.z)
console.log(events.filter((a) => ['兑换', '升级成功', '升级失败'].includes(a.event)))
assert(events.some((a) => a.event === '兑换'))
assert(events.some((a) => a.event === '升级成功'))
assert.equal(result.sim.p.money, 50)
const cam = { ...p.cam, follow: true, zoom: 14 }
p.takes.push({
  id: 'sample-take',
  name: '松木湾 · 取货、兑换与升级',
  inputs,
  events,
  cameras: [
    { ...cam, frame: 0 },
    { ...cam, frame: 96, yaw: 0, zoom: 12 },
    { ...cam, frame: 160, yaw: -20, zoom: 14 },
    { ...cam, frame: 288, yaw: 10, zoom: 15 },
  ],
})
mkdirSync('examples', { recursive: true })
writeFileSync('examples/松木湾工坊.bole', JSON.stringify(p))
console.log('frames', inputs.length)
