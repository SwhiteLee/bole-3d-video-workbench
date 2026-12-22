export const kinds = {
  hero: '主角',
  npc: 'NPC',
  car: '载具',
  maker: '生产设备',
  store: '仓库',
  shop: '兑换台',
  belt: '传送带',
  deck: '平台',
  ramp: '斜坡',
  prop: '装饰模型',
  fx: '特效',
}
export type Kind = keyof typeof kinds
export const actions = [
  '携带',
  '生产',
  '存储',
  '加工',
  '消耗',
  '兑换',
  '运输',
  '升级',
  '上车',
  '下车',
] as const
export type Action = (typeof actions)[number]
export const triggers = [
  '到达',
  '离开',
  '按键',
  '定时',
  '生产',
  '接收',
  '交付',
  '消耗',
  '兑换',
  '加工开始',
  '加工完成',
  '满仓',
  '上车',
  '下车',
  '升级成功',
  '升级失败',
  '到达路点',
  '失败',
]
export const effects = [
  '文字',
  '弹窗',
  '粒子',
  '图片',
  '序列帧',
  '动画',
  '音效',
  '摇晃',
  '坍塌',
  '溢出',
  '溃散',
  '执行功能',
  '启动传送带',
  '停止传送带',
  '切换任务',
  '寻路',
]
export const jobs = ['待命', '巡逻', '搬运', '排队', '乘车', '跟随', '自定义']
export const poses = [
  '待机',
  '行走',
  '持物待机',
  '持物移动',
  '接收',
  '交付',
  '加工开始',
  '升级成功',
  '上车',
  '下车',
  '运行',
  '停止',
  '自定义',
]
export type XY = { x: number; z: number }
export const id = () => crypto.randomUUID() as string
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const round = (n: number) => Math.round(n * 100) / 100
export const rad = Math.PI / 180
export const loc = (x = 0, z = 0, y = 0, yaw = 0) => ({ x, y, z, yaw })
export const transform = () => ({ ...loc(), size: 1, pitch: 0, roll: 0 })
export function world(o: ReturnType<typeof loc>, a: XY & { y?: number; yaw?: number }) {
  const s = Math.sin(o.yaw * rad),
    c = Math.cos(o.yaw * rad)
  return loc(o.x + a.x * c + a.z * s, o.z + a.z * c - a.x * s, o.y + (a.y || 0), o.yaw + (a.yaw || 0))
}
export function local(o: ReturnType<typeof loc>, a: XY) {
  return world(loc(0, 0, 0, -o.yaw), { x: a.x - o.x, z: a.z - o.z })
}
export const camera = () => ({ x: 0, z: 0, y: 0, yaw: 0, tilt: 44, zoom: 19, follow: false })
export type CameraData = ReturnType<typeof camera>
export function level() {
  return { cost: 20, capacity: 5, speed: 0.5, batch: 1, model: '', clip: '' }
}
export const seat = () => ({ ...loc(0, 0, 0.66), npc: '' })
export function block(kind: Action, res = 'wood') {
  return {
    id: id(),
    kind,
    enabled: true,
    resource: kind === '携带' ? '*' : res,
    input: res,
    from: '',
    to: '',
    rewardTo: '',
    initial: 0,
    capacity: kind === '携带' ? 8 : 18,
    shared: true,
    batch: 1,
    cost: 1,
    reward: 10,
    interval: 1,
    speed: 2,
    rateIn: 4,
    rateOut: 4,
    allIn: false,
    allOut: false,
    mode: '自动',
    overflow: '暂停生产',
    direction: '双向',
    currency: '金币',
    levels: [level(), level()],
    running: true,
    corner: '',
    runClip: '',
    stopClip: '',
    point: {
      ...loc(0, -1.65),
      radius: 1.25,
      depth: 1,
      shape: '圆形',
      trigger: ['升级', '兑换', '上车', '下车'].includes(kind) ? '按键' : '自动',
      key: kind === '升级' ? 'U' : 'E',
      who: '',
      stay: 0,
      queue: false,
      finish: false,
    },
    stack: kind === '携带' ? '向上' : '矩阵',
    display: '资源模型',
    mount: { ...loc(0, -0.38, 0.85), bone: '', gap: 0.28 },
    cols: 3,
    rows: 2,
    layers: 5,
    gapX: 0.5,
    gapZ: 0.48,
    gapY: 0.34,
    axis: '正向',
    full: '摇晃',
    emitter: loc(0, 0, 0.35),
    power: 1,
    spread: 0.8,
    range: 1.3,
    radius: 0.2,
    seats: [seat()],
    group: '',
    note: '',
  }
}
export type Block = ReturnType<typeof block>
export function rule() {
  return {
    id: id(),
    event: '接收',
    source: '',
    block: '',
    test: '总是',
    value: 1,
    resource: 'wood',
    target: '',
    action: '粒子',
    link: '',
    task: '待命',
    clip: '',
    mode: '单次',
    speed: 1,
    period: 2,
    delay: 0,
    duration: 0.9,
    text: '+{数量}',
    image: '',
    sound: '',
    frames: 1,
    size: 1,
    count: 12,
    range: 1.2,
    pos: loc(0, 0, 2),
    group: '',
    note: '',
  }
}
export type Rule = ReturnType<typeof rule>
export function entity(kind: Kind, x = 0, z = 0, name = kinds[kind] as string, model = '') {
  const mobile = ['hero', 'npc', 'car'].includes(kind),
    terrain = ['deck', 'ramp'].includes(kind)
  const [w, d, h] = {
    hero: [0.66, 0.66, 1.65],
    npc: [0.66, 0.66, 1.5],
    car: [1.6, 2.6, 1.35],
    maker: [2.7, 2.4, 2.9],
    shop: [3, 2.4, 2.6],
    store: [2.6, 2.4, 1.25],
    deck: [4, 4, 1],
    ramp: [3, 4, 1],
    belt: [1, 1, 0.55],
    prop: [1.1, 1.1, 2.5],
    fx: [1, 1, 1],
  }[kind]
  const initial: Partial<Record<Kind, Action[]>> = {
    hero: ['携带'],
    npc: ['携带'],
    car: ['携带', '上车', '下车'],
    maker: ['生产'],
    store: ['存储'],
    shop: ['兑换'],
    belt: ['运输'],
  }
  return {
    id: id(),
    kind,
    name,
    model,
    ...transform(),
    x,
    z,
    w,
    d,
    h,
    face: 0,
    color: kind === 'npc' ? '#e66538' : '#3485da',
    visible: true,
    group: '',
    walk: terrain,
    speed: mobile ? 4 : 0,
    collision: {
      enabled: !terrain && !['fx', 'belt'].includes(kind),
      shape: mobile ? '圆柱体' : '盒体',
      w,
      d,
      h,
      ...loc(),
    },
    blocks: (initial[kind] || []).map((k) => block(k)),
    rules: [] as Rule[],
    clips: {} as Record<string, string>,
    job: '待命',
    alternate: '待命',
    after: '继续',
    from: '',
    to: '',
    path:
      kind === 'belt'
        ? [
            { x, z },
            { x: x + 3, z },
          ]
        : ([] as XY[]),
    pathCuts: [] as number[],
    auto: true,
    note: '',
  }
}
export type Entity = ReturnType<typeof entity>
export function resource(name = '原木', model = 'log', role = '原料') {
  return { id: id(), name, model, role, ...transform(), size: 0.48, color: '#eeac4a', clip: '' }
}
export type Resource = ReturnType<typeof resource>
export type Asset = {
  id: string
  name: string
  type: 'model' | 'audio' | 'image'
  data: string
  clips: string[]
  bones: string[]
  bounds: number[]
  builtIn?: boolean
  category?: '内置素材' | '交互对象' | '运输与地形' | '装饰与表现' | '资源模型' | '音效' | '图片'
  tags?: Kind[]
  modelKey?: string
  defaultSize?: number
  defaultYaw?: number
  defaultPitch?: number
  defaultRoll?: number
  origin?: '底部' | '中心' | '原始'
}
export function builtinAssets(): Asset[] {
  const items: [string, string, Kind[], Asset['category']][] = [
    ['fox', '狐狸角色', ['hero', 'npc'], '内置素材'],
    ['maker', '松木加工厂', ['maker', 'prop'], '内置素材'],
    ['store', '木材仓库', ['store', 'prop'], '内置素材'],
    ['shop', '海湾商店', ['shop', 'prop'], '内置素材'],
    ['car', '小型载具', ['car'], '内置素材'],
    ['belt', '传送带直段', ['belt'], '内置素材'],
    ['deck', '平台', ['deck', 'prop'], '内置素材'],
    ['ramp', '斜坡', ['ramp', 'prop'], '内置素材'],
    ['pine', '云杉', ['prop'], '内置素材'],
    ['oak', '阔叶树', ['prop'], '内置素材'],
    ['rock', '山石', ['prop'], '内置素材'],
    ['bush', '花丛', ['prop'], '内置素材'],
    ['lamp', '路灯', ['prop'], '内置素材'],
    ['fence', '木围栏', ['prop'], '内置素材'],
    ['crate', '货箱', ['prop', 'store'], '内置素材'],
    ['fx', '粒子表现', ['fx'], '内置素材'],
    ['log', '原木模型', ['prop'], '资源模型'],
    ['plank', '木板模型', ['prop'], '资源模型'],
    ['coin', '金币模型', ['prop'], '资源模型'],
  ]
  return items.map(([id, name, tags, category]) => ({
    id: 'builtin:' + id,
    name,
    type: 'model',
    data: '',
    clips: [],
    bones: [],
    bounds: [],
    builtIn: true,
    category,
    tags,
    defaultSize: 1,
    defaultYaw: 0,
    defaultPitch: 0,
    defaultRoll: 0,
    origin: '底部',
    modelKey: id,
  }))
}
export type Layer = {
  id: string
  name: string
  water: boolean
  image: string
  color: string
  opacity: number
  tile: number
  visible?: boolean
  locked?: boolean
  fill?: boolean
  fillOpacity?: number
  strokes: { x: number; z: number; r: number; erase: boolean; feather?: number; opacity?: number }[]
}
export type Input = { x: number; z: number; keys: string[]; events?: string[] }
export type Cue = { frame: number; owner: string; event: string; n: number; actor: string }
export type Take = {
  id: string
  name: string
  inputs: Input[]
  events: Cue[]
  cameras: (CameraData & { frame: number })[]
}
export function blank() {
  const hero = entity('hero')
  hero.id = 'hero'
  return {
    format: 'bole-video',
    version: 1,
    name: '未命名工程',
    width: 100,
    depth: 100,
    bg: '#74cddc',
    ground: '#aad476',
    money: 60,
    cam: camera(),
    objects: [hero],
    assets: builtinAssets(),
    resources: [
      { ...resource(), id: 'wood' },
      { ...resource('木板', 'plank', '成品'), id: 'board' },
      { ...resource('金币', 'coin', '货币'), id: 'coin' },
    ],
    layers: [] as Layer[],
    groups: [] as { id: string; name: string }[],
    takes: [] as Take[],
    rules: [] as Rule[],
    notes: '',
    graph: {} as Record<string, { x: number; y: number }>,
    folders: [] as { name: string; note: string; closed: boolean }[],
  }
}
export type Project = ReturnType<typeof blank>
export type Proposal = {
  description: string
  changes: { object: string; resource?: string; point?: string; node: Block | Rule }[]
}
export function sample() {
  const p = blank(),
    hero = p.objects[0]
  Object.assign(p, {
    name: '松木湾工坊',
    width: 22,
    depth: 17,
    ground: '#a4cf65',
    bg: '#69c8cf',
    cam: { ...camera(), yaw: 22, tilt: 39, zoom: 19 },
  })
  function add(k: Kind, x: number, z: number, name: string, m = '') {
    const o = entity(k, x, z, name, m)
    p.objects.push(o)
    return o
  }
  Object.assign(hero, { z: -2.5, name: '小林 · 主角', yaw: 160 })
  const mill = add('maker', -5, 2, '松木加工厂'),
    belt = add('belt', -3.5, 2, '原木输送线'),
    store = add('store', 1.8, 2, '木材仓库'),
    shop = add('shop', 5, -2, '海湾商店')
  mill.blocks[0].initial = 3
  mill.blocks[0].interval = 1.5
  mill.blocks.push(block('升级'))
  belt.path = [
    { x: -3.5, z: 2 },
    { x: 0.5, z: 2 },
  ]
  Object.assign(belt.blocks[0], { from: mill.id, to: store.id, speed: 1.65 })
  Object.assign(store.blocks[0], { initial: 7, direction: '取出' })
  store.blocks[0].point.z = -1.7
  shop.blocks[0].point.x = -1.8
  shop.blocks[0].point.z = 0
  shop.blocks[0].resource = 'coin'
  shop.rules.push(
    { ...rule(), event: '兑换', action: '文字', text: '+{数量} 金币' },
    { ...rule(), event: '兑换', pos: loc(0, -1, 2.5) },
  )
  hero.rules.push({ ...rule(), action: '文字' })
  const npc = add('npc', -4, -2.5, '巡场员')
  Object.assign(npc, {
    speed: 1.5,
    job: '巡逻',
    path: [
      { x: -6, z: -3 },
      { x: -2, z: -2 },
    ],
  })
  const group = id()
  p.groups.push({ id: group, name: '海湾植被与围栏' })
  function prop(x: number, z: number, m: string, n: string, s = 1, yaw = 0) {
    const a = add('prop', x, z, n, m)
    Object.assign(a, { group, size: s, yaw })
    Object.assign(a.collision, { w: s, d: s, enabled: ['pine', 'oak', 'rock'].includes(m), shape: '圆柱体' })
  }
  for (let i = 0; i < 15; i++)
    prop(
      -9.7 + i * 1.4,
      6.5 + Math.sin(i * 8) * 0.65,
      i % 3 ? 'pine' : 'oak',
      i % 3 ? '云杉' : '阔叶树',
      0.8 + ((i * 7) % 9) / 11,
    )
  for (const [x, z, s] of [
    [-8, 3, 1.4],
    [-9, 0, 1.6],
    [-8, -1, 1],
    [-9, -5, 1.45],
    [-7.7, -6, 1.05],
    [8, 2, 1.25],
    [9, 0, 1.6],
    [7, 4, 1],
    [8, -5, 1.3],
    [9, -5.7, 1.5],
    [-4, -7, 0.9],
  ])
    prop(x, z, s > 1.35 ? 'oak' : 'pine', '林木', s)
  for (let i = 0; i < 7; i++) prop(-6 + i * 2, 4.6, 'fence', '木围栏')
  for (let i = 0; i < 4; i++) prop(-6 + i * 2, -5.7, 'fence', '木围栏')
  for (let i = 0; i < 36; i++) {
    const x = ((i * 5.34) % 18) - 9,
      z = Math.cos(i * 9.2) * 6.8
    if (Math.abs(z) > 4.7 || Math.abs(x) > 6.7)
      prop(x, z, i % 3 ? 'bush' : 'rock', i % 3 ? '花丛' : '山石', 0.64 + (i % 7) * 0.1)
  }
  for (const [x, z] of [
    [-6.8, -2],
    [3.6, 3],
    [4.6, -5.7],
    [6, 1],
  ])
    prop(x, z, 'lamp', '路灯')
  const path: Layer = {
    id: id(),
    name: '碎石小径',
    water: false,
    image: '',
    color: '#f0ca87',
    opacity: 1,
    tile: 3,
    strokes: [],
  }
  for (let j = 0; j <= 64; j++) {
    const x = -7 + j / 5
    path.strokes.push({ x, z: -1.6 + Math.sin(x * 0.6) * 0.45, r: 1.23, erase: false })
  }
  for (let j = 0; j <= 16; j++) path.strokes.push({ x: 1.8, z: -1.4 + j / 5, r: 1.18, erase: false })
  p.layers.push(path)
  return p
}
export function segments(path: XY[]) {
  const out: XY[] = []
  for (const p of path) {
    const a = out.at(-1)
    if (a && a.x !== p.x && a.z !== p.z) out.push({ x: p.x, z: a.z })
    if (!a || a.x !== p.x || a.z !== p.z) out.push(p)
  }
  return out
}
export type BeltPoint = XY & { corner?: boolean; segment?: number }
export const beltRadius = (size = 1) => Math.max(0.72 * size, 0.42)
export function beltPath(path: XY[], radius = 0.42, segmentOffset = 0): BeltPoint[] {
  const raw = segments(path)
  if (raw.length < 2) return raw
  const out: BeltPoint[] = [{ ...raw[0], segment: segmentOffset }]
  for (let i = 1; i < raw.length - 1; i++) {
    const prev = raw[i - 1],
      point = raw[i],
      next = raw[i + 1]
    const l1 = dist(prev, point),
      l2 = dist(point, next)
    const d1 = { x: (point.x - prev.x) / Math.max(l1, 0.001), z: (point.z - prev.z) / Math.max(l1, 0.001) }
    const d2 = { x: (next.x - point.x) / Math.max(l2, 0.001), z: (next.z - point.z) / Math.max(l2, 0.001) }
    const turn = Math.abs(d1.x * d2.z - d1.z * d2.x) > 0.5
    if (!turn) {
      out.push({ ...point, segment: segmentOffset + i - 1 })
      continue
    }
    const r = Math.min(radius, l1 / 2, l2 / 2)
    const entry = { x: point.x - d1.x * r, z: point.z - d1.z * r }
    const exit = { x: point.x + d2.x * r, z: point.z + d2.z * r }
    const center = { x: entry.x + d2.x * r, z: entry.z + d2.z * r }
    const start = Math.atan2(entry.z - center.z, entry.x - center.x)
    let end = Math.atan2(exit.z - center.z, exit.x - center.x)
    const cross = d1.x * d2.z - d1.z * d2.x
    if (cross > 0) while (end < start) end += Math.PI * 2
    else while (end > start) end -= Math.PI * 2
    out.push({ ...entry, corner: true, segment: segmentOffset + i - 1 })
    const count = 8
    for (let j = 1; j <= count; j++) {
      const t = j / count,
        angle = start + (end - start) * t
      out.push({
        x: center.x + Math.cos(angle) * r,
        z: center.z + Math.sin(angle) * r,
        corner: true,
        segment: segmentOffset + (j <= count / 2 ? i - 1 : i),
      })
    }
  }
  out.push({ ...raw.at(-1)!, segment: segmentOffset + raw.length - 2 })
  return out
}
export function beltChunks(path: XY[], cuts: number[] = [], radius = 0.42) {
  const raw = segments(path)
  if (raw.length < 2) return [] as BeltPoint[][]
  const cut = new Set(cuts.filter((i) => Number.isInteger(i) && i >= 0 && i < raw.length - 1))
  const chunks: BeltPoint[][] = []
  let start = 0
  for (let i = 0; i < raw.length - 1; i++) {
    if (!cut.has(i)) continue
    if (i + 1 - start >= 2) chunks.push(beltPath(raw.slice(start, i + 1), radius, start))
    start = i + 1
  }
  if (raw.length - start >= 2) chunks.push(beltPath(raw.slice(start), radius, start))
  return chunks
}
export function alongChunks(chunks: XY[][], at: number) {
  let remaining = Math.max(0, at),
    length = 0,
    last = loc(chunks[0]?.[0]?.x, chunks[0]?.[0]?.z)
  for (const chunk of chunks) {
    const current = along(chunk, 0)
    length += current.length
    if (remaining <= current.length) return { length: chunks.reduce((sum, q) => sum + along(q, 0).length, 0), pos: along(chunk, remaining).pos }
    remaining -= current.length
    last = along(chunk, current.length).pos
  }
  return { length, pos: last }
}
export const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.z - b.z)
export function along(path: XY[], at: number) {
  let length = 0,
    pos = loc(path[0]?.x, path[0]?.z)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      d = dist(a, b)
    if (!d) continue
    if (at >= length) {
      const t = clamp((at - length) / d, 0, 1)
      pos = loc(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0, Math.atan2(b.x - a.x, b.z - a.z) / rad)
    }
    length += d
  }
  return { length, pos }
}
