import {
  AbstractEngine,
  Engine,
  WebGPUEngine,
  Scene,
  Vector3,
  Color3,
  Color4,
  MeshBuilder as M,
  Mesh,
  TransformNode,
  StandardMaterial,
  HemisphericLight,
  DirectionalLight,
  ArcRotateCamera,
  Camera,
  DynamicTexture,
  Texture,
  Plane,
  Matrix,
  LoadAssetContainerAsync,
  type AssetContainer,
  type AnimationGroup,
} from '@babylonjs/core'
import '@babylonjs/loaders/glTF'
import glsl from '@babylonjs/core/assets/glslang/glslang.js?url'
import glslWasm from '@babylonjs/core/assets/glslang/glslang.wasm?url'
import twgsl from '@babylonjs/core/assets/twgsl/twgsl.js?url'
import twgslWasm from '@babylonjs/core/assets/twgsl/twgsl.wasm?url'
import { prefab } from './art'
import { binary } from './io'
import {
  rad,
  dist,
  along,
  alongChunks,
  beltChunks,
  beltRadius,
  beltPath,
  loc,
  world,
  clamp,
  type CameraData,
  type Project,
  type Entity,
  type Resource,
  type Asset,
  type BeltPoint,
} from './model'
import { Simulation, bag } from './simulation'
export type View = {
  selected: string[]
  grid: boolean
  collision: boolean
  points: boolean
  path: boolean
  preview?: Resource
  pose?: { id: string; clip: string; progress: number }
  mounts: boolean
}
type Item = {
  node: TransformNode
  model: string
  groups: AnimationGroup[]
  bones: Map<string, TransformNode>
  dispose: () => void
}
const V = Vector3,
  C = Color3.FromHexString
export async function openStage(canvas: HTMLCanvasElement, compat = false) {
  if (!compat && !location.search.includes('webgl') && (await WebGPUEngine.IsSupportedAsync)) {
    let gpu: WebGPUEngine | undefined
    try {
      gpu = new WebGPUEngine(canvas, { antialias: true })
      await gpu.initAsync({ jsPath: glsl, wasmPath: glslWasm }, { jsPath: twgsl, wasmPath: twgslWasm })
      return new Stage(gpu)
    } catch (e) {
      try {
        gpu?.dispose()
      } catch {}
      console.warn('WebGPU 初始化失败，切换为 WebGL2', e)
    }
  }
  return new Stage(new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }))
}
export class Stage {
  engine: AbstractEngine
  scene: Scene
  camera: ArcRotateCamera
  art = new Map<string, Mesh>()
  items = new Map<string, Item>()
  used = new Set<string>()
  mat: StandardMaterial
  ground?: Mesh
  groundKey = ''
  groundDataKey = ''
  groundTexture?: DynamicTexture
  guides?: TransformNode
  guideKey = ''
  models = new Map<string, AssetContainer>()
  media = new Map<string, string>()
  images = new Map<string, HTMLImageElement>()
  loading = new Map<string, Promise<void>>()
  materials = new Map<string, StandardMaterial>()
  error = (message: string) => console.warn(message)
  resolveModel(p: Project, model: string) {
    const asset = p.assets.find((a) => a.id === model)
    return asset?.builtIn ? asset.modelKey || model.replace(/^builtin:/, '') : model
  }
  constructor(engine: AbstractEngine) {
    this.engine = engine
    const scene = (this.scene = new Scene(engine))
    scene.skipPointerMovePicking = true
    this.camera = new ArcRotateCamera('camera', -Math.PI / 2, 0.85, 40, V.Zero(), scene)
    this.camera.mode = Camera.ORTHOGRAPHIC_CAMERA
    this.camera.minZ = 0.02
    this.camera.maxZ = 1800
    const fill = new HemisphericLight('sky', new V(0.1, 1, 0), scene)
    fill.intensity = 0.82
    fill.groundColor = new Color3(0.55, 0.51, 0.6)
    const sun = new DirectionalLight('sun', new V(0.48, -1, 0.5), scene)
    sun.intensity = 0.66
    this.mat = new StandardMaterial('paint', scene)
    this.mat.specularColor = Color3.Black()
    this.mat.backFaceCulling = false
    engine.setHardwareScalingLevel(1 / Math.min(2, devicePixelRatio))
    engine.resize()
  }
  material(color: string, alpha = 1) {
    const key = color + alpha
    if (!this.materials.has(key)) {
      const m = new StandardMaterial(key, this.scene)
      m.disableLighting = true
      m.emissiveColor = C(color)
      m.alpha = alpha
      m.backFaceCulling = false
      this.materials.set(key, m)
    }
    return this.materials.get(key)!
  }
  async preload(assets: Asset[]) {
    const live = new Set(assets.map((a) => a.id))
    for (const k of this.media.keys())
      if (!live.has(k)) {
        this.models.get(k)?.dispose()
        this.models.delete(k)
        this.images.delete(k)
        this.loading.delete(k)
        this.media.delete(k)
      }
    await Promise.all(
      assets.map((a) => {
        if (a.builtIn || !a.data) return Promise.resolve()
        if (!this.loading.has(a.id)) {
          this.media.set(a.id, a.data)
          const load = async () => {
            if (a.type === 'model') {
              const bundle = await LoadAssetContainerAsync(binary(a.data), this.scene, {
                pluginExtension: '.glb',
              })
              bundle.animationGroups.forEach((g) => g.stop())
              this.models.set(a.id, bundle)
            } else if (a.type === 'image') {
              const im = new Image()
              im.src = a.data
              await im.decode()
              this.images.set(a.id, im)
              this.groundKey = ''
              this.groundDataKey = ''
            }
          }
          this.loading.set(
            a.id,
            load().catch((e) => {
              this.error(a.name + ' 加载失败 ' + e.message)
            }),
          )
        }
        return this.loading.get(a.id)
      }),
    )
  }
  item(
    key: string,
    model: string,
    owner: string,
    color = '#ffb64a',
    w = 1,
    d = 1,
    h = 1,
    segment?: number,
  ) {
    this.used.add(key)
    const token = [model, color, w, d, h, this.models.has(model)].join(':')
    const existing = this.items.get(key)
    if (existing?.model === token && !existing.node.isDisposed()) return existing
    existing?.dispose()
    const node = new TransformNode(key, this.scene),
      groups: AnimationGroup[] = [],
      bones = new Map<string, TransformNode>()
    let cleanup = () => {}
    const bundle = this.models.get(model)
    if (bundle) {
      const copy = bundle.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true })
      copy.rootNodes.forEach((n) => (n.parent = node))
      for (const n of node.getChildTransformNodes()) bones.set(n.name, n)
      for (const g of copy.animationGroups) {
        g.stop()
        groups.push(g)
      }
      const bounds = node.getHierarchyBoundingVectors(true),
        sz = bounds.max.y - bounds.min.y
      const factor = sz > 0.0001 ? h / sz : 1
      for (const root of copy.rootNodes) {
        const m = root as TransformNode
        m.scaling.scaleInPlace(factor)
        m.position.scaleInPlace(factor)
        m.position.y -= bounds.min.y * factor
        m.position.x -= ((bounds.min.x + bounds.max.x) * factor) / 2
        m.position.z -= ((bounds.min.z + bounds.max.z) * factor) / 2
      }
      cleanup = () => {
        copy.animationGroups.forEach((g) => g.dispose())
        copy.skeletons.forEach((s) => s.dispose())
      }
    } else if (model === 'shadow') {
      const m = M.CreateCylinder('shadow', { height: 0.006, diameter: 1, tessellation: 24 }, this.scene)
      m.parent = node
      m.material = this.material('#223039', 0.135)
    } else {
      if (!this.art.has(token)) this.art.set(token, prefab(this.scene, model, color, w, d, h, this.mat))
      const m = this.art.get(token)!.createInstance(key)
      m.parent = node
      m.setEnabled(true)
    }
    for (const m of node.getChildMeshes()) {
      m.metadata = segment === undefined ? { owner } : { owner, segment }
      m.isPickable = !!owner && model !== 'shadow'
    }
    const item = {
      model: token,
      node,
      groups,
      bones,
      dispose: () => {
        cleanup()
        node.dispose()
      },
    }
    this.items.set(key, item)
    return item
  }
  beltSurface(key: string, points: BeltPoint[], owner: string, width: number, y: number) {
    this.used.add(key)
    const token = ['belt', width, y, ...points.flatMap((p) => [p.x, p.z, p.segment ?? -1])].join(':')
    const existing = this.items.get(key)
    if (existing?.model === token && !existing.node.isDisposed()) return existing
    existing?.dispose()
    const node = new TransformNode(key, this.scene),
      left: Vector3[] = [],
      right: Vector3[] = []
    for (let i = 0; i < points.length; i++) {
      const before = points[Math.max(0, i - 1)],
        after = points[Math.min(points.length - 1, i + 1)],
        dx = after.x - before.x,
        dz = after.z - before.z,
        length = Math.max(0.001, Math.hypot(dx, dz)),
        nx = -dz / length,
        nz = dx / length
      left.push(new V(points[i].x + nx * width * 0.5, y, points[i].z + nz * width * 0.5))
      right.push(new V(points[i].x - nx * width * 0.5, y, points[i].z - nz * width * 0.5))
    }
    const ribbon = M.CreateRibbon(
      key + '-surface',
      { pathArray: [left, right], sideOrientation: Mesh.DOUBLESIDE, closeArray: false, closePath: false },
      this.scene,
    )
    ribbon.parent = node
    ribbon.material = this.material('#364056')
    ribbon.metadata = { owner }
    ribbon.isPickable = true
    const baseMeshes: Mesh[] = []
    const baseDepth = width * 0.53
    for (const [top, bottom] of [
      [left, left.map((p) => new V(p.x, p.y - baseDepth, p.z))],
      [right, right.map((p) => new V(p.x, p.y - baseDepth, p.z))],
    ]) {
      const side = M.CreateRibbon(
        key + '-base-' + baseMeshes.length,
        { pathArray: [top, bottom], sideOrientation: Mesh.DOUBLESIDE, closeArray: false, closePath: false },
        this.scene,
      )
      side.parent = node
      side.material = this.material('#364056')
      side.metadata = { owner }
      side.isPickable = true
      baseMeshes.push(side)
    }
    const edges = [left, right].map((path, i) => {
      const edge = M.CreateTube(
        key + '-edge-' + i,
        { path, radius: Math.max(0.025, width * 0.045), tessellation: 6 },
        this.scene,
      )
      edge.parent = node
      edge.material = this.material('#f5ae2f')
      edge.metadata = { owner }
      edge.isPickable = true
      return edge
    })
    const verticals: Mesh[] = [],
      crossbars: Mesh[] = []
    const marks: Mesh[] = []
    const total = along(points, 0).length
    const cornerSegments: { start: number; end: number; corner: boolean }[] = []
    let cursor = 0
    for (let i = 1; i < points.length; i++) {
      const length = dist(points[i - 1], points[i])
      cornerSegments.push({ start: cursor, end: cursor + length, corner: Boolean(points[i - 1].corner && points[i].corner) })
      cursor += length
    }
    const isCornerAt = (at: number) => cornerSegments.some((segment) => segment.corner && at >= segment.start && at <= segment.end)
    const step = Math.max(0.22, width * 0.32)
    let verticalIndex = 0
    for (let at = step * 0.5; at < total; at += step) {
      const q = along(points, at).pos,
        yaw = q.yaw * rad,
        normal = new V(Math.cos(yaw), 0, -Math.sin(yaw))
      for (const side of [-1, 1]) {
        const fan = isCornerAt(at),
          bar = fan
            ? M.CreateCylinder(
                key + '-fan-' + verticalIndex + '-' + side,
                { diameter: width * 0.17, height: width * 0.18, tessellation: 8, arc: 0.58 },
                this.scene,
              )
            : M.CreateBox(
                key + '-vertical-' + verticalIndex + '-' + side,
                { width: width * 0.08, height: width * 0.18, depth: width * 0.14 },
                this.scene,
              )
        bar.parent = node
        bar.position.set(
          q.x + normal.x * side * width * 0.47,
          y - width * 0.07,
          q.z + normal.z * side * width * 0.47,
        )
        bar.rotation.y = yaw
        if (fan) bar.rotation.y += side * Math.PI * 0.16
        bar.material = this.material('#ffbe31')
        bar.metadata = { owner }
        bar.isPickable = true
        verticals.push(bar)
        verticalIndex++
      }
    }
    for (let at = width * 0.16; at < total; at += Math.max(0.22, width * 0.3)) {
      const q = along(points, at).pos,
        bar = M.CreateBox(
          key + '-crossbar-' + at,
          { width: width * 0.84, height: width * 0.027, depth: width * 0.22 },
          this.scene,
        )
      bar.parent = node
      bar.position.set(q.x, y + width * 0.012, q.z)
      bar.rotation.y = q.yaw * rad
      bar.material = this.material('#535762')
      bar.metadata = { owner }
      bar.isPickable = true
      crossbars.push(bar)
    }
    for (let at = 0.75; at < total - 0.2; at += 1.25) {
      const q = along(points, at).pos,
        yaw = q.yaw * rad,
        tangent = new V(Math.sin(yaw), 0, Math.cos(yaw)),
        normal = new V(Math.cos(yaw), 0, -Math.sin(yaw)),
        tip = new V(q.x, y + width * 0.022, q.z).add(tangent.scale(width * 0.16)),
        tail = new V(q.x, y + width * 0.022, q.z).subtract(tangent.scale(width * 0.13))
      for (const side of [-1, 1]) {
        const start = tail.add(normal.scale(side * width * 0.13)),
          arm = M.CreateTube(
            key + '-mark-' + at + '-' + side,
            { path: [start, tip], radius: Math.max(0.008, width * 0.012), tessellation: 5 },
            this.scene,
          )
        arm.parent = node
        arm.material = this.material('#cfd5db')
        marks.push(arm)
      }
    }
    const picks: Mesh[] = []
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        length = dist(a, b)
      if (length < 0.001) continue
      const pick = M.CreateBox(key + '-pick-' + i, { width: width * 1.04, height: 0.08, depth: length + 0.08 }, this.scene)
      pick.parent = node
      pick.position.set((a.x + b.x) / 2, y + 0.035, (a.z + b.z) / 2)
      pick.rotation.y = Math.atan2(b.x - a.x, b.z - a.z)
      pick.visibility = 0.001
      pick.isPickable = true
      pick.metadata = { owner, segment: b.segment ?? a.segment ?? i - 1 }
      picks.push(pick)
    }
    const item = {
      model: token,
      node,
      groups: [] as AnimationGroup[],
      bones: new Map<string, TransformNode>(),
      dispose: () => {
        ribbon.dispose()
        baseMeshes.forEach((mesh) => mesh.dispose())
        edges.forEach((edge) => edge.dispose())
        verticals.forEach((bar) => bar.dispose())
        crossbars.forEach((bar) => bar.dispose())
        marks.forEach((mark) => mark.dispose())
        picks.forEach((pick) => pick.dispose())
        node.dispose()
      },
    }
    this.items.set(key, item)
    return item
  }
  animate(item: Item, clip: string, time: number, fraction = false, loop = true) {
    if (!item.groups.length) return
    const group =
      item.groups.find((g) => g.name === clip) ??
      (clip.startsWith('animation') ? item.groups[Number(clip.slice(9))] : undefined)
    for (const g of item.groups)
      if (g !== group && g.isStarted) {
        g.goToFrame(g.from)
        g.stop()
      }
    if (!group) return
    if (!group.isStarted) {
      group.start(false)
      group.pause()
    }
    const length = group.to - group.from,
      rate = group.targetedAnimations[0]?.animation.framePerSecond || 30
    group.goToFrame(
      group.from +
        (fraction ? length * time : loop ? (time * rate) % (length || 1) : Math.min(length, time * rate)),
    )
  }
  view(cam: CameraData, hero?: Entity) {
    const camera = this.camera,
      ratio = this.engine.getRenderWidth() / this.engine.getRenderHeight(),
      width = cam.zoom * Math.min(1, ratio)
    camera.setTarget(
      new V(
        cam.follow && hero ? hero.x : cam.x,
        cam.y + (cam.follow && hero ? hero.y : 0),
        cam.follow && hero ? hero.z : cam.z,
      ),
    )
    camera.radius = 800
    camera.alpha = (-90 + cam.yaw) * rad
    camera.beta = (90 - cam.tilt) * rad
    camera.orthoLeft = -width / 2
    camera.orthoRight = width / 2
    camera.orthoTop = width / ratio / 2
    camera.orthoBottom = -width / ratio / 2
  }
  pick(x: number, y: number) {
    const hit = this.scene.pick(x, y)
    return hit.pickedMesh?.metadata as { owner: string; handle?: string; segment?: number } | undefined
  }
  point(x: number, y: number, height = 0) {
    const ray = this.scene.createPickingRay(x, y, Matrix.Identity(), this.camera)
    const d = ray.intersectsPlane(new Plane(0, 1, 0, -height))
    return ray.origin.add(ray.direction.scale(d || 0))
  }
  terrain(p: Project) {
    const baseKey = [p.width, p.depth, p.ground].join('|')
    const dataKey = JSON.stringify(p.layers)
    if (this.groundKey === baseKey && this.groundDataKey === dataKey) return
    const s = this.scene
    if (this.groundKey !== baseKey || !this.ground || !this.groundTexture) {
      this.ground?.dispose(false, true)
      this.groundTexture?.dispose()
      const floor = (this.ground = M.CreateGround('ground', { width: p.width, height: p.depth }, s))
      floor.isPickable = false
      const m = new StandardMaterial('ground', s)
      m.specularColor = Color3.Black()
      floor.material = m
      m.disableLighting = true
      this.groundKey = baseKey
      this.groundDataKey = ''
      if (!p.layers.length) {
        m.emissiveColor = C(p.ground)
        this.groundTexture = undefined
        return
      }
    }
    const res = Math.min(64, 2048 / Math.max(p.width, p.depth)),
      width = Math.round(p.width * res),
      height = Math.round(p.depth * res)
    const floor = this.ground!
    const m = floor.material as StandardMaterial
    if (!p.layers.length) {
      m.diffuseTexture = null
      m.emissiveColor = C(p.ground)
      this.groundDataKey = dataKey
      return
    }
    const t =
      this.groundTexture ||
      new DynamicTexture('layers', { width, height }, s, true, Texture.TRILINEAR_SAMPLINGMODE)
    this.groundTexture = t
    const ctx = t.getContext() as CanvasRenderingContext2D
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.fillStyle = p.ground
    ctx.fillRect(0, 0, width, height)
    const scratch = document.createElement('canvas')
    scratch.width = width
    scratch.height = height
    const c = scratch.getContext('2d')!
    for (const l of p.layers) {
      if (l.visible === false) continue
      c.clearRect(0, 0, width, height)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 1
      if (l.fill) {
        c.fillStyle = '#fff'
        c.globalAlpha = l.fillOpacity ?? 1
        c.fillRect(0, 0, width, height)
      }
      for (const dot of l.strokes) {
        const opacity = dot.opacity ?? 1
        c.globalCompositeOperation = dot.erase ? 'destination-out' : 'source-over'
        c.globalAlpha = opacity
        c.beginPath()
        const x = width / 2 + dot.x * res,
          y = height / 2 - dot.z * res,
          radius = dot.r * res
        if ((dot.feather ?? 0) > 0) {
          const inner = radius * Math.max(0, 1 - dot.feather!)
          const gradient = c.createRadialGradient(x, y, inner, x, y, radius)
          gradient.addColorStop(0, 'rgba(255,255,255,1)')
          gradient.addColorStop(1, 'rgba(255,255,255,0)')
          c.fillStyle = gradient
        } else c.fillStyle = '#fff'
        c.arc(x, y, radius, 0, Math.PI * 2)
        c.fill()
      }
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-in'
      const im = this.images.get(l.image)
      if (im) {
        const pattern = c.createPattern(im, 'repeat')!
        pattern.setTransform(new DOMMatrix().scale((l.tile * res) / im.width, (l.tile * res) / im.height))
        c.fillStyle = pattern
      } else c.fillStyle = l.color
      c.fillRect(0, 0, width, height)
      ctx.globalAlpha = l.opacity ?? 1
      ctx.drawImage(scratch, 0, 0)
    }
    ctx.globalAlpha = 1
    t.update()
    m.diffuseTexture = t
    m.emissiveColor = Color3.White()
    this.groundDataKey = dataKey
  }
  guidesFor(p: Project, v: View) {
    const selected = p.objects.filter((o) => v.selected.includes(o.id))
    const key = JSON.stringify([
      p.width,
      p.depth,
      v.grid,
      v.points,
      v.path,
      v.collision,
      v.mounts,
      selected,
      v.path ? p.objects.map((o) => [o.id, o.path, o.pathCuts]) : 0,
      v.collision ? p.objects.map((o) => [o.x, o.y, o.z, o.yaw, o.collision, o.visible]) : 0,
    ])
    if (key === this.guideKey) return
    this.guideKey = key
    this.guides?.dispose()
    const root = (this.guides = new TransformNode('editor', this.scene))
    const line = (lines: Vector3[][], color: string, alpha = 1) => {
      if (!lines.length) return
      const m = M.CreateLineSystem('lines', { lines }, this.scene)
      m.parent = root
      m.color = C(color)
      m.alpha = alpha
      m.isPickable = false
    }
    if (v.grid) {
      const a = p.width / 2,
        b = p.depth / 2,
        lines: Vector3[][] = []
      for (let i = -Math.floor(a); i <= a; i++) lines.push([new V(i, 0.019, -b), new V(i, 0.019, b)])
      for (let i = -Math.floor(b); i <= b; i++) lines.push([new V(-a, 0.019, i), new V(a, 0.019, i)])
      line(lines, '#314a51', 0.48)
    }
    function attach(m: Mesh, pos: ReturnType<typeof loc>, height = 0) {
      m.parent = root
      m.position.set(pos.x, pos.y + height, pos.z)
      m.rotation.y = pos.yaw * rad
      m.isPickable = false
    }
    const beltCollision = (path: BeltPoint[], width: number, y: number) => {
      const left: Vector3[] = [],
        right: Vector3[] = []
      for (let i = 0; i < path.length; i++) {
        const before = path[Math.max(0, i - 1)],
          after = path[Math.min(path.length - 1, i + 1)],
          dx = after.x - before.x,
          dz = after.z - before.z,
          length = Math.max(0.001, Math.hypot(dx, dz)),
          nx = -dz / length,
          nz = dx / length
        left.push(new V(path[i].x + nx * width * 0.5, y, path[i].z + nz * width * 0.5))
        right.push(new V(path[i].x - nx * width * 0.5, y, path[i].z - nz * width * 0.5))
      }
      const m = M.CreateRibbon('belt-collision', {
        pathArray: [left, right],
        sideOrientation: Mesh.DOUBLESIDE,
        closeArray: false,
        closePath: false,
      }, this.scene)
      m.parent = root
      m.material = this.material('#ff695a', 0.38)
      m.isPickable = false
    }
    if (v.collision)
      for (const o of p.objects) {
        const b = o.collision
        if (!o.visible) continue
        if (o.kind === 'belt' && o.path.length) {
          for (const path of beltChunks(o.path, o.pathCuts, beltRadius(o.size)))
            beltCollision(path, o.size, o.y + Math.max(0.04, o.h * 0.5))
          continue
        }
        if (!b.enabled) continue
        const m =
          b.shape === '盒体'
            ? M.CreateBox('volume', {}, this.scene)
            : M.CreateCylinder('volume', { height: 1, diameter: 1, tessellation: 48 }, this.scene)
        if (b.shape === '胶囊体') {
          const verts = m.getVerticesData('position')!,
            r = Math.min(b.w, b.d)
          for (let i = 0; i < verts.length; i += 3)
            for (const axis of [0, 2]) {
              const size = axis ? b.d : b.w,
                t = verts[i + axis]
              verts[i + axis] = (t * r + (Math.sign(t) * (size - r)) / 2) / size
            }
          m.setVerticesData('position', verts)
        }
        m.scaling.set(b.w, b.h, b.d)
        attach(m, world(o, b), b.h / 2)
        m.material = this.material('#ff695a', 0.38)
      }
    for (const o of selected) {
      const ring = M.CreateTorus(
        'selection',
        { diameter: Math.max(1.42, Math.max(o.w, o.d) * o.size * 1.32), thickness: 0.052, tessellation: 60 },
        this.scene,
      )
      attach(ring, o, 0.055)
      ring.material = this.material('#fdffdb')
      if (v.path && o.path.length) {
        const paths =
          o.kind === 'belt'
            ? beltChunks(o.path, o.pathCuts, beltRadius(o.size))
            : [o.path]
        line(paths.map((path) => path.map((a) => new V(a.x, o.y + 0.8, a.z))), '#ffe17c')
      }
      for (const b of o.blocks) {
        const mount = b.kind === '携带'
        if (mount ? !v.mounts : !v.points) continue
        const pt = b.point,
          q = world(o, mount ? b.mount : pt)
        const m = mount
          ? M.CreateSphere('mount', { diameter: 0.27 }, this.scene)
          : pt.shape === '圆形'
            ? M.CreateCylinder('point', { diameter: pt.radius * 2, height: 0.04 }, this.scene)
            : M.CreateBox('point', { width: 2 * pt.radius, depth: 2 * pt.depth, height: 0.06 }, this.scene)
        attach(m, q, 0.07)
        m.material = this.material(mount ? '#ff9035' : '#16d7f0', mount ? 0.95 : 0.52)
        m.metadata = { owner: o.id, handle: b.id }
        m.isPickable = true
      }
    }
  }

  draw(p: Project, cam: CameraData, v: View, sim?: Simulation) {
    const frame = sim?.frame || 0,
      scene = this.scene,
      preview = v.preview
    scene.clearColor = Color4.FromColor3(C(preview ? '#2d333e' : p.bg))
    this.view(cam, sim?.hero)
    this.used.clear()
    if (!preview) this.terrain(p)
    this.ground?.setEnabled(!preview)
    if (!sim && !preview) this.guidesFor(p, v)
    this.guides?.setEnabled(!sim && !preview)
    const cargo = (
      key: string,
      r: Resource,
      q: ReturnType<typeof loc>,
      owner: string,
      parent?: TransformNode,
      scale = 1,
    ) => {
      const it = this.item(key, this.resolveModel(p, r.model || 'box'), owner, r.color)
      const a = world(q, r)
      it.node.parent = parent || null
      it.node.position.set(a.x, a.y, a.z)
      it.node.scaling.setAll(r.size * scale)
      it.node.rotation.set(r.pitch * rad, a.yaw * rad, r.roll * rad)
      if (preview && v.pose) this.animate(it, v.pose.clip, v.pose.progress, true)
    }
    if (preview) cargo('preview', preview, loc(), '')
    else
      for (const o of p.objects) {
        if (!o.visible) continue
        const belt = o.blocks.find((b) => b.kind === '运输' && b.enabled)
        if (o.kind === 'belt' && belt) {
          const chunks = beltChunks(o.path, o.pathCuts, beltRadius(o.size)),
            procedural = !o.model || o.model === 'belt' || o.model === 'builtin:belt'
          for (const [chunkIndex, path] of chunks.entries()) {
            if (procedural) {
              this.beltSurface(o.id + 'belt' + chunkIndex, path, o.id, o.size, o.y + 0.56 * o.size)
              continue
            }
            for (let i = 1; i < path.length; i++) {
              const a = path[i - 1],
                b = path[i],
                len = dist(a, b),
                n = Math.max(1, Math.ceil(len))
              for (let j = 0; j < n && j < 1024; j++) {
                const q = along([a, b], ((j + 0.5) * len) / n).pos,
                  it = this.item(
                    o.id + 'line' + chunkIndex + '-' + i + '-' + j,
                    this.resolveModel(p, o.model),
                    o.id,
                    '#ffb64a',
                    1,
                    1,
                    1,
                    b.segment ?? a.segment ?? i - 1,
                  )
                it.node.position.set(q.x, o.y, q.z)
                it.node.rotation.y = q.yaw * rad
                it.node.scaling.set(o.size, o.size, len / n)
                if (sim) this.animate(it, belt.running ? belt.runClip : belt.stopClip, frame / 30)
              }
            }
          }
          for (const [j, f] of (sim?.freight[belt.id] || []).entries()) {
            const pos = alongChunks(chunks, f.at).pos,
              r = p.resources.find((a) => a.id === f.resource)
            pos.y = o.y + 0.6 * o.size
            if (r) cargo(o.id + 'freight' + j, r, pos, o.id)
          }
          continue
        }
        const it = this.item(
            o.id,
            this.resolveModel(p, o.model || (o.kind === 'prop' ? 'pine' : o.kind)),
            o.id,
            o.color,
            o.w,
            o.d,
            o.h,
          ),
          node = it.node
        const moving = sim?.moving.has(o.id),
          held = sim?.amount(bag(o)),
          events = sim?.bursts.filter((e) => e.owner === o.id && frame >= e.frame)
        const bounce =
          moving && !o.model?.length && o.kind !== 'car' ? Math.abs(Math.sin(frame * 0.4)) * 0.085 : 0
        node.position.set(o.x, o.y + bounce, o.z)
        node.rotation.set(o.pitch * rad, (o.yaw + o.face) * rad, o.roll * rad)
        node.scaling.setAll(o.size)
        const current = events?.findLast((e) => e.rule.action === '动画')
        const state = (held ? '持物' : '') + (moving ? '行走' : '待机')
        const recent = sim?.animation[o.id],
          reaction = recent && frame - recent.frame < 20 ? o.clips[recent.event] : ''
        const normal =
          o.kind === 'car' ? (moving ? '运行' : '停止') : state === '持物行走' ? '持物移动' : state
        const clip = sim
          ? current?.rule.clip || reaction || o.clips[normal] || o.clips[moving ? '行走' : '待机'] || ''
          : v.pose?.id === o.id
            ? v.pose.clip
            : ''
        this.animate(
          it,
          clip,
          sim
            ? current
              ? ((frame - current.frame) / 30) * current.rule.speed
              : reaction
                ? (frame - recent!.frame) / 30
                : frame / 30
            : v.pose?.progress || 0,
          !sim,
          current ? current.rule.mode === '循环' : !reaction,
        )
        if (!['deck', 'ramp', 'fx'].includes(o.kind) && !sim?.riders[o.id]) {
          const shade = this.item(o.id + 'shadow', 'shadow', '').node
          shade.position.set(o.x + 0.09 * o.size, o.y + 0.021, o.z + 0.1 * o.size)
          shade.scaling.set((o.w + 0.4) * o.size * 1.19, 1, (o.d + 0.3) * o.size * 1.14)
          shade.rotation.y = o.yaw * rad
        }
        for (const b of o.blocks) {
          if (!b.enabled || b.display === '隐藏') continue
          const previewMount = v.mounts && v.selected.includes(o.id) && b.kind === '携带'
          const inv = sim
            ? sim.stock[b.id]
            : {
                [b.resource === '*' ? p.resources[0]?.id : b.resource]: Math.max(
                  previewMount ? 1 : 0,
                  b.initial,
                ),
              }
          let i = 0
          for (const [rid, n] of Object.entries(inv)) {
            const r = p.resources.find((t) => t.id === rid)
            if (!r) continue
            for (let j = 0; j < n && i < Math.min(64, b.rows * b.cols * b.layers); j++, i++) {
              const m = b.mount,
                attach = it.bones.get(m.bone)
              let q = loc(
                ((i % b.cols) - (b.cols - 1) / 2) * b.gapX,
                0.0,
                o.kind === 'store' ? 0.42 : o.h + 0.05,
              )
              q.z =
                ((Math.floor(i / b.cols) % b.rows) - (b.rows - 1) / 2) * b.gapZ * (b.axis === '正向' ? 1 : -1)
              q.y += Math.floor(i / (b.cols * b.rows)) * b.gapY
              if (b.stack === '向上') q = { ...m, y: m.y + i * m.gap }
              if (!sim && v.mounts && v.selected.includes(o.id) && b.kind === '携带')
                q = { ...m, y: m.y + i * m.gap }
              if (b.stack === '自由碰撞') {
                const a = i * 2.39996 + b.emitter.yaw * rad,
                  range = Math.min(b.range, b.radius * Math.sqrt(i) * 1.95 * b.spread)
                const pos = sim?.piles[b.id]?.[i]
                q = pos
                  ? loc(b.emitter.x + pos.x, b.emitter.z + pos.z, b.emitter.y + pos.y - b.radius, pos.yaw)
                  : loc(
                      b.emitter.x + Math.cos(a) * range,
                      b.emitter.z + Math.sin(a) * range,
                      b.emitter.y +
                        Math.floor((i * b.radius * b.radius) / (b.range * b.range)) * 2 * b.radius,
                    )
              }
              const full =
                n >= b.capacity
                  ? b.full
                  : events?.find((e) => ['溢出', '坍塌', '摇晃', '溃散'].includes(e.rule.action))?.rule.action
              if (sim && full && full !== '无') {
                if (full === '摇晃') q.x += 0.06 * Math.sin(frame * 0.4 + i)
                else {
                  const since =
                    sim.entries['since' + b.id] ||
                    events?.findLast((e) => e.rule.action === full)?.frame ||
                    frame
                  const t = clamp((frame - since) / 22, 0, 1),
                    f = (full === '坍塌' ? 0.6 : full === '溢出' ? 1 : 1.65) * t
                  q.x += Math.sin(i * 11) * f
                  q.z += Math.cos(i * 11) * f
                  q.y = Math.max(0.1, q.y / (1 + f)) + t * (1 - t) * (full === '溃散' ? 5 : 1)
                }
              }
              cargo(b.id + i, r, q, o.id, attach || node)
            }
          }
        }
        for (const e of events || []) {
          const t = (frame - e.frame) / 30 / e.rule.duration,
            rule = e.rule
          if (rule.action !== '粒子') continue
          for (let i = 0; i < Math.min(64, rule.count); i++) {
            const m = this.item(rule.id + e.frame + 'p' + i, 'coin', '').node,
              pos = world(o, rule.pos)
            m.scaling.setAll(0.18 * (1 - t) * rule.size)
            m.position.set(
              pos.x + Math.sin(i * 17) * t * rule.range,
              pos.y + 3 * t * (1 - t),
              pos.z + Math.cos(i * 17) * t * rule.range,
            )
            m.rotation.x = t * 8
          }
        }
      }
    for (const [k, it] of this.items)
      if (!this.used.has(k)) {
        it.dispose()
        this.items.delete(k)
      }
    scene.render()
  }
  overlay(ctx: CanvasRenderingContext2D, sim: Simulation) {
    const w = ctx.canvas.width,
      h = ctx.canvas.height
    ctx.clearRect(0, 0, w, h)
    for (const e of sim.bursts) {
      const o = sim.obj(e.owner),
        r = e.rule
      if (!o || sim.frame < e.frame || !['文字', '弹窗', '图片', '序列帧'].includes(r.action)) continue
      const pos = world(o, r.pos),
        p = V.Project(
          new V(pos.x, pos.y, pos.z),
          Matrix.Identity(),
          this.scene.getTransformMatrix(),
          this.camera.viewport.toGlobal(w, h),
        )
      const t = (sim.frame - e.frame) / (30 * r.duration),
        size = Math.max(14, h * 0.026) * r.size
      ctx.save()
      ctx.translate(p.x, p.y - t * size)
      ctx.rotate(r.pos.yaw * rad)
      ctx.globalAlpha = clamp((1 - t) * 5, 0, 1)
      const img = this.images.get(r.image)
      if (img) {
        const n = r.action === '序列帧' ? r.frames : 1,
          s = img.width / n,
          f = Math.min(n - 1, Math.floor(t * n * r.speed) % (r.mode === '循环' ? n : Infinity))
        ctx.drawImage(img, f * s, 0, s, img.height, -size * 1.5, -size * 1.5, size * 3, size * 3)
      } else {
        const str = r.text.replaceAll('{数量}', String(e.n))
        ctx.font = 'bold ' + size + 'px sans-serif'
        ctx.textAlign = 'center'
        ctx.strokeStyle = '#452718'
        ctx.lineWidth = size * 0.18
        if (r.action === '弹窗') {
          ctx.fillStyle = '#182234cc'
          ctx.fillRect(-size * 4, -size * 1.4, size * 8, size * 2)
        }
        ctx.strokeText(str, 0, 0)
        ctx.fillStyle = '#ffec84'
        ctx.fillText(str, 0, 0)
      }
      ctx.restore()
    }
  }
  dispose() {
    this.scene.dispose()
    this.engine.dispose()
  }
}
