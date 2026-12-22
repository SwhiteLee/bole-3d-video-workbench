import {
  blank,
  entity,
  block,
  rule,
  resource,
  actions,
  kinds,
  clamp,
  id,
  segments,
  type Asset,
  type Project,
} from './model.ts'
export function download(name: string, data: Blob) {
  const url = URL.createObjectURL(data),
    a = document.createElement('a')
  a.download = name
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function referencedAssetIds(p: Project) {
  const used = new Set<string>()
  const add = (value: unknown) => {
    if (typeof value === 'string' && value) used.add(value)
  }
  for (const r of p.resources) add(r.model)
  for (const l of p.layers) add(l.image)
  for (const o of p.objects) {
    add(o.model)
    for (const b of o.blocks) {
      add(b.corner)
      add(b.runClip)
      add(b.stopClip)
    }
    for (const r of o.rules) {
      add(r.image)
      add(r.sound)
    }
  }
  for (const r of p.rules) {
    add(r.image)
    add(r.sound)
  }
  return used
}
export const saveFile = (p: Project) => {
  const used = referencedAssetIds(p)
  const copy = structuredClone(p)
  copy.assets = p.assets.filter((a) => a.builtIn || used.has(a.id))
  download(p.name + '.bole', new Blob([JSON.stringify(copy)], { type: 'application/json' }))
}
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('bole-video-workbench-v1', 2)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('projects')) req.result.createObjectStore('projects')
      if (!req.result.objectStoreNames.contains('assets')) req.result.createObjectStore('assets')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export async function assetLibrary(next?: Asset) {
  const db = await database()
  return new Promise<Asset[] | undefined>((resolve, reject) => {
    const t = db.transaction('assets', next ? 'readwrite' : 'readonly')
    const s = t.objectStore('assets')
    const r = next ? s.put(next, next.id) : s.getAll()
    t.oncomplete = () => {
      db.close()
      resolve(next ? undefined : (r.result as Asset[]))
    }
    t.onabort = () => {
      db.close()
      reject(t.error)
    }
  })
}
export async function removeLibraryAsset(assetId: string) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const t = db.transaction('assets', 'readwrite')
    t.objectStore('assets').delete(assetId)
    t.oncomplete = () => {
      db.close()
      resolve()
    }
    t.onabort = () => {
      db.close()
      reject(t.error)
    }
  })
}
export function mergeLibraryAssets(project: Project, assets: Asset[]) {
  const known = new Set(project.assets.map((a) => a.id))
  project.assets.push(...assets.filter((a) => !known.has(a.id)))
  return project
}
export async function draft(project?: Project) {
  const db = await database()
  return new Promise<Project | undefined>((resolve, reject) => {
    const t = db.transaction('projects', project ? 'readwrite' : 'readonly'),
      s = t.objectStore('projects')
    const r = project ? s.put(project, 'draft') : s.get('draft')
    t.oncomplete = () => {
      db.close()
      resolve(project ? undefined : r.result)
    }
    t.onabort = () => {
      db.close()
      reject(t.error)
    }
  })
}
const fail = (s = '工程结构无效'): never => {
  throw Error(s)
}
const safe = (id: string) => typeof id === 'string' && id.length > 0 && !(id in Object.prototype)
export function glb(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== bytes.byteLength ||
    view.getUint32(16, true) !== 0x4e4f534a
  )
    fail('仅支持完整的 GLB 2.0 模型')
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))))
  for (const ref of [...(json.buffers || []), ...(json.images || [])])
    if (ref.uri && !/^data:(image\/(png|jpeg|webp)|application\/octet-stream);base64,/.test(ref.uri))
      fail('模型含外部资源，请导出自包含 GLB')
  if (
    json.extensionsUsed?.some((x: string) =>
      [
        'KHR_draco_mesh_compression',
        'EXT_meshopt_compression',
        'KHR_texture_basisu',
        'KHR_interactivity',
        'MSFT_audio_emitter',
      ].includes(x),
    )
  )
    fail('请使用内嵌 PNG/JPEG 的非压缩 GLB')
  if (!json.meshes?.length) fail('模型没有可显示网格')
  const bones = [
    ...new Set<string>(
      (json.skins || []).flatMap((s: { joints: number[] }) =>
        s.joints.map((j) => json.nodes[j].name).filter(Boolean),
      ),
    ),
  ]
  const clips: string[] = (json.animations || []).map(
    (a: { name: string }, i: number) => a.name || 'animation' + i,
  )
  const positions = json.meshes
    .flatMap((m: any) => m.primitives.map((p: any) => json.accessors[p.attributes.POSITION]))
    .filter((a: any) => a?.min && a?.max)
  const bounds = positions.length
    ? [0, 1, 2].map(
        (i) =>
          Math.max(...positions.map((a: any) => a.max[i])) - Math.min(...positions.map((a: any) => a.min[i])),
      )
    : []
  return { bones, clips, bounds }
}
export function binary(data: string) {
  return Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0))
}
const patterns = {
  model: /^data:(application\/octet-stream|model\/gltf-binary);base64,/,
  image: /^data:image\/(jpeg|png|webp);base64,/,
  audio: /^data:audio\/(mpeg|wav|x-wav|ogg|mp4);base64,/,
}
export async function readAsset(file: File, type: Asset['type']): Promise<Asset> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
  const uri = type === 'model' ? data.replace(/^data:.*?;/, 'data:model/gltf-binary;') : data
  if (!patterns[type].test(uri)) fail('素材类型不支持')
  return {
    id: id(),
    name: file.name,
    type,
    data: uri,
    ...(type === 'model' ? glb(binary(uri)) : { bones: [], clips: [], bounds: [] }),
    category: type === 'model' ? '交互对象' : type === 'audio' ? '音效' : '图片',
    tags: type === 'model' ? ['prop'] : [],
    defaultSize: 1,
    defaultYaw: 0,
    defaultPitch: 0,
    defaultRoll: 0,
    origin: '底部',
  }
}
export function parseProject(raw: string): Project {
  const p: Project = JSON.parse(raw, (k, v) => {
    if (
      ['__proto__', 'prototype', 'constructor'].includes(k) ||
      (typeof v === 'number' && !Number.isFinite(v))
    )
      fail()
    return v
  })
  if (!p || p.version !== 1 || p.format !== 'bole-video') fail('请选择由新版工作台保存的 .bole 工程')
  if (!Array.isArray(p.objects) || p.objects.filter((o) => o.kind === 'hero').length !== 1)
    fail('工程需要一名主角')
  const defaults = blank()
  const result = { ...defaults, ...p }
  result.assets = [
    ...defaults.assets,
    ...(p.assets || []).filter((asset) => !defaults.assets.some((base) => base.id === asset.id)),
  ]
  result.width = clamp(result.width, 4, 512)
  result.depth = clamp(result.depth, 4, 512)
  const ids = new Set<string>()
  function check(value: string) {
    if (!safe(value) || ids.has(value)) fail('标识重复或无效')
    ids.add(value)
  }
  for (const a of result.assets) {
    check(a.id)
    if (!a.builtIn && (!Object.hasOwn(patterns, a.type) || !patterns[a.type].test(a.data)))
      fail('内嵌素材无效')
    if (!a.builtIn && a.type === 'model') Object.assign(a, glb(binary(a.data)))
    a.category ||= a.type === 'model' ? '交互对象' : a.type === 'audio' ? '音效' : '图片'
    a.tags ||= a.type === 'model' ? ['prop'] : []
    a.defaultSize ||= 1
    a.origin ||= '底部'
  }
  result.resources = result.resources.map((r) => {
    check(r.id)
    return { ...resource(), ...r }
  })
  result.objects = result.objects.map((o) => {
    if (!Object.hasOwn(kinds, o.kind)) fail()
    check(o.id)
    const base = entity(o.kind)
    const merged = { ...base, ...o, collision: { ...base.collision, ...o.collision } }
    merged.pathCuts = Array.isArray(merged.pathCuts)
      ? [...new Set(merged.pathCuts.filter((i: unknown) => Number.isInteger(i) && (i as number) >= 0))]
      : []
    merged.blocks = merged.blocks.map((b) => {
      check(b.id)
      if (!actions.includes(b.kind)) fail()
      const defaults = block(b.kind)
      return {
        ...defaults,
        ...b,
        point: { ...defaults.point, ...b.point },
        mount: { ...defaults.mount, ...b.mount },
        emitter: { ...defaults.emitter, ...b.emitter },
      }
    })
    merged.rules = merged.rules.map((r) => ({ ...rule(), ...r }))
    return merged
  })
  result.rules = result.rules.map((r) => ({ ...rule(), ...r }))
  for (const t of result.takes) {
    t.events ??= []
    t.cameras ??= []
    if (!Array.isArray(t.inputs)) fail()
  }
  validateProject(result)
  return result
}
function validateProject(p: Project) {
  const failField = (label: string) => fail('工程字段无效 · ' + label)
  const number = (v: unknown, label: string, min = -100000, max = 100000) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) failField(label)
  }
  const point = (q: { x: number; z: number }) => {
    number(q.x, 'X')
    number(q.z, 'Z')
  }
  const checkCamera = (q: Project['cam']) => {
    point(q)
    number(q.tilt, '镜头俯仰', 1, 89)
    number(q.zoom, '取景范围', 0.01, 1000)
    number(q.yaw, '镜头角度')
  }
  const text = (s: unknown) => {
    if (typeof s !== 'string') failField('名称')
  }
  const color = (s: string) => {
    if (!/^#[\da-f]{6}$/i.test(s)) failField('颜色')
  }
  checkCamera(p.cam)
  text(p.name)
  number(p.money, '货币', 0, 1e10)
  number(p.width, '地图宽度', 4, 512)
  number(p.depth, '地图深度', 4, 512)
  color(p.ground)
  color(p.bg)
  for (const a of p.objects) {
    point(a)
    text(a.name)
    color(a.color)
    number(a.size, '模型大小', 0.001)
    number(a.speed, '移动速度', 0, 500)
    for (const s of [a, a.collision]) {
      point(s)
      number(s.y, '高度')
      number(s.yaw, '方向')
      for (const k of ['w', 'd', 'h'] as const) number(s[k], '体积', 0.001)
    }
    for (const q of a.path) point(q)
    for (const cut of a.pathCuts || [])
      if (!Number.isInteger(cut) || cut < 0 || cut >= Math.max(0, segments(a.path).length - 1)) failField('传送带分段')
    for (const b of a.blocks) {
      point(b.point)
      text(b.point.key)
      for (const k of ['capacity', 'batch', 'cost', 'reward', 'rows', 'cols', 'layers'] as const) {
        number(b[k], k, 1, 1000000)
        if (!Number.isInteger(b[k])) failField(k)
      }
      for (const k of ['interval', 'rateIn', 'rateOut', 'radius', 'range'] as const) number(b[k], k, 0.001)
      for (const l of b.levels) {
        number(l.cost, '升级费用', 0, 1e9)
        number(l.speed, '速度升级', 0)
        number(l.batch, '批量升级', 0)
        number(l.capacity, '容量升级', 0)
      }
      for (const s of b.seats) point(s)
    }
  }
  for (const r of [...p.rules, ...p.objects.flatMap((o) => o.rules)]) {
    text(r.text)
    number(r.duration, '事件时长', 0.001)
    number(r.count, '粒子个数', 0, 1000)
    point(r.pos)
  }
  for (const r of p.resources) {
    point(r)
    text(r.name)
    number(r.size, '资源大小', 0.001)
  }
  for (const l of p.layers) {
    text(l.name)
    number(l.opacity, '图层透明度', 0, 1)
    number(l.tile, '平铺尺寸', 0.001)
    for (const s of l.strokes) {
      point(s)
      number(s.r, '笔刷半径', 0.001)
    }
  }
  for (const t of p.takes) {
    text(t.name)
    for (const c of t.cameras) checkCamera(c)
    for (const i of t.inputs) {
      point(i)
      if (!Array.isArray(i.keys) || i.keys.some((k) => typeof k !== 'string')) failField('录制按键')
    }
  }
}
