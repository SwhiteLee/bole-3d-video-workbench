import {
  along,
  beltChunks,
  beltRadius,
  dist,
  world,
  type XY,
  type Project,
  type Block,
  type Entity,
  type Rule,
  type Input,
  type Cue,
} from './model.ts'
import { inside, move, route } from './motion.ts'
import { settle } from './pile.ts'
export type Freight = { at: number; n: number; resource: string }
export type Burst = { frame: number; owner: string; n: number; rule: Rule }
const sum = (inv: Record<string, number>) => Object.values(inv).reduce((a, b) => a + b, 0)
export const capacity = (b: Block) => ['生产', '存储', '携带', '加工'].includes(b.kind)
export const bag = (o: Entity) => o.blocks.find((b) => b.enabled && b.kind === '携带')
const mobile = (o: Entity) => ['hero', 'car', 'npc'].includes(o.kind)
export class Simulation {
  p: Project
  hero: Entity
  frame = 0
  stock: Record<string, Record<string, number>> = {}
  piles: Record<string, ReturnType<typeof settle>> = {}
  freight: Record<string, Freight[]> = {}
  levels: Record<string, number> = {}
  next: Record<string, number> = {}
  entries: Record<string, number> = {}
  riders: Record<string, { car: string; seat: Block['seats'][number] }> = {}
  legs: Record<string, number> = {}
  routes: Record<string, { path: XY[]; end: XY; frame: number }> = {}
  moving = new Set<string>()
  passengerCollision = new Map<string, boolean>()
  animation: Record<string, { event: string; frame: number }> = {}
  events: Cue[] = []
  bursts: Burst[] = []
  hint = ''
  failure = ''
  previous: string[] = []
  processing = new Set<string>()
  constructor(p: Project) {
    this.p = { ...p, objects: structuredClone(p.objects) }
    this.hero = this.p.objects.find((o) => o.kind === 'hero')!
    for (const o of this.p.objects)
      for (const b of o.blocks) {
        this.stock[b.id] = Object.create(null)
        this.freight[b.id] = []
        this.levels[b.id] = 0
        if (b.initial > 0 && capacity(b))
          this.stock[b.id][b.resource === '*' ? this.p.resources[0]?.id : b.resource] = Math.min(
            b.capacity,
            b.initial,
          )
        if (b.kind === '上车')
          for (const seat of b.seats)
            if (seat.npc && this.obj(seat.npc)?.kind === 'npc') this.riders[seat.npc] = { car: o.id, seat }
      }
    this.syncSeats()
  }
  obj(id: string) {
    return this.p.objects.find((a) => a.id === id)
  }
  amount(b?: Block, r?: string) {
    return !b ? 0 : r ? this.stock[b.id][r] || 0 : sum(this.stock[b.id])
  }
  room(b: Block, r: string) {
    return Math.max(0, b.capacity - this.amount(b, b.shared ? undefined : r))
  }
  bin(o: Entity | undefined, r: string, output = false) {
    return (
      o?.blocks.find(
        (b) =>
          b.enabled &&
          capacity(b) &&
          (b.resource === r || b.resource === '*' || (!output && b.kind === '加工' && b.input === r)),
      ) ??
      (!output
        ? o?.blocks.find((b) => b.enabled && ['消耗', '兑换'].includes(b.kind) && !b.from && b.input === r)
        : undefined)
    )
  }
  change(b: Block, r: string, n: number) {
    this.stock[b.id][r] = this.amount(b, r) + n
  }
  pass(from: Block, to: Block, r: string, n: number) {
    if (from === to) return 0
    const amount = Math.min(this.room(to, r), this.amount(from, r), n)
    if (amount > 0) {
      this.change(from, r, -amount)
      this.change(to, r, amount)
    }
    return amount
  }
  syncSeats() {
    for (const [key, v] of Object.entries(this.riders)) {
      const a = this.obj(key),
        car = this.obj(v.car)
      if (a && car) {
        if (!this.passengerCollision.has(key)) this.passengerCollision.set(key, a.collision.enabled)
        a.collision.enabled = false
        Object.assign(a, world(car, v.seat))
      }
    }
  }
  emit(o: Entity, event: string, n = 1, actor = o, b?: Block) {
    if (this.events.length > 200) return
    this.events.push({ event, n, frame: this.frame, owner: o.id, actor: actor.id })
    if (o.clips[event]) this.animation[o.id] = { event, frame: this.frame }
    for (const r of [...o.rules, ...this.p.rules]) {
      if (r.event !== event || (r.source && r.source !== o.id) || (r.block && r.block !== b?.id)) continue
      const target = this.obj(r.target) || o,
        bin = bag(actor) || b
      if (
        (r.test === '拥有资源' && this.amount(bin, r.resource) < r.value) ||
        (r.test === '余额足够' && this.p.money < r.value) ||
        (r.test === '装满' && (!bin || this.room(bin, r.resource) > 0)) ||
        (r.test === '有空座' && !o.blocks.some((k) => k.kind === '上车' && this.freeSeat(k))) ||
        (r.test === '能接收' && !target.blocks.some((k) => capacity(k) && this.room(k, r.resource) > 0)) ||
        (r.test === '满级' &&
          !o.blocks.some((k) => k.kind === '升级' && this.levels[k.id] >= k.levels.length)) ||
        (r.test === '已到达' && !o.blocks.some((k) => inside(o, k.point, actor))) ||
        (r.test === '任务匹配' && actor.job !== r.task) ||
        (event === '定时' && this.frame % Math.max(1, Math.round(r.period * 30)))
      )
        continue
      this.bursts.push({ owner: target.id, rule: r, n, frame: this.frame + Math.round(r.delay * 30) })
    }
  }
  freeSeat(b: Block) {
    return b.seats.find((s) => !Object.values(this.riders).some((a) => a.seat === s))
  }
  upgrade(o: Entity, b: Block, actor: Entity) {
    const target = this.obj(b.to) || o,
      l = b.levels[this.levels[b.id]]
    const pay = bag(actor),
      balance = b.currency === '金币' ? this.p.money : this.amount(pay, b.currency)
    if (!l || balance < l.cost) {
      this.failure = !l ? '已满级' : '余额不足，还差 ' + (l.cost - balance)
      this.emit(o, '升级失败', 0, actor, b)
      return
    }
    if (b.currency === '金币') this.p.money -= l.cost
    else if (pay) this.change(pay, b.currency, -l.cost)
    this.levels[b.id]++
    for (const k of target.blocks) {
      if (capacity(k)) k.capacity += l.capacity
      if (['生产', '加工', '运输'].includes(k.kind)) {
        k.batch += l.batch
        k.speed += l.speed
        k.interval = Math.max(0.033, k.interval / (1 + l.speed))
      }
    }
    if (l.model) target.model = l.model
    this.emit(o, '升级成功', this.levels[b.id], actor, b)
  }
  produce(o: Entity, b: Block) {
    const dest = b.to ? this.bin(this.obj(b.to), b.resource) : b
    const bin =
      dest && this.room(dest, b.resource) >= b.batch ? dest : b.overflow === '累计库存' ? b : undefined
    if (bin && this.room(bin, b.resource) >= b.batch) {
      this.change(bin, b.resource, b.batch)
      this.emit(o, '生产', b.batch, o, b)
    } else if (b.overflow === '持续演出') this.emit(o, '生产', 0, o, b)
  }
  transport(o: Entity, b: Block) {
    if (!b.running) return
    const chunks = beltChunks(o.path, o.pathCuts, beltRadius(o.size)),
      length = chunks.reduce((sum, path) => sum + along(path, 0).length, 0),
      items = this.freight[b.id],
      src = this.bin(this.obj(b.from), b.resource, true),
      dst = this.bin(this.obj(b.to), b.resource)
    if (!length || (src === dst && src)) return
    let limit = length
    for (const item of items) {
      item.at = Math.min(limit, item.at + b.speed / 30)
      if (item.at >= length && dst && this.room(dst, item.resource) >= item.n) {
        this.change(dst, item.resource, item.n)
        this.emit(this.obj(b.to)!, '接收', item.n, o, dst)
        item.n = 0
      } else limit = Math.max(0, item.at - 0.62)
    }
    if (items[0]?.n === 0) items.shift()
    if (
      src &&
      this.amount(src, b.resource) >= b.batch &&
      (!items.length || items.at(-1)!.at >= 0.62) &&
      this.ready(b.id)
    ) {
      this.change(src, b.resource, -b.batch)
      items.push({ at: 0, n: b.batch, resource: b.resource })
      this.wait(b.id, b.interval)
    }
  }
  ready(key: string) {
    return !(this.next[key] > this.frame)
  }
  wait(key: string, t: number) {
    this.next[key] = this.frame + Math.max(1, Math.round(t * 30))
  }
  work(o: Entity, b: Block) {
    if (b.kind === '运输') this.transport(o, b)
    if (!this.ready(b.id)) return
    if (b.kind === '生产' && b.mode === '自动') {
      this.produce(o, b)
      this.wait(b.id, b.interval)
    }
    if (b.kind === '加工') {
      const src = b.from ? this.bin(this.obj(b.from), b.input, true) : b,
        dst = b.to ? this.bin(this.obj(b.to), b.resource) : b
      if (!src || !dst) return
      if (this.processing.has(b.id)) {
        if (this.room(dst, b.resource) >= b.batch) {
          this.change(dst, b.resource, b.batch)
          this.processing.delete(b.id)
          this.emit(o, '加工完成', b.batch, o, b)
        }
      } else if (
        this.amount(src, b.input) >= b.cost &&
        this.room(dst, b.resource) + (dst === src && b.shared ? b.cost : 0) >= b.batch
      ) {
        this.change(src, b.input, -b.cost)
        this.processing.add(b.id)
        this.emit(o, '加工开始', b.cost, o, b)
        this.wait(b.id, b.interval)
      }
    }
    if (['消耗', '兑换'].includes(b.kind)) {
      const src = b.from ? this.obj(b.from) : o
      if (src && (b.from || this.amount(b, b.input) >= b.cost)) this.act(o, b, src)
    }
  }
  act(o: Entity, b: Block, a: Entity) {
    const inv = bag(a),
      k = b.kind,
      key = b.id + a.id,
      r = b.resource
    if (!this.ready(key)) return
    if (k === '升级') {
      this.upgrade(o, b, a)
      return
    }
    if (k === '上车') {
      const seat = this.freeSeat(b)
      if (!seat || this.riders[a.id] || o === a || a.kind === 'car') return
      this.riders[a.id] = { car: o.id, seat }
      this.emit(o, k, 1, a, b)
      this.emit(a, k, 1, o)
      return
    }
    if (k === '下车') {
      if (this.riders[a.id]?.car === o.id) {
        delete this.riders[a.id]
        Object.assign(a, world(o, b.point))
        a.collision.enabled = this.passengerCollision.get(a.id) ?? a.collision.enabled
        this.passengerCollision.delete(a.id)
        if (a.after !== '继续') a.job = a.after
        this.wait('board' + a.id, 1)
        this.emit(o, k, 1, a, b)
        this.emit(a, k, 1, o)
      }
      return
    }
    if (k === '消耗' || k === '兑换') {
      const source = b.from ? this.bin(this.obj(b.from), b.input, true) : a === o ? b : inv
      const qty = this.amount(source, b.input),
        times = b.allOut ? Math.floor(qty / b.cost) : 1
      const dst = b.rewardTo ? this.bin(this.obj(b.rewardTo), r) : inv
      const coins = this.p.resources.find((t) => t.id === r)?.role === '货币' || r === 'coin'
      if (
        !source ||
        qty < b.cost ||
        !times ||
        (k === '兑换' &&
          !coins &&
          (!dst ||
            (dst.resource !== '*' && dst.resource !== r) ||
            this.room(dst, r) + (dst === source && dst.shared ? b.cost * times : 0) < b.reward * times))
      ) {
        if (!b.from && a !== o) {
          this.failure = '资源不足或目标已满'
          this.emit(o, '失败', 0, a, b)
        }
        this.wait(key, 0.3)
        return
      }
      this.change(source, b.input, -b.cost * times)
      if (k === '兑换') {
        if (coins) this.p.money += b.reward * times
        else this.change(dst!, r, b.reward * times)
      }
      this.emit(o, k, (k === '消耗' ? b.cost : b.reward) * times, a, b)
      this.emit(a, '交付', b.cost * times, o)
      this.wait(key, b.interval)
      return
    }
    if (!inv || !capacity(b) || inv === b) return
    if (a.job === '搬运' && a.from !== o.id && a.to !== o.id) return
    const cargo =
      r === '*'
        ? Object.keys(this.stock[inv.id]).find((key) => this.amount(inv, key) > 0) ||
          Object.keys(this.stock[b.id])[0]
        : r
    const incoming = k === '加工' ? b.input : cargo
    const deposit =
      k !== '生产' &&
      b.direction !== '取出' &&
      (b.direction === '存入' || this.amount(inv, incoming) > 0) &&
      !(a.job === '搬运' && a.from === o.id)
    const item = deposit ? incoming : cargo
    if (!item || (inv.resource !== '*' && inv.resource !== item)) return
    const src = deposit ? inv : b,
      dst = deposit ? b : inv
    const n = this.pass(src, dst, item, src.allOut || dst.allIn ? Infinity : 1)
    if (n) {
      this.emit(a, deposit ? '交付' : '接收', n, o, inv)
      this.emit(o, deposit ? '接收' : '交付', n, a, b)
      this.wait(key, Math.max(src.allOut ? 0 : 1 / src.rateOut, dst.allIn ? 0 : 1 / dst.rateIn))
    }
  }

  navigate(a: Entity) {
    let goal: XY | undefined
    if (a.job === '跟随') goal = this.obj(a.to) || this.hero
    if (a.job === '排队' && a.from) {
      const target = this.obj(a.from),
        pt = target?.blocks.find((b) => b.enabled)?.point
      if (target && pt) {
        const index = this.p.objects
          .filter((x) => x.job === '排队' && x.from === a.from && x.visible)
          .indexOf(a)
        goal = world(world(target, pt), { x: 0, z: -index * (a.collision.d + 0.28) })
      }
    }
    if (a.job === '搬运' || a.job === '乘车') {
      const carrying = this.amount(bag(a)) > 0,
        t = this.obj(carrying ? a.to : a.from)
      const b = t?.blocks.find((b) =>
        a.job === '乘车' ? b.kind === '上车' : !['运输', '升级', '携带'].includes(b.kind),
      )
      if (t && b) goal = world(t, b.point)
      if (carrying && b && capacity(b) && this.room(b, b.resource) === 0) a.job = a.alternate
    }
    if (['巡逻', '自定义'].includes(a.job) && a.path.length) {
      const i = (this.legs[a.id] || 0) % a.path.length
      goal = a.path[i]
      if (dist(goal, a) < 0.25) {
        this.legs[a.id] = (i + 1) % a.path.length
        this.emit(a, '到达路点', i + 1)
        return
      }
    }
    if (!goal || dist(goal, a) < (a.job === '跟随' ? 1.65 : 0.2)) return
    let target = goal
    if (a.auto) {
      let cached = this.routes[a.id]
      if (!cached || dist(cached.end, goal) > 0.7 || this.frame - cached.frame > 45) {
        cached = this.routes[a.id] = { end: { ...goal }, path: route(this.p, a, goal), frame: this.frame }
      }
      if (cached.path.length && dist(cached.path[0], a) < 0.18) cached.path.shift()
      target = cached.path[0] || goal
    }
    const d = dist(target, a) || 1
    move(this.p, a, { x: (target.x - a.x) / d, z: (target.z - a.z) / d }, Math.min(d, a.speed / 30))
  }
  step(input: Input) {
    this.frame++
    this.events = []
    this.hint = ''
    this.failure = ''
    this.moving.clear()
    const actors = this.p.objects.filter((o) => mobile(o) && o.visible),
      drive = this.obj(this.riders[this.hero.id]?.car) || this.hero
    for (const a of actors) {
      if (this.riders[a.id]) continue
      const before = { x: a.x, z: a.z }
      if (a === drive && (a === this.hero || input.x || input.z || a.job === '待命')) move(this.p, a, input)
      else this.navigate(a)
      if (dist(before, a) > 0.001) this.moving.add(a.id)
    }
    this.syncSeats()
    const options: { o: Entity; b: Block; d: number }[] = []
    for (const o of this.p.objects) {
      if (!o.visible) continue
      if (
        o.rules.some((r) => r.event === '定时') ||
        this.p.rules.some((r) => r.event === '定时' && (r.source === o.id || (!r.source && o === this.hero)))
      )
        this.emit(o, '定时')
      for (const b of o.blocks) {
        if (!b.enabled) continue
        this.work(o, b)
        if (['运输', '携带'].includes(b.kind) || (b.from && ['兑换', '消耗'].includes(b.kind))) continue
        const pt = b.point
        let occupied = false
        for (const a of actors) {
          if (a === o || (pt.who && pt.who !== a.id && pt.who !== a.kind)) continue
          const aboard = this.riders[a.id]
          if (
            (aboard && !(b.kind === '下车' && aboard.car === o.id)) ||
            (!aboard && b.kind === '下车') ||
            (b.kind === '上车' && !this.ready('board' + a.id))
          )
            continue
          const key = b.id + a.id
          if (!aboard && !inside(o, pt, a)) {
            if (this.entries[key]) {
              if (pt.finish && pt.trigger === '自动' && this.frame - this.entries[key] >= pt.stay * 30)
                this.act(o, b, a)
              this.emit(o, '离开', 1, a, b)
              delete this.entries[key]
            }
            continue
          }
          if (occupied && pt.queue) continue
          occupied = true
          if (!this.entries[key]) {
            this.entries[key] = this.frame
            this.emit(o, '到达', 1, a, b)
          }
          if (b.kind === '升级' && a !== this.hero) continue
          if (this.frame - this.entries[key] < pt.stay * 30) continue
          if (a === this.hero && pt.trigger === '按键') options.push({ o, b, d: dist(world(o, pt), a) })
          else if (
            pt.trigger !== '事件' &&
            (!pt.finish || aboard) &&
            (a === this.hero || a.kind === 'car' || ['搬运', '排队', '乘车', '自定义'].includes(a.job))
          ) {
            if (a.job === '搬运' && ![a.from, a.to].includes(o.id)) continue
            if (
              a.job === '乘车' &&
              ((!aboard && a.from !== o.id) || (aboard && a.to && dist(o, this.obj(a.to) || o) > 2))
            )
              continue
            if (b.kind !== '升级') this.act(o, b, a)
          }
        }
      }
    }
    const used = new Set<string>()
    for (const { o, b } of options.sort((a, b) => a.d - b.d)) {
      const k = b.point.key.toUpperCase(),
        l = b.levels[this.levels[b.id]]
      const balance = b.currency === '金币' ? this.p.money : this.amount(bag(this.hero), b.currency)
      if (!this.hint)
        this.hint =
          k +
          ' · ' +
          o.name +
          ' ' +
          b.kind +
          (b.kind === '升级'
            ? l
              ? '  ' +
                l.cost +
                '  · 容量 +' +
                l.capacity +
                ' 速度 +' +
                l.speed +
                ' 批量 +' +
                l.batch +
                (l.cost > balance ? '  还差 ' + (l.cost - balance) : '')
              : ' · 已满级'
            : '')
      if (!used.has(k) && input.keys.includes(k) && !this.previous.includes(k)) {
        this.emit(o, '按键', 1, this.hero, b)
        this.act(o, b, this.hero)
        used.add(k)
      }
    }
    this.previous = input.keys
    for (const token of input.events || []) {
      const o = this.p.objects.find((a) => a.blocks.some((b) => b.id === token)),
        b = o?.blocks.find((b) => b.id === token)
      if (o && b?.enabled) {
        if (b.kind === '生产') this.produce(o, b)
        else this.act(o, b, this.hero)
      }
    }
    for (const o of this.p.objects)
      for (const b of o.blocks)
        if (capacity(b)) {
          const key = 'full' + b.id,
            full = this.amount(b) >= b.capacity
          if (full && !this.entries[key]) {
            this.entries['since' + b.id] = this.frame
            this.emit(o, '满仓', this.amount(b), o, b)
          }
          if (!full) delete this.entries['since' + b.id]
          this.entries[key] = Number(full)
        }
    this.bursts = this.bursts
      .filter((e) => this.frame - e.frame < Math.max(1, 30 * e.rule.duration))
      .slice(-256)
    for (const e of this.bursts.slice()) {
      if (e.frame !== this.frame) continue
      const o = this.obj(e.owner)!,
        r = e.rule,
        b = o.blocks.find((b) => b.id === r.link)
      if (r.action === '执行功能' && b?.enabled) {
        if (b.kind === '生产') this.produce(o, b)
        else this.act(o, b, this.hero)
      }
      if (r.action.endsWith('传送带'))
        for (const k of o.blocks) if (k.kind === '运输') k.running = r.action === '启动传送带'
      if (r.action === '切换任务') o.job = r.task
      if (r.action === '寻路') {
        o.job = '跟随'
        o.to = r.link
      }
    }
    this.syncSeats()
    for (const o of this.p.objects)
      for (const b of o.blocks)
        if (b.stack === '自由碰撞' && b.display !== '隐藏') {
          this.piles[b.id] = settle(b, this.piles[b.id] || [], this.amount(b))
        }
  }
}
export function replay(p: Project, inputs: Input[], end = inputs.length) {
  const sim = new Simulation(p),
    events: Cue[] = []
  for (let i = 0; i < end && i < inputs.length; i++) {
    sim.step(inputs[i])
    events.push(...sim.events.filter((e) => e.event !== '定时'))
  }
  return { sim, events }
}
