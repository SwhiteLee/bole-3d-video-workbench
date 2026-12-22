import { local, world, dist, rad, clamp, type XY, type Project, type Entity } from './model.ts'
export function floor(p: Project, a: XY) {
  let y = 0
  for (const o of p.objects)
    if (o.visible && o.walk) {
      const q = local(o, a),
        d = o.d * o.size,
        w = o.w * o.size
      if (Math.abs(q.x) <= w / 2 && Math.abs(q.z) <= d / 2)
        y = Math.max(y, o.y + o.h * o.size * (o.kind === 'ramp' ? q.z / d + 0.5 : 1))
    }
  return y
}
export function overlaps(o: Entity, a: XY, y: number, h: number, r: number) {
  const c = o.collision,
    b = world(o, c)
  if (!c.enabled || b.y >= y + h - 0.001 || b.y + c.h <= y + 0.001) return false
  const v = local(b, a),
    w = c.w / 2,
    d = c.d / 2
  if (c.shape === '圆柱体') return (v.x / (w + r)) ** 2 + (v.z / (d + r)) ** 2 < 1
  if (c.shape === '胶囊体') {
    const k = Math.min(w, d)
    return Math.hypot(Math.max(0, Math.abs(v.x) - w + k), Math.max(0, Math.abs(v.z) - d + k)) < r + k
  }
  return Math.hypot(Math.max(0, Math.abs(v.x) - w), Math.max(0, Math.abs(v.z) - d)) < r
}
export function canMove(p: Project, o: Entity, q: XY, y = o.y, skip = '') {
  const c = o.collision,
    r = c.enabled ? Math.min(c.w, c.d) / 2 : 0.01
  if (Math.abs(q.x) > p.width / 2 - r || Math.abs(q.z) > p.depth / 2 - r) return false
  const f = floor(p, q)
  if (f > y + 0.35) return false
  const a = world({ ...o, ...q }, c)
  return (
    !c.enabled ||
    !p.objects.some(
      (b) => b !== o && b.visible && b.id !== skip && b.collision.enabled && overlaps(b, a, f + c.y, c.h, r),
    )
  )
}
export function move(p: Project, o: Entity, v: XY, travel = o.speed / 30) {
  const m = dist(v, { x: 0, z: 0 })
  if (m < 0.001 || !travel) return
  o.yaw = Math.atan2(v.x, v.z) / rad
  const steps = Math.ceil(travel / 0.12),
    factor = travel / Math.max(1, m) / steps
  for (let i = 0; i < steps; i++)
    for (const k of ['x', 'z'] as const) {
      const q = { x: o.x, z: o.z, [k]: o[k] + v[k] * factor }
      if (canMove(p, o, q)) {
        o[k] = q[k]
        o.y = floor(p, o)
      }
    }
}
// Bounded A* on a half-unit lattice. Replan only as the goal or obstacles change.
export function route(p: Project, o: Entity, end: XY) {
  type Node = XY & { g: number; f: number; prev?: Node }
  const open: Node[] = [{ x: o.x, z: o.z, g: 0, f: 0 }],
    seen = new Map<string, number>()
  let best = open[0]
  for (let i = 0; open.length && i < 1400; i++) {
    let j = 0
    for (let k = 1; k < open.length; k++) if (open[k].f < open[j].f) j = k
    const a = open.splice(j, 1)[0]
    if (dist(a, end) < dist(best, end)) best = a
    if (dist(a, end) < 0.38) break
    for (const [dx, dz] of [
      [0.5, 0],
      [-0.5, 0],
      [0, 0.5],
      [0, -0.5],
    ]) {
      const b = { x: a.x + dx, z: a.z + dz },
        key = Math.round(b.x * 2) + ',' + Math.round(b.z * 2)
      if ((seen.get(key) ?? Infinity) <= a.g + 1 || !canMove(p, o, b, floor(p, a))) continue
      seen.set(key, a.g + 1)
      open.push({ ...b, g: a.g + 1, f: a.g + 1 + dist(b, end) * 2, prev: a })
    }
  }
  const path: XY[] = []
  for (let b: Node | undefined = best; b?.prev; b = b.prev) path.unshift({ x: b.x, z: b.z })
  return path
}
export function inside(o: Entity, p: Entity['blocks'][number]['point'], a: Entity) {
  const center = world(o, p),
    d = local(center, a)
  return (
    Math.abs(a.y - center.y) <= Math.max(1, p.radius) &&
    (p.shape === '圆形' ? dist(a, center) <= p.radius : Math.abs(d.x) <= p.radius && Math.abs(d.z) <= p.depth)
  )
}
export function cameraAt(
  keys: (Project['cam'] & { frame: number })[],
  frame: number,
  fallback: Project['cam'],
) {
  const a = keys.findLast((k) => k.frame <= frame) ?? keys[0],
    b = keys.find((k) => k.frame > frame)
  if (!a) return fallback
  if (!b || a === b) return { ...a }
  const t = clamp((frame - a.frame) / (b.frame - a.frame), 0, 1),
    c = { ...a }
  for (const k of ['x', 'y', 'z', 'yaw', 'tilt', 'zoom'] as const) c[k] += (b[k] - a[k]) * t
  return c
}
