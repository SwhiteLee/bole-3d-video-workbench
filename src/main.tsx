import { useState, useRef, useEffect, type PointerEvent as PE } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Box,
  Boxes,
  Layers,
  Database,
  Workflow,
  Play,
  Save,
  Undo2,
  Redo2,
  Grid3X3,
  Magnet,
  Scan,
  Copy,
  Trash2,
  Focus,
  Lock,
  Unlock,
  Smartphone,
  Map,
  Plus,
  FolderPlus,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Search,
  Upload,
  Download,
  FolderOpen,
  FilePlus2,
  Mountain,
  MousePointer2,
  Clapperboard,
  LocateFixed,
  CloudCheck,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react'
import {
  blank,
  type Project,
  type Kind,
  type Entity,
  type XY,
  type CameraData,
  type Asset,
  dist,
  segments,
  resource,
  id,
  entity,
  local,
  rad,
  round,
  clamp,
  kinds,
  camera,
} from './model'
import {
  assetLibrary,
  draft,
  mergeLibraryAssets,
  readAsset,
  parseProject,
  removeLibraryAsset,
  saveFile,
} from './io'
import {
  Context,
  Icon,
  Inspector,
  MapPanel,
  ResourcePanel,
  AssetLibraryPanel,
  useEditor,
  type Binding,
  type Tool,
} from './panels'
import { Graph } from './graph'
import { Player, useCanvas } from './player'
import { floor } from './motion'
import './style.css'
import demo from '../examples/松木湾工坊.bole?raw'
const template = () => parseProject(demo)
const defaults = { grid: false, snap: true, collision: false, points: false, locked: false, portrait: false }
type Flags = typeof defaults
type Menu = { x: number; y: number; id: string; group: boolean }
const groups: Kind[][] = [
  ['npc', 'car', 'maker', 'store', 'shop'],
  ['belt', 'deck', 'ramp'],
  ['prop', 'fx'],
]
function button(title: string, I: typeof Box, fn: () => void, active = false, disabled = false) {
  return (
    <button
      key={title}
      title={title}
      aria-label={title}
      className={active ? 'on' : ''}
      onClick={fn}
      disabled={disabled}
    >
      <I size={16} />
    </button>
  )
}
function openFile(accept: string, load: (f: File) => void) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.onchange = () => {
    const f = input.files?.[0]
    if (f) load(f)
  }
  input.click()
}
const snapshot = (p: Project) => ({ ...structuredClone({ ...p, assets: [] }), assets: [...p.assets] })
function App({ initial }: { initial: Project }) {
  const [p, setProject] = useState(initial),
    [page, pageSet] = useState('场景'),
    [tab, setTab] = useState('功能'),
    [flags, flagSet] = useState(defaults),
    [map, mapSet] = useState(false),
    [play, playSet] = useState(false)
  const [selected, select] = useState([initial.objects[0].id]),
    [res, resSet] = useState(initial.resources[0]?.id),
    [tool, setTool] = useState<Tool>('选择'),
    [status, statusSet] = useState('本机草稿'),
    [message, msg] = useState(''),
    [menu, menuSet] = useState<Menu>(),
    [chooser, chooserSet] = useState<Kind>(),
    [files, filesSet] = useState(false),
    [search, searchSet] = useState(''),
    [fold, foldSet] = useState<string[]>(initial.groups.map((g) => g.id))
  const [pose, setPose] = useState({ id: '', clip: '', progress: 0, playing: false })
  const [_, tick] = useState(0),
    refresh = () => tick((i) => i + 1)
  const ref = useRef({ back: [] as Project[], future: [] as Project[], last: '', at: 0, save: 0, timer: 0 })
  const h = ref.current
  const brush = useRef<Binding['brush']>({
    kind: 'prop',
    model: '',
    radius: 1.1,
    space: 1.4,
    group: '',
    layer: '',
    feather: 0,
    opacity: 1,
    randomSize: 0,
    randomYaw: 0,
    randomPitch: 0,
    randomRoll: 0,
    randomOffset: 0,
    avoidOverlap: true,
    autoGround: true,
  }).current
  const [assetId, setAssetId] = useState(initial.assets[0]?.id || '')
  const previewCam = useRef({ ...camera(), zoom: 2.8, tilt: 25, y: 0.3 })
  const o = p.objects.find((x) => x.id === selected[0]) || p.objects[0],
    r = p.resources.find((x) => x.id === res) || p.resources[0],
    assetLibraryPage = page === '素材库',
    library = page === '资源库',
    graph = page === '蓝图'
  function notify(text: string) {
    msg(text)
    clearTimeout(h.timer)
    h.timer = window.setTimeout(() => msg(''), 4200)
  }
  function edit(fn: () => void, key = '') {
    const now = Date.now()
    if (!key || key !== h.last || now - h.at > 600) {
      h.back.push(snapshot(p))
      if (h.back.length > 75) h.back.shift()
    }
    h.last = key
    h.at = now
    h.future.length = 0
    fn()
    setProject({ ...p })
  }
  function undo(redo = false) {
    const target = (redo ? h.future : h.back).pop()
    if (!target) return
    ;(redo ? h.back : h.future).push(snapshot(p))
    h.last = ''
    setProject(target)
  }
  async function save() {
    const revision = ++h.save
    try {
      await draft(p)
      if (h.save === revision) statusSet('已保存')
    } catch {
      statusSet('保存失败')
      notify('本机保存失败，请按 Ctrl+S 下载工程')
    }
  }
  useEffect(() => {
    statusSet('保存中')
    const t = setTimeout(save, 480)
    const hide = () => {
      void draft(p)
    }
    window.addEventListener('pagehide', hide)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pagehide', hide)
    }
  }, [p])
  function choose(keys: string[]) {
    select(keys)
    mapSet(false)
    if (keys[0] !== o.id) {
      setTool('选择')
      setPose({ id: '', clip: '', progress: 0, playing: false })
    }
  }
  function changePage(next: string) {
    pageSet(next)
    setTool('选择')
    mapSet(false)
    searchSet('')
    setPose({ id: '', clip: '', progress: 0, playing: false })
  }
  function replace(q: Project) {
    q.assets = [
      ...q.assets,
      ...p.assets.filter((asset) => !q.assets.some((current) => current.id === asset.id)),
    ]
    h.back.length = h.future.length = 0
    h.last = ''
    setProject(q)
    choose([q.objects[0].id])
    resSet(q.resources[0]?.id)
    foldSet(q.groups.map((g) => g.id))
    changePage('场景')
    flagSet(defaults)
    setTab('功能')
  }
  function confirmReplace(q: Project) {
    if (confirm('将替换当前本机草稿。请先用 Ctrl+S 下载需要保留的工程。继续吗？')) replace(q)
  }
  function open() {
    openFile('.bole', async (f) => {
      try {
        if (!f.name.toLowerCase().endsWith('.bole')) throw Error('请选择 .bole 文件')
        confirmReplace(parseProject(await f.text()))
      } catch (e) {
        notify(String(e))
      }
    })
  }
  function upload(type: Asset['type'], apply: (id: string) => void) {
    openFile(
      { model: '.glb', image: '.jpg,.jpeg,.png,.webp', audio: '.wav,.mp3,.ogg,.m4a' }[type],
      async (f) => {
        try {
          const asset = await readAsset(f, type)
          await assetLibrary(asset)
          edit(() => {
            p.assets.push(asset)
            apply(asset.id)
          })
          notify('已导入 ' + asset.name)
        } catch (e) {
          notify('导入失败 ' + String(e))
        }
      },
    )
  }
  function position(a: Entity) {
    const orig = { x: a.x, z: a.z }
    for (let i = 0; i < 120; i++) {
      const x = Math.round(orig.x + Math.sqrt(i) * 1.25 * Math.cos(i * 2.4)),
        z = Math.round(orig.z + Math.sqrt(i) * 1.25 * Math.sin(i * 2.4))
      if (Math.abs(x) + a.w / 2 > p.width / 2 || Math.abs(z) + a.d / 2 > p.depth / 2) continue
      if (
        p.objects.some(
          (b) =>
            b.visible &&
            Math.abs(b.x - x) < (b.w * b.size + a.w) / 2 + 0.1 &&
            Math.abs(b.z - z) < (b.d * b.size + a.d) / 2 + 0.1,
        )
      )
        continue
      a.x = x
      a.z = z
      if (a.kind === 'belt')
        a.path = [
          { x, z },
          { x: x + 3, z },
        ]
      break
    }
    return a
  }
  function add(k: Kind, model = '') {
    const material = p.assets.find((asset) => asset.id === model)
    const a = position(
      entity(
        k,
        round(p.cam.x),
        round(p.cam.z),
        kinds[k] + ' ' + (p.objects.filter((x) => x.kind === k).length + 1),
        model,
      ),
    )
    if (k === 'shop') a.blocks[0].resource = p.resources.find((r) => r.role === '货币')?.id || 'coin'
    if (material) {
      a.size = material.defaultSize || 1
      a.yaw = material.defaultYaw || 0
      a.pitch = material.defaultPitch || 0
      a.roll = material.defaultRoll || 0
    }
    if (model) a.name = p.assets.find((x) => x.id === model)?.name.replace(/\.glb$/i, '') || a.name
    edit(() => p.objects.push(a))
    choose([a.id])
    setTab('功能')
  }
  function group() {
    const name = prompt('新建分组', '分组 ' + (p.groups.length + 1))
    if (name) edit(() => p.groups.push({ id: id(), name }))
  }
  function removeAsset(assetId: string) {
    const used = p.objects.some(
      (a) =>
        a.model === assetId ||
        a.blocks.some((b) => [b.corner, b.runClip, b.stopClip].includes(assetId)) ||
        a.rules.some((r) => [r.image, r.sound].includes(assetId)),
    ) ||
      p.resources.some((r) => r.model === assetId) ||
      p.layers.some((l) => l.image === assetId) ||
      p.rules.some((r) => [r.image, r.sound].includes(assetId))
    if (used) {
      notify('素材仍被对象或事件引用')
      return
    }
    const next = p.assets.filter((a) => a.id !== assetId)
    edit(() => {
      p.assets = next
    })
    void removeLibraryAsset(assetId)
    setAssetId(next[0]?.id || '')
  }
  function members(m?: Menu) {
    return m?.group
      ? p.objects.filter((a) => a.group === m.id)
      : p.objects.filter((a) => (m && !selected.includes(m.id) ? [m.id] : selected).includes(a.id))
  }
  function remove(m?: Menu) {
    if (library) {
      if (!r) return
      if (p.objects.some((a) => a.blocks.some((b) => [b.input, b.resource, b.currency].includes(r.id)))) {
        notify('资源仍被功能引用')
        return
      }
      edit(() => p.resources.splice(p.resources.indexOf(r), 1))
      resSet(p.resources[0]?.id)
      return
    }
    const items = members(m).filter((a) => a.kind !== 'hero')
    if (items.some((a) => a.kind === 'belt')) {
      notify('传送带请按住 Ctrl 点击具体段删除')
      return
    }
    if (m?.group && !confirm('删除分组及其中的 ' + items.length + ' 个对象？')) return
    if (!items.length && !m?.group) {
      notify('需要保留主角')
      return
    }
    edit(() => {
      p.objects = p.objects.filter((a) => !items.includes(a))
      if (m?.group) {
        p.groups = p.groups.filter((g) => g.id !== m.id)
        for (const a of p.objects) if (a.group === m.id) a.group = ''
      }
      const removed = items.map((a) => a.id)
      for (const a of p.objects) {
        for (const b of a.blocks) {
          for (const k of ['from', 'to', 'rewardTo'] as const) if (removed.includes(b[k])) b[k] = ''
          for (const s of b.seats) if (removed.includes(s.npc)) s.npc = ''
        }
        for (const k of ['from', 'to'] as const) if (removed.includes(a[k])) a[k] = ''
      }
    })
    choose([p.objects[0].id])
  }
  function cutBelt(owner: string, segment: number) {
    const belt = p.objects.find((a) => a.id === owner && a.kind === 'belt')
    if (!belt) return
    const total = Math.max(0, segments(belt.path).length - 1),
      cuts = new Set((belt.pathCuts || []).filter((i) => i >= 0 && i < total))
    if (segment < 0 || segment >= total || cuts.has(segment)) return
    cuts.add(segment)
    if (cuts.size >= total) {
      edit(() => {
        p.objects = p.objects.filter((a) => a !== belt)
      })
      choose([p.objects.find((a) => a.kind === 'hero')?.id || ''])
      return
    }
    edit(() => {
      belt.pathCuts = [...cuts].sort((a, b) => a - b)
    })
    choose([belt.id])
  }
  function duplicate(m?: Menu) {
    if (library && r) {
      const next = { ...r, id: id(), name: r.name + ' 副本' }
      edit(() => p.resources.push(next))
      resSet(next.id)
      return
    }
    const items = members(m),
      copies = structuredClone(items),
      ids = new globalThis.Map<string, string>()
    for (const a of copies) for (const t of [a, ...a.blocks, ...a.rules]) ids.set(t.id, id())
    const groupId = id()
    for (const a of copies) {
      if (a.kind === 'hero') a.kind = 'npc'
      a.id = ids.get(a.id)!
      a.name += ' 副本'
      a.x += 1
      a.z -= 1
      a.path.forEach((x) => {
        x.x += 1
        x.z -= 1
      })
      for (const x of [a, ...a.blocks, ...a.rules])
        for (const key of Object.keys(x)) {
          const v = (x as any)[key]
          if (ids.has(v)) (x as any)[key] = ids.get(v)
        }
      if (m?.group) a.group = groupId
    }
    edit(() => {
      if (m?.group) p.groups.push({ id: groupId, name: p.groups.find((g) => g.id === m.id)!.name + ' 副本' })
      p.objects.push(...copies)
    })
    choose(copies.map((a) => a.id))
  }
  function focus() {
    if (library || assetLibraryPage) {
      const size = assetLibraryPage
        ? p.assets.find((asset) => asset.id === assetId)?.defaultSize || 1
        : r?.size || 1
      if (size)
        Object.assign(previewCam.current, {
          ...camera(),
          zoom: Math.max(1, size * 3.8),
          tilt: 25,
          y: size / 2,
        })
      return
    }
    if (graph) changePage('场景')
    edit(() => Object.assign(p.cam, { x: o.x, z: o.z, y: o.y, zoom: Math.max(7, o.size * o.w * 4) }))
  }
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault()
        saveFile(p)
        return
      }
      if (
        play ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      if (e.ctrlKey || e.metaKey) {
        if (['z', 'y', 'd', 'o'].includes(key)) {
          e.preventDefault()
          if (key === 'd') duplicate()
          else if (key === 'o') open()
          else undo(key === 'y' || e.shiftKey)
        }
      }
      if (key === 'delete' && !graph && !assetLibraryPage) remove()
      if (key === 'escape') {
        setTool('选择')
        menuSet(undefined)
        filesSet(false)
      }
      if (key === 'f' && !graph) focus()
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  })
  const ctx = {
    p,
    o,
    edit,
    upload,
    assetId,
    setAssetId,
    addObject: add,
    removeAsset,
    tool,
    setTool,
    brush,
    refresh,
    pose,
    setPose,
  }
  function drop(group: string, e: React.DragEvent) {
    e.preventDefault()
    const ids = e.dataTransfer.getData('text/plain').split(',')
    edit(() => p.objects.filter((a) => ids.includes(a.id)).forEach((a) => (a.group = group)))
    foldSet(fold.filter((x) => x !== group))
  }
  function context(e: React.MouseEvent, id: string, group = false) {
    e.preventDefault()
    e.stopPropagation()
    menuSet({
      x: Math.min(e.clientX, innerWidth - 160),
      y: Math.min(e.clientY, innerHeight - 145),
      id,
      group,
    })
  }
  function entry(a: Entity) {
    return (
      <div
        key={a.id}
        className={'entry ' + (selected.includes(a.id) ? 'selected ' : '') + (a.group ? 'indented' : '')}
        draggable
        onDragStart={(e) =>
          e.dataTransfer.setData('text/plain', selected.includes(a.id) ? selected.join(',') : a.id)
        }
        onClick={(e) =>
          choose(
            e.ctrlKey || e.shiftKey
              ? selected.includes(a.id)
                ? selected.filter((x) => x !== a.id)
                : [a.id, ...selected]
              : [a.id],
          )
        }
        onDoubleClick={() => edit(() => Object.assign(p.cam, { x: a.x, z: a.z, zoom: 9 }))}
        onContextMenu={(e) => context(e, a.id)}
      >
        <Icon kind={a.kind} />
        <span>{a.name}</span>
        <button
          title="切换可见性"
          onClick={(e) => {
            e.stopPropagation()
            edit(() => (a.visible = !a.visible))
          }}
        >
          {a.visible ? <Eye /> : <EyeOff />}
        </button>
      </div>
    )
  }
  const match = (a: { name: string }) => a.name.toLowerCase().includes(search.toLowerCase())
  const toast = message && <div className="toast">{message}</div>
  if (play)
    return (
      <Context.Provider value={ctx}>
        <Player close={() => playSet(false)} notify={notify} />
        {toast}
      </Context.Provider>
    )
  return (
    <Context.Provider value={ctx}>
      <div
        className="app"
        onClick={() => {
          menuSet(undefined)
          filesSet(false)
        }}
      >
        <header>
          <div className="brand">
            <div className="mark">
              <Box strokeWidth={2.3} />
            </div>
            3D 视频工作台
          </div>
          <button
            className="project"
            title="工程菜单"
            onClick={(e) => {
              e.stopPropagation()
              filesSet(!files)
            }}
          >
            <span>{p.name}</span>
            <ChevronDown />
          </button>
          {files && (
            <div className="menu file">
              <button onClick={() => confirmReplace(blank())}>
                <FilePlus2 />
                新建空白工程
              </button>
              <button onClick={() => confirmReplace(template())}>
                <Mountain />
                打开示例工程
              </button>
              <button onClick={open}>
                <FolderOpen />
                打开 .bole
              </button>
              <button onClick={() => saveFile(p)}>
                <Download />
                下载 .bole　Ctrl+S
              </button>
              <button
                onClick={() => {
                  const name = prompt('工程名称', p.name)
                  if (name) edit(() => (p.name = name))
                }}
              >
                重命名工程
              </button>
            </div>
          )}
          <nav>
            {[Layers, Boxes, Database, Workflow].map((I, i) => {
              const title = ['场景', '素材库', '资源库', '蓝图'][i]
              return (
                <button
                  key={title}
                  className={page === title ? 'active' : ''}
                  onClick={() => changePage(title)}
                >
                  <I />
                  {title}
                </button>
              )
            })}
          </nav>
          <div className="end row">
            <small className="save">
              <CloudCheck />
              {status}
            </small>
            <button onClick={save} title="本机保存">
              <Save />
              <span>本机保存</span>
            </button>
            <button title="录制列表" onClick={() => playSet(true)}>
              <Clapperboard />
              {p.takes.length}
            </button>
            <button className="primary" onClick={() => playSet(true)}>
              <Play fill="currentColor" />
              试玩录制
            </button>
          </div>
        </header>
        {graph ? (
          <Graph select={(s) => choose([s])} locate={focus} />
        ) : (
          <>
            <aside className="left">
              <h3>
                {assetLibraryPage ? <Boxes /> : library ? <Database /> : <Layers />}
                {assetLibraryPage ? '素材库' : library ? '资源列表' : '场景层级'}
                <small>{(assetLibraryPage ? p.assets : library ? p.resources : p.objects).length}</small>
                <span className="end" />
                {assetLibraryPage
                  ? button('导入模型素材', Upload, () => upload('model', (id) => setAssetId(id)))
                  : library
                    ? button('新建资源', Plus, () => {
                        const a = resource('新资源', 'box', '自定义')
                        edit(() => p.resources.push(a))
                        resSet(a.id)
                      })
                    : button('新建分组', FolderPlus, group)}
              </h3>
              <div className="search">
                <Search />
                <input
                  placeholder={assetLibraryPage ? '搜索素材' : library ? '搜索资源' : '搜索对象'}
                  value={search}
                  onChange={(e) => searchSet(e.target.value)}
                />
              </div>
              <div className="tree scroll" onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop('', e)}>
                {assetLibraryPage ? (
                  Array.from(new Set(p.assets.map((a) => a.category || '未分类'))).map((category) => (
                    <div key={category}>
                      <div className="group">
                        <ChevronDown />
                        {category}
                      </div>
                      {p.assets
                        .filter((a) => (a.category || '未分类') === category && match(a))
                        .map((a) => (
                          <div
                            key={a.id}
                            className={'entry ' + (assetId === a.id ? 'selected' : '')}
                            onClick={() => setAssetId(a.id)}
                          >
                            <Box />
                            <span>{a.name}</span>
                            {a.builtIn && <small>内置</small>}
                          </div>
                        ))}
                    </div>
                  ))
                ) : library ? (
                  Array.from(new Set(p.resources.map((a) => a.role))).map((role) => (
                    <div key={role}>
                      <div className="group">
                        <ChevronDown />
                        {role}
                      </div>
                      {p.resources
                        .filter((a) => a.role === role && match(a))
                        .map((a) => (
                          <div
                            key={a.id}
                            className={'entry ' + (r === a ? 'selected' : '')}
                            onClick={() => resSet(a.id)}
                          >
                            <Box />
                            {a.name}
                          </div>
                        ))}
                    </div>
                  ))
                ) : (
                  <>
                    {p.objects.filter((a) => !a.group && match(a)).map(entry)}
                    {p.groups.map((g) => {
                      const list = p.objects.filter((a) => a.group === g.id && match(a)),
                        closed = fold.includes(g.id) && !search
                      return (
                        <div
                          key={g.id}
                          onDrop={(e) => {
                            e.stopPropagation()
                            drop(g.id, e)
                          }}
                        >
                          <div
                            className="group"
                            onContextMenu={(e) => context(e, g.id, true)}
                            onClick={() => foldSet(closed ? fold.filter((x) => x !== g.id) : [...fold, g.id])}
                          >
                            {closed ? <ChevronRight /> : <ChevronDown />}
                            <Boxes />
                            {g.name}
                            <small>{list.length}</small>
                          </div>
                          {!closed && list.map(entry)}
                        </div>
                      )
                    })}
                  </>
                )}
              </div>
              <div className="pad">
                {!library && !assetLibraryPage && (
                  <button
                    className={map ? 'on' : ''}
                    onClick={() => {
                      mapSet(!map)
                      setTool('选择')
                    }}
                  >
                    <Map />
                    地图与笔刷
                  </button>
                )}
                <button
                  className="outlined"
                  onClick={() =>
                    upload('model', (id) => {
                      setAssetId(id)
                      changePage('素材库')
                    })
                  }
                >
                  <Upload />
                  导入 GLB
                </button>
              </div>
            </aside>

            <main className="workspace">
              <div className="bar">
                {button('撤销 Ctrl+Z', Undo2, () => undo(), false, !h.back.length)}
                {button('重做 Ctrl+Y', Redo2, () => undo(true), false, !h.future.length)}
                <i />
                {!library && !assetLibraryPage && (
                  <>
                    {button('选择工具', MousePointer2, () => setTool('选择'), tool === '选择')}
                    {button('显示网格', Grid3X3, () => flagSet({ ...flags, grid: !flags.grid }), flags.grid)}
                    {button('吸附网格', Magnet, () => flagSet({ ...flags, snap: !flags.snap }), flags.snap)}
                    {button(
                      '碰撞体预览',
                      Scan,
                      () => flagSet({ ...flags, collision: !flags.collision }),
                      flags.collision,
                    )}
                    {button(
                      '交互点预览',
                      LocateFixed,
                      () => flagSet({ ...flags, points: !flags.points }),
                      flags.points,
                    )}
                    <i />
                  </>
                )}
                {!assetLibraryPage && button('复制 Ctrl+D', Copy, () => duplicate())}
                {!assetLibraryPage &&
                  button(
                    selected.some((id) => p.objects.find((a) => a.id === id)?.kind === 'belt')
                      ? 'Ctrl 点击删除传送带段'
                      : '删除 Delete',
                    Trash2,
                    () => remove(),
                    false,
                    selected.some((id) => p.objects.find((a) => a.id === id)?.kind === 'belt'),
                  )}
                <span className="end" />
                {button('聚焦 F', Focus, focus)}
                {button('恢复默认视角', RotateCcw, () =>
                  library || assetLibraryPage
                    ? focus()
                    : edit(() => (p.cam = { ...camera(), yaw: 22, tilt: 39, zoom: p.width > 40 ? 30 : 19 })),
                )}
                {!library && !assetLibraryPage && (
                  <>
                    {button(
                      '锁定视角',
                      flags.locked ? Lock : Unlock,
                      () => flagSet({ ...flags, locked: !flags.locked }),
                      flags.locked,
                    )}
                    {button(
                      '竖屏预览',
                      Smartphone,
                      () => flagSet({ ...flags, portrait: !flags.portrait }),
                      flags.portrait,
                    )}
                  </>
                )}
              </div>
              <Viewport
                library={library || assetLibraryPage}
                resId={library ? r?.id : assetId}
                assetPreview={assetLibraryPage}
                previewCam={previewCam}
                flags={flags}
                selected={selected}
                choose={choose}
                tab={map ? '地图' : tab}
                notify={notify}
                context={context}
                cutBelt={cutBelt}
              />
              {!library && !assetLibraryPage && (
                <div className="dock">
                  {groups.map((list, i) => (
                    <div className="modules" key={i}>
                      <small>{['交互对象', '运输与地形', '装饰与表现'][i]}</small>
                      <div>
                        {list.map((k) => (
                          <button
                            key={k}
                            title={kinds[k] + ' · 从素材库选择模型并配置该类对象'}
                            onClick={() => chooserSet(k)}
                          >
                            <Icon kind={k} />
                            {kinds[k]}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </main>
            <aside className="right">
              <h3>
                <SlidersHorizontal />
                {assetLibraryPage ? '素材属性' : library ? '资源属性' : map ? '地图与笔刷' : '属性检查器'}
                <span className="end" />
                {!library && !assetLibraryPage && map && (
                  <button
                    onClick={() => {
                      mapSet(false)
                      setTool('选择')
                    }}
                  >
                    返回对象
                  </button>
                )}
                {selected.length > 1 && !map && !library && !assetLibraryPage && (
                  <small>已选 {selected.length}</small>
                )}
              </h3>
              {assetLibraryPage ? (
                <AssetLibraryPanel />
              ) : library ? (
                <div className="scroll">{r && <ResourcePanel key={r.id} r={r} />}</div>
              ) : map ? (
                <MapPanel />
              ) : (
                <Inspector tab={tab} setTab={setTab} selected={selected} />
              )}
            </aside>
          </>
        )}
        {menu && (
          <div className="menu" style={{ left: menu.x, top: menu.y }}>
            <button
              onClick={() => {
                const target = (menu.group ? p.groups : p.objects).find((a) => a.id === menu.id)!
                const name = prompt('编辑名称', target.name)
                if (name) edit(() => (target.name = name))
                if (!menu.group) choose([target.id])
              }}
            >
              编辑名称
            </button>
            {menu.group && (
              <button onClick={() => choose(members(menu).map((a) => a.id))}>选中组内对象</button>
            )}
            <button onClick={() => duplicate(menu)}>复制</button>
            <button onClick={() => remove(menu)}>删除</button>
          </div>
        )}
        {chooser && (
          <div className="assetChooser" onClick={() => chooserSet(undefined)}>
            <div className="assetChooserPanel" onClick={(e) => e.stopPropagation()}>
              <h3>选择{kinds[chooser]}</h3>
              <div className="assetChooserGrid">
                {p.assets
                  .filter((a) => a.type === 'model' && (a.tags || []).includes(chooser))
                  .map((a) => (
                    <button
                      key={a.id}
                      onClick={() => {
                        add(chooser, a.id)
                        chooserSet(undefined)
                      }}
                    >
                      <Box />
                      {a.name}
                    </button>
                  ))}
                {!p.assets.some((a) => a.type === 'model' && (a.tags || []).includes(chooser)) && (
                  <small>素材库中没有符合条件的模型，请先导入或给模型赋予该类型。</small>
                )}
              </div>
              <button
                onClick={() => {
                  pageSet('素材库')
                  chooserSet(undefined)
                }}
              >
                打开素材库
              </button>
            </div>
          </div>
        )}
        {toast}
      </div>
    </Context.Provider>
  )
}
type ViewProps = {
  library: boolean
  resId: string
  assetPreview?: boolean
  previewCam: React.MutableRefObject<CameraData>
  flags: Flags
  selected: string[]
  choose: (keys: string[]) => void
  tab: string
  notify: (m: string) => void
  context: (e: React.MouseEvent, id: string) => void
  cutBelt: (owner: string, segment: number) => void
}
function Viewport({
  library,
  resId,
  assetPreview = false,
  previewCam,
  flags,
  selected,
  choose,
  tab,
  notify,
  context,
  cutBelt,
}: ViewProps) {
  const { p, o, tool, setTool, edit, brush, pose, setPose } = useEditor()
  const drag = useRef<{
    mode: string
    x: number
    y: number
    from: XY
    last: XY
    objects: { o: Entity; x: number; z: number; path: XY[] }[]
    handle?: string
    owner?: string
    moved: boolean
    token: string
  } | null>(null)
  const material = assetPreview ? p.assets.find((a) => a.id === resId) : undefined
  const preview = library
      ? assetPreview && material
        ? { ...resource(material.name, material.id, '自定义'), size: material.defaultSize || 1 }
        : p.resources.find((a) => a.id === resId)
      : undefined,
    cam = library ? previewCam.current : p.cam
  useEffect(() => {
    if (library && preview)
      Object.assign(previewCam.current, { zoom: Math.max(1.5, preview.size * 4), y: preview.size / 2 })
  }, [library, assetPreview, resId])
  const { canvas, stage, backend, compat } = useCanvas(
    p,
    (s, dt) => {
      if (pose.playing && pose.clip) setPose({ ...pose, progress: (pose.progress + dt * 0.5) % 1 })
      s.draw(p, cam, {
        selected: library ? [] : selected,
        grid: flags.grid,
        points: flags.points || tab === '点位',
        collision: flags.collision || tab === '碰撞',
        path: tool !== '选择' || tab === '行为',
        mounts: tab === '角色' || tab === '点位',
        preview,
        pose,
      })
    },
    notify,
  )
  const point = (e: PE) => {
    const r = e.currentTarget.getBoundingClientRect()
    return stage.current!.point(e.clientX - r.left, e.clientY - r.top)
  }
  const snap = (n: number, e: PE) => (flags.snap || e.ctrlKey ? Math.round(n) : round(n))
  function paint(e: PE, first = false) {
    const d = drag.current!,
      q = point(e),
      space = tool === '模型笔刷' ? brush.space : Math.max(0.07, brush.radius * 0.22)
    if (Math.abs(q.x) > p.width / 2 || Math.abs(q.z) > p.depth / 2 || (!first && dist(d.last, q) < space))
      return
    const x = round(q.x),
      z = round(q.z)
    const seeded = (n: number) => {
      const value = Math.sin(n * 12.9898 + x * 78.233 + z * 37.719) * 43758.5453
      return value - Math.floor(value)
    }
    if (tool === '模型笔刷') {
      edit(() => {
        if (!p.groups.some((g) => g.id === brush.group)) {
          brush.group = id()
          p.groups.push({ id: brush.group, name: '笔刷组 ' + (p.groups.length + 1) })
        }
        const n = Math.min(4, Math.floor(brush.radius / space))
        for (let ix = -n; ix <= n; ix++)
          for (let iz = -n; iz <= n; iz++) {
            if (Math.hypot(ix, iz) * space > brush.radius) continue
            const a = entity(
              brush.kind,
              round(x + ix * space + (seeded(ix * 13 + iz * 17) - 0.5) * brush.randomOffset),
              round(z + iz * space + (seeded(ix * 19 + iz * 23) - 0.5) * brush.randomOffset),
              kinds[brush.kind],
              brush.model,
            )
            const randomIndex = ix * 37 + iz * 53
            a.size = Math.max(0.05, 1 + (seeded(randomIndex + 1) - 0.5) * 2 * brush.randomSize)
            a.yaw = (seeded(randomIndex + 2) - 0.5) * 2 * brush.randomYaw
            a.pitch = (seeded(randomIndex + 3) - 0.5) * 2 * brush.randomPitch
            a.roll = (seeded(randomIndex + 4) - 0.5) * 2 * brush.randomRoll
            if (brush.autoGround) a.y = floor(p, { x: a.x, z: a.z })
            if (
              brush.avoidOverlap &&
              p.objects.some((b) => b.group === brush.group && dist(a, b) < space * 0.92)
            )
              continue
            a.group = brush.group
            p.objects.push(a)
          }
      }, d.token)
    } else if (tool.includes('蒙版')) {
      const l = p.layers.find((a) => a.id === brush.layer) || p.layers.at(-1)
      if (l && !l.locked)
        edit(() => {
          const n = first ? 1 : Math.min(150, Math.ceil(dist(d.last, q) / space))
          for (let i = 1; i <= n; i++)
            l.strokes.push({
              x: round(d.last.x + ((x - d.last.x) * i) / n),
              z: round(d.last.z + ((z - d.last.z) * i) / n),
              erase: tool === '擦除蒙版',
              r: brush.radius,
              feather: brush.feather,
              opacity: brush.opacity,
            })
        }, d.token)
    } else if (first || dist(d.last, q) > 1) {
      const a = { x: snap(x, e), z: snap(z, e) }
      if (!o.path.length || dist(a, o.path.at(-1)!) > 0.01)
        edit(() => {
          o.path.push(a)
          if (o.path.length === 1 && o.kind === 'belt') Object.assign(o, a)
        }, d.token)
    }
    d.last = { x, z }
  }
  function down(e: PE<HTMLCanvasElement>) {
    if (!stage.current) return
    const el = e.currentTarget,
      hit = stage.current.pick(e.nativeEvent.offsetX, e.nativeEvent.offsetY),
      q = point(e)
    el.setPointerCapture(e.pointerId)
    if (e.ctrlKey && hit?.owner && hit.segment !== undefined) {
      cutBelt(hit.owner, hit.segment)
      drag.current = null
      return
    }
    const pathTool = tool === '绘制路线' || tool === '铺设传送带'
    let mode =
      e.button === 2 || library
        ? 'rotate'
        : e.button === 1
          ? 'pan'
          : tool !== '选择' && !(pathTool && hit?.owner)
            ? 'paint'
            : hit?.handle
              ? 'handle'
              : hit?.owner
                ? 'object'
                : 'pan'
    let list = selected
    if (mode === 'object' && hit?.owner) {
      if (e.shiftKey) {
        choose(
          selected.includes(hit.owner) ? selected.filter((x) => x !== hit.owner) : [hit.owner, ...selected],
        )
        return
      }
      if (!selected.includes(hit.owner)) {
        list = [hit.owner]
        choose(list)
      }
    }
    drag.current = {
      mode,
      x: e.clientX,
      y: e.clientY,
      from: q,
      last: q,
      objects: p.objects
        .filter((a) => list.includes(a.id))
        .map((o) => ({ o, x: o.x, z: o.z, path: o.path.map((v) => ({ ...v })) })),
      handle: hit?.handle,
      owner: hit?.owner,
      moved: false,
      token: id(),
    }
    if (mode === 'paint') paint(e, true)
  }
  function motion(e: PE<HTMLCanvasElement>) {
    const d = drag.current
    if (!d || !stage.current) return
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return
    d.moved = true
    d.x = e.clientX
    d.y = e.clientY
    if (d.mode === 'rotate' || d.mode === 'pan') {
      if (flags.locked && !library) return
      function update() {
        if (d!.mode === 'rotate') {
          cam.yaw = round(cam.yaw - dx * 0.35)
          cam.tilt = clamp(round(cam.tilt + (library ? -1 : 1) * dy * 0.3), 4, 89)
        } else {
          const a = cam.yaw * rad,
            s = cam.zoom / Math.max(canvas.current!.clientWidth, canvas.current!.clientHeight),
            z = dy / Math.sin(cam.tilt * rad)
          cam.x += (-dx * Math.cos(a) - z * Math.sin(a)) * s
          cam.z += (-dx * Math.sin(a) + z * Math.cos(a)) * s
        }
      }
      if (library) update()
      else edit(update, d.token)
      return
    }
    if (d.mode === 'paint') {
      paint(e)
      return
    }
    const q = point(e)
    if (d.handle) {
      const b = o.blocks.find((a) => a.id === d.handle)
      if (!b) return
      const target = b.kind === '携带' ? b.mount : b.point
      const delta = local(o, { x: o.x + q.x - d.from.x, z: o.z + q.z - d.from.z })
      edit(() => {
        target.x = round(target.x + delta.x)
        target.z = round(target.z + delta.z)
      }, d.token)
      d.from = q
    } else
      edit(() => {
        for (const a of d.objects) {
          const x = snap(a.x + q.x - d.from.x, e),
            z = snap(a.z + q.z - d.from.z, e)
          Object.assign(a.o, {
            x,
            z,
            path: a.path.map((v) => ({ x: round(v.x + x - a.x), z: round(v.z + z - a.z) })),
          })
        }
      }, d.token)
  }
  function end(e: PE<HTMLCanvasElement>) {
    const d = drag.current
    drag.current = null
    if (e.button === 2 && !d?.moved && d?.owner && !library) context(e, d.owner)
  }
  return (
    <div className="viewport">
      <div className={flags.portrait && !library ? 'portrait' : 'fill'}>
        <canvas
          key={String(compat)}
          ref={canvas}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={down}
          onPointerMove={motion}
          onPointerUp={end}
          onPointerCancel={() => (drag.current = null)}
          onWheel={(e) => {
            if (flags.locked && !library) return
            const zoom = clamp(round(cam.zoom * Math.exp(e.deltaY * 0.001)), 0.25, 850)
            if (library) cam.zoom = zoom
            else edit(() => (cam.zoom = zoom), 'zoom')
          }}
        />
      </div>
      <div className="vlabel">
        {library ? '资源预览' : flags.portrait ? '9 : 16　竖屏预览' : '正交视图'}
        <i />
        {backend || '初始化中'}
      </div>
      {tool !== '选择' && (
        <button className="finish" onClick={() => setTool('选择')}>
          {tool} · 完成 Esc
        </button>
      )}
      <span className="help">{library ? '拖动旋转　滚轮缩放' : '右键旋转　中键平移　滚轮缩放'}</span>
    </div>
  )
}
async function boot() {
  let p: Project | undefined
  try {
    const data = await draft()
    if (data) p = parseProject(JSON.stringify(data))
  } catch (e) {
    console.warn(e)
  }
  try {
    const shared = (await assetLibrary()) || []
    p = mergeLibraryAssets(p || template(), shared)
  } catch (e) {
    console.warn('素材库读取失败', e)
  }
  createRoot(document.getElementById('root')!).render(<App initial={p || template()} />)
}
void boot()
