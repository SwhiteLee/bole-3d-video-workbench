import { clamp, loc, rad, type Block } from './model.ts'
type Particle = ReturnType<typeof loc> & { vx: number; vy: number; vz: number }
// Simulation-only display particles. No inventory updates are performed here.
export function settle(b: Block, points: Particle[], amount: number) {
  const n = Math.min(64, amount),
    r = b.radius,
    edge = Math.max(0, b.range - r),
    dt = 1 / 30
  if (points.length > n) points.length = n
  while (points.length < n) {
    const i = points.length,
      a = b.emitter.yaw * rad + Math.sin(i * 2.4) * b.spread
    const vel = b.power * (0.35 + 0.65 * Math.abs(Math.cos(i * 1.8)))
    points.push({
      ...loc(Math.sin(i * 2.4) * 0.02, Math.cos(i * 2.4) * 0.02, r + i * 0.005, a / rad),
      vx: Math.sin(a) * vel,
      vy: b.power,
      vz: Math.cos(a) * vel,
    })
  }
  for (const a of points) {
    a.vy -= 9.8 * dt
    a.y += a.vy * dt
    a.x += a.vx * dt
    a.z += a.vz * dt
    a.vx *= 0.965
    a.vz *= 0.965
  }
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < n; i++) {
      const a = points[i]
      for (let j = 0; j < i; j++) {
        const c = points[j],
          x = a.x - c.x,
          y = a.y - c.y,
          z = a.z - c.z,
          d2 = x * x + y * y + z * z
        if (d2 >= 4 * r * r) continue
        const d = Math.sqrt(d2)
        if (!d) {
          a.y += r
          continue
        }
        const shift = (2 * r - d) / (2 * d)
        a.x += x * shift
        a.y += y * shift
        a.z += z * shift
        c.x -= x * shift
        c.y -= y * shift
        c.z -= z * shift
        if (y > 0 && a.vy < 0) a.vy *= 0.62
      }
    }
    // Pair separation also moves earlier particles. Project every point after the pass.
    for (const a of points) {
      if (a.y < r) {
        a.y = r
        a.vy = Math.abs(a.vy) * 0.17
      }
      if (Math.abs(a.x) > edge) {
        a.x = clamp(a.x, -edge, edge)
        a.vx *= -0.3
      }
      if (Math.abs(a.z) > edge) {
        a.z = clamp(a.z, -edge, edge)
        a.vz *= -0.3
      }
    }
  }
  return points
}
