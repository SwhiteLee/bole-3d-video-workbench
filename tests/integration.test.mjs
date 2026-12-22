import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, entity, block, rule, segments, along } from '../src/model.ts'
import { Simulation, replay, bag } from '../src/simulation.ts'
import { parseProject } from '../src/io.ts'
import { readFileSync } from 'node:fs'
const idle = { x: 0, z: 0, keys: [] }
const run = (s, n, input = idle) => {
  for (let k = 0; k < n; k++) s.step(input)
}
test('乘客上车后不会阻挡车辆，下车恢复碰撞', () => {
  const p = blank(),
    car = entity('car', 0, 1.65)
  p.objects.push(car)
  const s = new Simulation(p)
  s.step({ ...idle, keys: ['E'] })
  assert(s.riders.hero)
  run(s, 20, { ...idle, z: 1 })
  assert(s.obj(car.id).z > 3)
  assert.equal(s.hero.z, s.obj(car.id).z)
  s.step({ ...idle, keys: ['E'] })
  assert(!s.riders.hero)
  assert(s.hero.collision.enabled)
})
test('自由堆叠不改变库存并可逐帧还原', () => {
  const p = blank(),
    w = entity('store', 0, 5),
    b = w.blocks[0]
  b.initial = b.capacity = 16
  b.stack = '自由碰撞'
  b.full = '溃散'
  p.objects.push(w)
  const s = new Simulation(p),
    t = new Simulation(p)
  run(s, 50)
  run(t, 50)
  assert.equal(s.amount(b), 16)
  assert.deepEqual(s.piles, t.piles)
  for (const particle of s.piles[b.id]) assert(Math.abs(particle.x) <= b.range && particle.y >= b.radius)
})
test('传送带可直接把已有库存送到兑换节点', () => {
  const p = blank(),
    w = entity('store', 1, 3),
    line = entity('belt', 3, 3),
    shop = entity('shop', 8, 3)
  w.blocks[0].initial = 2
  shop.blocks[0].resource = 'coin'
  Object.assign(line.blocks[0], { from: w.id, to: shop.id })
  p.objects.push(w, line, shop)
  const s = new Simulation(p)
  run(s, 180)
  assert.equal(s.p.money, 80)
  assert.equal(s.amount(w.blocks[0]), 0)
})
test('对象和全局蓝图可延时触发同一生产功能', () => {
  const p = blank(),
    w = entity('maker', 0, 1.65)
  p.objects.push(w)
  const b = w.blocks[0]
  b.mode = '事件'
  w.rules.push({ ...rule(), event: '到达', action: '执行功能', link: b.id })
  p.rules.push({
    ...rule(),
    source: w.id,
    event: '到达',
    action: '执行功能',
    target: w.id,
    link: b.id,
    delay: 1,
  })
  b.direction = '存入'
  b.point.trigger = '事件'
  const s = new Simulation(p)
  run(s, 1)
  assert.equal(s.amount(b), 1)
  run(s, 30)
  assert.equal(s.amount(b), 2)
})
test('示例工程重复导入后走位与事件完全一致', () => {
  const p = parseProject(readFileSync('examples/松木湾工坊.bole', 'utf8')),
    t = p.takes[0],
    result = replay(p, t.inputs)
  assert.deepEqual(result.events, t.events)
  assert.equal(result.sim.p.money, 50)
  assert.equal(t.inputs.length, 292)
  assert.equal(t.cameras.length, 4)
})
test('拒绝负数配方、畸形按键以及非法运动速度', () => {
  const p = blank()
  for (const v of [-1, null, '错误', 1e20]) {
    p.objects[0].speed = v
    assert.throws(() => parseProject(JSON.stringify(p)))
  }
  p.objects[0].speed = 1
  p.objects[0].blocks[0].cost = -1
  assert.throws(() => parseProject(JSON.stringify(p)))
  p.objects[0].blocks[0].cost = 1
  p.takes.push({ name: '错误', inputs: [{ x: 0, z: 0, keys: 3 }] })
  assert.throws(() => parseProject(JSON.stringify(p)))
})
