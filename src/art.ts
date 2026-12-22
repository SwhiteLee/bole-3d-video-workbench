import { MeshBuilder as M, Mesh, Color3, VertexBuffer, StandardMaterial, Scene } from '@babylonjs/core'
import { rad } from './model.ts'
export const decorations: Record<string, string> = {
  pine: '云杉',
  oak: '阔叶树',
  rock: '山石',
  bush: '花丛',
  lamp: '路灯',
  fence: '木围栏',
  crate: '货箱',
  log: '原木',
  plank: '木板',
  coin: '金币',
  box: '立方体',
}
export function prefab(
  scene: Scene,
  kind: string,
  color: string,
  w: number,
  d: number,
  h: number,
  mat: StandardMaterial,
) {
  const pieces: Mesh[] = []
  function piece(m: Mesh, c: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const tint = Color3.FromHexString(c),
      data = []
    for (let i = 0; i < m.getTotalVertices(); i++) data.push(tint.r, tint.g, tint.b, 1)
    m.setVerticesData(VertexBuffer.ColorKind, data)
    m.position.set(x, y, z)
    m.rotation.set(rx * rad, ry * rad, rz * rad)
    pieces.push(m)
    return m
  }
  const box = (
    c: string,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    t: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => piece(M.CreateBox('', { width: a, height: b, depth: t }, scene), c, x, y, z, rx, ry, rz)
  const cyl = (
    c: string,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    t = a,
    n = 10,
    rx = 0,
    rz = 0,
  ) =>
    piece(
      M.CreateCylinder('', { diameterBottom: a, diameterTop: t, height: b, tessellation: n }, scene),
      c,
      x,
      y,
      z,
      rx,
      0,
      rz,
    )
  function ball(c: string, x: number, y: number, z: number, a: number, b = a, t = a, n = 1) {
    const m = piece(M.CreateIcoSphere('', { radius: 0.5, subdivisions: n, flat: true }, scene), c, x, y, z)
    m.scaling.set(a, b, t)
    return m
  }
  const bark = '#8d5035',
    wood = '#bf7543',
    edge = '#f8ba68',
    dark = '#364056',
    white = '#fff6dc',
    red = '#e95235',
    mint = '#249995',
    yellow = '#ffbe31',
    coal = '#282438'
  const pair = [-1, 1]
  switch (kind) {
    case 'hero':
    case 'npc': {
      for (const i of pair) {
        box(coal, 0.16 * i, 0.14, 0.03, 0.245, 0.24, 0.34)
        box('#244e83', 0.15 * i, 0.32, 0, 0.23, 0.27, 0.27)
        box(white, 0.35 * i, 0.69, 0, 0.19, 0.32, 0.27, 0, 0, 13 * i)
        ball('#ffc596', 0.38 * i, 0.5, 0.04, 0.24, 0.26, 0.25, 2)
      }
      box(color, 0, 0.65, 0, 0.53, 0.52, 0.36)
      box('#ffc941', 0, 0.82, 0.2, 0.34, 0.12, 0.05)
      box(bark, 0, 0.7, -0.22, 0.42, 0.47, 0.16)
      ball('#ffcc9b', 0, 1.15, 0, 0.83, 0.77, 0.72, 2)
      ball('#653929', 0, 1.25, -0.09, 0.9, 0.76, 0.75, 2)
      for (const i of pair) {
        box(coal, 0.145 * i, 1.15, 0.33, 0.065, 0.115, 0.042)
        box('#f38f6d', 0.24 * i, 1.055, 0.26, 0.09, 0.048, 0.045)
      }
      const hat = kind === 'hero' ? yellow : color
      cyl(hat, 0, 1.43, 0.065, 1.03, 0.095, 1.03, 14)
      cyl(hat, 0, 1.56, -0.02, 0.86, 0.23, 0.67, 12)
      cyl(bark, 0, 1.47, -0.02, 0.87, 0.09, 0.84, 12)
      break
    }
    case 'maker': {
      box('#686271', 0, 0.2, 0, 3, 0.4, 2.65)
      box('#efaa5e', 0, 1.24, 0, 2.72, 1.92, 2.32)
      for (let i = 0; i < 8; i++) box('#cc7c39', 0, 0.5 + i * 0.225, -1.17, 2.72, 0.027, 0.03)
      for (const i of pair) {
        box(bark, 1.28 * i, 1.27, -1.18, 0.18, 1.96, 0.19)
        box(red, 0.78 * i, 2.57, 0, 1.95, 0.24, 2.98, 0, 0, -28 * i)
        box('#ff9a55', 0.78 * i, 2.52, -1.51, 2, 0.18, 0.13, 0, 0, -28 * i)
        box(bark, 0.77 * i, 1.06, -1.23, 0.14, 1.68, 0.2)
        for (let j = -3; j <= 3; j++)
          box('#f86a39', 0.78 * i, 2.7, j * 0.43, 1.97, 0.09, 0.077, 0, 0, -28 * i)
      }
      box('#ffa654', 0, 2.52, 0, 1.17, 1.17, 2.32, 0, 0, 45)
      box('#923a2a', 0, 3.03, 0, 0.23, 0.22, 3.06)
      box(dark, 0, 0.99, -1.19, 1.44, 1.46, 0.09)
      for (let i = 0; i < 3; i++) {
        cyl(bark, 0, 0.49 + i * 0.37, -1.34, 0.36, 1.27, 0.36, 10, 0, 90)
        box(wood, 0, 0.51 + i * 0.37, -1.52, 1.12, 0.14, 0.02)
      }
      box(bark, 0, 1.82, -1.26, 1.82, 0.19, 0.26)
      cyl(white, 0, 2.36, -1.26, 0.75, 0.2, 0.75, 12, 90)
      cyl('#ab4a36', 0, 2.36, -1.39, 0.5, 0.08, 0.5, 12, 90)
      box(white, 0, 2.36, -1.45, 0.36, 0.08, 0.05, 0, 0, 38)
      box('#825148', 0.94, 2.92, 0.63, 0.54, 1.6, 0.54)
      box(dark, 0.94, 3.72, 0.63, 0.71, 0.26, 0.71)
      cyl(mint, -1.48, 1.24, 0.35, 1.16, 2.38, 1.16, 14)
      cyl('#47c0ae', -1.48, 2.63, 0.35, 1.24, 0.47, 0.3, 14)
      for (const y of [0.38, 2.34]) cyl(white, -1.48, y, 0.35, 1.19, 0.13, 1.19, 14)
      break
    }
    case 'store':
      box(bark, 0, 0.16, 0, 2.72, 0.32, 2.45)
      for (let i = -3; i <= 3; i++) box(edge, i * 0.38, 0.34, 0, 0.35, 0.12, 2.42)
      for (const s of pair)
        for (const t of pair) {
          box(wood, s * 1.23, 0.7, t * 1.09, 0.2, 1.16, 0.2)
          box(edge, s * 1.23, 1.27, t * 1.09, 0.23, 0.13, 0.23)
        }
      for (const s of pair)
        for (let i = 0; i < 3; i++) box(wood, s * 1.23, 0.55 + i * 0.22, 0, 0.15, 0.16, 2.24)
      box(wood, 0, 0.8, 1.09, 2.53, 0.71, 0.14)
      box(mint, 0, 0.38, -1.26, 0.87, 0.35, 0.08)
      break
    case 'shop':
      box('#ee9052', 0, 0.6, 0, 3, 1.17, 1.95)
      box(bark, 0, 1.19, -0.1, 3.22, 0.16, 2.35)
      for (let i = 0; i < 10; i++) {
        const x = -1.44 + i * 0.32,
          c = i % 2 ? white : '#ef4838'
        box(c, x, 2.59, 0, 0.324, 0.17, 2.79, -16)
        box(c, x, 2.12, -1.32, 0.325, 0.28, 0.14)
        box(edge, x, 0.6, -0.99, 0.22, 1, 0.04)
      }
      for (const x of pair) for (const z of pair) box(bark, x * 1.36, 1.49, z * 0.82, 0.14, 2.39, 0.14)
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 2; j++)
          ball(i < 3 ? yellow : '#94d248', i * 0.38 - 1, 1.41, -0.75 + j * 0.33, 0.36, 0.36, 0.36, 2)
      box(mint, 0, 0.65, -1.05, 1.35, 0.74, 0.12)
      cyl(yellow, 0, 0.65, -1.16, 0.59, 0.15, 0.59, 12, 90)
      box(white, 0, 0.65, -1.26, 0.13, 0.34, 0.04, 0, 0, 25)
      break
    case 'car':
      box(color, 0, 0.58, 0, 1.65, 0.63, 2.7)
      box(dark, 0, 0.93, 0.79, 1.54, 0.45, 0.87)
      box('#a1e3ef', 0, 1.35, 0.74, 1.47, 0.66, 0.74)
      box(yellow, 0, 1.74, 0.74, 1.68, 0.15, 1)
      for (const i of pair)
        for (const j of pair) {
          cyl(coal, 0.8 * i, 0.39, 0.82 * j, 0.8, 0.33, 0.8, 12, 0, 90)
          cyl(white, 0.98 * i, 0.39, 0.82 * j, 0.41, 0.05, 0.41, 10, 0, 90)
        }
      break
    case 'deck':
      box('#976043', 0, h / 2, 0, w, h, d)
      box('#e6a95b', 0, h - 0.05, 0, w + 0.03, 0.1, d + 0.03)
      break
    case 'ramp': {
      const m = box('#eab055', 0, h / 2, 0, w, h, d)
      const v = m.getVerticesData('position')!
      for (let i = 0; i < v.length; i += 3) if (v[i + 2] < 0 && v[i + 1] > 0) v[i + 1] = -h / 2
      m.setVerticesData('position', v)
      m.createNormals(false)
      break
    }
    case 'belt':
      box(dark, 0, 0.28, 0, 1, 0.5, 1)
      for (const i of pair) {
        box(yellow, 0.47 * i, 0.5, 0, 0.08, 0.18, 1)
        box('#cfd5db', 0.105 * i, 0.55, 0.01, 0.089, 0.018, 0.34, 0, -45 * i)
      }
      for (let i = 0; i < 4; i++) box('#535762', 0, 0.53, i * 0.25 - 0.375, 0.84, 0.027, 0.22)
      break
    case 'oak':
      cyl(bark, 0, 0.89, 0, 0.47, 1.78, 0.28, 7)
      ball('#439749', 0, 2, 0, 2.4, 2.14, 2.14, 2)
      ball('#83c745', -0.37, 2.42, -0.1, 1.95, 1.7, 1.88, 2)
      ball('#64b541', 0.58, 2.2, 0.13, 1.6, 1.54, 1.53, 2)
      break
    case 'pine':
      cyl(bark, 0, 0.71, 0, 0.38, 1.42, 0.28, 7)
      for (let i = 0; i < 3; i++)
        cyl(['#247753', '#2a9960', '#52b458'][i], 0, 1.49 + 0.65 * i, 0, 2.12 - 0.35 * i, 1.67, 0.06, 8)
      break
    case 'lamp':
      cyl(bark, 0, 1.12, 0, 0.18, 2.24, 0.16, 7)
      box(dark, 0, 2.16, 0, 0.62, 0.14, 0.62)
      box('#ffe993', 0, 2.48, 0, 0.44, 0.55, 0.44)
      cyl(mint, 0, 2.86, 0, 1, 0.37, 0.12, 4)
      break
    case 'rock':
      ball('#87939c', 0, 0.32, 0, 1.52, 1.27, 1.29)
      ball('#babdc0', 0.47, 0.28, 0.25, 0.9, 0.79, 0.94)
      break
    case 'bush':
      for (let i = -1; i <= 1; i++) {
        ball(i === 0 ? '#5bad40' : '#76bf42', i * 0.41, 0.36, 0, 0.86, i ? 0.84 : 1.14, 0.83, 2)
        ball(i ? white : yellow, i * 0.38, i ? 0.64 : 0.8, -0.24, 0.23)
      }
      break
    case 'fence':
      for (const i of pair) {
        box(bark, i * 0.92, 0.46, 0, 0.18, 0.92, 0.18)
        box('#f8bc6a', 0, 0.49 + i * 0.18, 0, 1.95, 0.21, 0.12)
      }
      break
    case 'log':
      cyl(bark, 0, 0.36, 0, 0.73, 1.65, 0.73, 10, 0, 90)
      for (const i of pair) cyl(edge, i * 0.84, 0.36, 0, 0.55, 0.04, 0.55, 10, 0, 90)
      break
    case 'plank':
      box(edge, 0, 0.2, 0, 1.5, 0.4, 0.8)
      break
    case 'coin':
      cyl(yellow, 0, 0.12, 0, 1, 0.24, 1, 14)
      break
    case 'crate':
      box(wood, 0, 0.5, 0, 1, 1, 1)
      for (const i of pair) {
        box(edge, 0, 0.5, i * 0.51, 1.27, 0.14, 0.05, 0, 0, 45)
        box(edge, i * 0.44, 0.5, 0, 0.12, 1, 1.08)
      }
      break
    case 'fx':
      for (let i = 0; i < 9; i++) ball(yellow, Math.sin(i * 4), 0.5 + i * 0.2, Math.cos(i * 4), 0.19)
      break
    default:
      box(color, 0, h / 2, 0, w, h, d)
  }
  const result = Mesh.MergeMeshes(pieces, true, true)!
  result.material = mat
  result.useVertexColors = true
  result.setEnabled(false)
  return result
}
