import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  blank,
  entity,
  block,
  rule,
  sample,
  world,
  along,
  alongChunks,
  segments,
  beltChunks,
  beltPath,
  dist,
} from '../src/model.ts'
import { Simulation, replay, bag } from '../src/simulation.ts'
import { inside, overlaps, move, floor, cameraAt } from '../src/motion.ts'
import { parseProject } from '../src/io.ts'
const idle = { x: 0, z: 0, keys: [] },
  press = (...keys) => ({ ...idle, keys })
const run = (s, n, input = idle) => {
  for (let i = 0; i < n; i++) s.step(input)
}
test('新建与迁移，拒绝错误版本和无效模型数据', () => {
  const p = blank()
  assert.equal(p.width, 100)
  assert.equal(p.depth, 100)
  delete p.objects[0].collision
  delete p.layers
  assert.equal(parseProject(JSON.stringify(p)).objects[0].collision.shape, '圆柱体')
  p.version = 9
  assert.throws(() => parseProject(JSON.stringify(p)))
  p.version = 1
  p.assets = [{ id: 'bad', type: 'image', data: 'javascript:void(0)' }]
  assert.throws(() => parseProject(JSON.stringify(p)))
  assert.deepEqual(JSON.parse(JSON.stringify(parseProject(JSON.stringify(sample())))).format, 'bole-video')
})
test('传送带堵塞、暂停、恢复过程中货物守恒', () => {
  const p = sample(),
    s = new Simulation(p),
    [, mill, line, store] = s.p.objects,
    b = line.blocks[0],
    a = mill.blocks[0],
    c = store.blocks[0]
  a.mode = '事件'
  c.capacity = 7
  const count = () => s.amount(a) + s.amount(c) + s.freight[b.id].reduce((k, f) => k + f.n, 0)
  run(s, 160)
  assert.equal(count(), 10)
  assert.equal(s.amount(c), 7)
  assert.equal(s.freight[b.id].length, 3)
  b.running = false
  const frozen = JSON.stringify(s.freight)
  run(s, 80)
  assert.equal(JSON.stringify(s.freight), frozen)
  c.capacity = 12
  b.running = true
  run(s, 150)
  assert.equal(count(), 10)
  assert.equal(s.amount(c), 10)
})
test('按键只升级最近目标，长按不连扣，满级和欠费保持状态', () => {
  const p = blank(),
    a = entity('maker', 0.3, 1.65),
    b = entity('maker', 0, 1.65)
  for (const m of [a, b]) {
    m.blocks = [block('升级')]
    p.objects.push(m)
  }
  const s = new Simulation(p)
  run(s, 12)
  assert.equal(s.p.money, 60)
  run(s, 8, press('U'))
  assert.equal(s.p.money, 40)
  assert.equal(s.levels[b.blocks[0].id], 1)
  assert.equal(s.levels[a.blocks[0].id], 0)
  s.step(idle)
  s.p.money = 10
  s.step(press('U'))
  assert.equal(s.p.money, 10)
  assert.match(s.failure, /不足/)
  s.step(idle)
  s.p.money = 50
  s.step(press('U'))
  s.step(idle)
  s.step(press('U'))
  assert.equal(s.p.money, 30)
  assert.equal(s.failure, '已满级')
  s.hero.x = 5
  s.step(idle)
  s.step(press('U'))
  assert.equal(s.p.money, 30)
})
test('兑换失败不扣款、不触发成功，资源与金币奖励严格区分', () => {
  const p = blank(),
    m = entity('shop', 0, 1.65),
    b = m.blocks[0]
  b.resource = 'coin'
  b.cost = 2
  p.objects.push(m)
  const s = new Simulation(p),
    inv = bag(s.hero)
  s.change(inv, 'wood', 1)
  s.step(press('E'))
  assert.equal(s.amount(inv), 1)
  assert.equal(s.p.money, 60)
  assert(!s.events.some((e) => e.event === '兑换'))
  s.change(inv, 'wood', 1)
  run(s, 10)
  s.step(press('E'))
  assert.equal(s.amount(inv), 0)
  assert.equal(s.p.money, 70)
})
test('事件生产和原料加工', () => {
  const p = blank(),
    mill = entity('maker', 4, 4),
    b = mill.blocks[0],
    machine = entity('maker', 8, 8),
    c = block('加工', 'board')
  b.mode = '事件'
  b.batch = 2
  c.from = mill.id
  c.input = 'wood'
  c.batch = 3
  c.cost = 2
  machine.blocks = [c]
  p.objects.push(mill, machine)
  const s = new Simulation(p)
  run(s, 3)
  assert.equal(s.amount(b), 0)
  s.step({ ...idle, events: [b.id] })
  run(s, 31)
  assert.equal(s.amount(c, 'board'), 3)
  assert.equal(s.amount(b), 0)
})
test('角色移动受独立体积限制，平台和斜坡高度连续', () => {
  const p = blank(),
    o = entity('prop', 2, 0)
  p.objects.push(o)
  move(p, p.objects[0], { x: 1, z: 0 }, 4)
  assert(p.objects[0].x < 1.2)
  for (const shape of ['盒体', '圆柱体', '胶囊体']) {
    o.collision.shape = shape
    o.collision.x = 0.5
    assert(overlaps(o, { x: 2.5, z: 0 }, 0, 1, 0.2))
    assert(!overlaps(o, o, 4, 1, 0.2))
  }
  const r = entity('ramp'),
    d = entity('deck', 0, 4)
  p.objects.push(r, d)
  assert.equal(floor(p, r), 0.5)
  assert.equal(floor(p, { x: 0, z: 2 }), 1)
})
test('座位不超载，乘客随车移动并从下车点恢复任务', () => {
  const p = blank(),
    a = entity('npc', 3, 0),
    car = entity('car', 3, 1.65),
    b = car.blocks[1]
  b.seats[0].npc = a.id
  p.objects.push(a, car)
  const s = new Simulation(p),
    v = s.obj(car.id),
    rider = s.obj(a.id)
  assert(!s.freeSeat(v.blocks[1]))
  v.x = 7
  s.step(idle)
  assert.equal(rider.x, 7)
  s.act(v, v.blocks[2], rider)
  assert.equal(s.riders[rider.id], undefined)
  assert.equal(rider.z, 0)
})
test('四向路径与镜头插值', () => {
  assert.equal(
    along(
      segments([
        { x: 0, z: 0 },
        { x: 2, z: -2 },
      ]),
      0,
    ).length,
    4,
  )
  const c = blank().cam
  assert.equal(
    cameraAt(
      [
        { ...c, frame: 0 },
        { ...c, frame: 30, x: 4 },
      ],
      15,
      c,
    ).x,
    2,
  )
})
test('传送带拐角使用圆角路径，资源位置和朝向连续', () => {
  const path = beltPath(
      [
        { x: 0, z: 0 },
        { x: 4, z: 0 },
        { x: 4, z: 4 },
      ],
      0.5,
    ),
    total = along(path, 0).length
  assert(path.some((point) => point.corner))
  assert.equal(path.filter((point) => point.corner).length, 9)
  assert(Math.abs(total - (7 + Math.PI / 4)) < 0.03)
  let previous = along(path, 0).pos
  let previousYaw = previous.yaw
  for (let at = 0.05; at < total; at += 0.05) {
    const current = along(path, at).pos
    assert(dist(previous, current) <= 0.08)
    let delta = Math.abs(current.yaw - previousYaw)
    if (delta > 180) delta = 360 - delta
    assert(delta < 16)
    previous = current
    previousYaw = current.yaw
  }
  const corner = along(path, 3.5 + Math.PI / 8).pos
  assert(corner.x > 3.45 && corner.z > 0.05)
})
test('传送带分段删除保留其余路径并让资源跳过断开的段', () => {
  const chunks = beltChunks(
    [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 4, z: 4 },
      { x: 8, z: 4 },
    ],
    [1],
    0.5,
  )
  assert.equal(chunks.length, 2)
  assert.equal(alongChunks(chunks, 0).length, along(chunks[0], 0).length + along(chunks[1], 0).length)
  assert.equal(alongChunks(chunks, 5.5).pos.x, 5.5)
})
test('录制与重放在 450 帧后得到相同库存、位置和事件序列', () => {
  const p = sample(),
    inputs = Array.from({ length: 450 }, (_, i) => ({
      ...idle,
      x: i < 14 ? 1 : 0,
      z: i >= 14 && i < 32 ? 1 : 0,
    }))
  const a = replay(p, inputs),
    b = replay(parseProject(JSON.stringify(p)), inputs)
  assert.deepEqual(a.events, b.events)
  assert.deepEqual(a.sim.stock, b.sim.stock)
  assert.deepEqual(a.sim.p.objects, b.sim.p.objects)
  assert(a.sim.amount(bag(a.sim.hero)) > 0)
})
