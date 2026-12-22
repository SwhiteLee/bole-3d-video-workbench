import { useState, useContext, createContext, type ReactNode } from 'react'
import {
  Box,
  UserRound,
  Truck,
  Factory,
  Warehouse,
  Store,
  ArrowRightLeft,
  SquareStack,
  Triangle,
  TreePine,
  Sparkles,
  PersonStanding,
  ChevronDown,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  type Project,
  type Asset,
  type Entity,
  type Block,
  type Resource,
  type Rule,
  type Kind,
  kinds,
  id,
  actions,
  block,
  rule,
  level,
  seat,
  triggers,
  effects,
  jobs,
  poses,
  clamp,
  round,
  resource,
} from './model'
import { capacity } from './simulation'
import { decorations } from './art'
export const icons = {
  hero: PersonStanding,
  npc: UserRound,
  car: Truck,
  maker: Factory,
  store: Warehouse,
  shop: Store,
  belt: ArrowRightLeft,
  deck: SquareStack,
  ramp: Triangle,
  prop: TreePine,
  fx: Sparkles,
}
export const mobile = (o: Entity) => ['hero', 'car', 'npc'].includes(o.kind)
type Options = string[] | Record<string, string>
export type Tool = '选择' | '绘制路线' | '铺设传送带' | '绘制蒙版' | '擦除蒙版' | '模型笔刷'
export type Binding = {
  p: Project
  o: Entity
  edit: (fn: () => void, key?: string) => void
  upload: (type: Asset['type'], apply: (id: string) => void) => void
  assetId: string
  setAssetId: (id: string) => void
  addObject: (kind: Kind, model?: string) => void
  removeAsset: (id: string) => void
  tool: Tool
  setTool: (t: Tool) => void
  brush: {
    kind: Kind
    model: string
    space: number
    radius: number
    group: string
    layer: string
    feather: number
    opacity: number
    randomSize: number
    randomYaw: number
    randomPitch: number
    randomRoll: number
    randomOffset: number
    avoidOverlap: boolean
    autoGround: boolean
  }
  refresh: () => void
  pose: { id: string; clip: string; progress: number; playing: boolean }
  setPose: (v: Binding['pose']) => void
}
export const Context = createContext<Binding>(null!)
export const useEditor = () => useContext(Context)
export function Icon({ kind }: { kind: Kind }) {
  const I = icons[kind] || Box
  return <I size={16} />
}
export function NumberBox({
  value,
  onChange,
  min = -1e4,
  max = 1e4,
  step = 0.1,
  label,
}: {
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  step?: number
  label?: string
}) {
  const [temp, set] = useState<string>()
  return (
    <input
      aria-label={label}
      type="number"
      min={min}
      max={max}
      step={step}
      value={temp ?? Number(value).toFixed(step === 1 ? 0 : 2)}
      onChange={(e) => {
        const x = e.target.value
        set(x)
        if (x !== '' && Number.isFinite(+x))
          onChange(clamp(step === 1 ? Math.round(+x) : round(+x), min, max))
      }}
      onBlur={() => set(undefined)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}
export function Select({
  value,
  options,
  onChange,
  label,
}: {
  value: string
  options: Options
  onChange: (s: string) => void
  label?: string
}) {
  const pairs = Array.isArray(options) ? options.map((v) => [v, v]) : Object.entries(options)
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {pairs.map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </select>
  )
}
export function Section({
  title,
  children,
  open = true,
  remove,
}: {
  title: string
  children: ReactNode
  open?: boolean
  remove?: () => void
}) {
  const [show, set] = useState(open)
  return (
    <section>
      <div className="secTitle" onClick={() => set(!show)}>
        <ChevronDown size={13} style={{ transform: show ? '' : 'rotate(-90deg)' }} />
        {title}
        {remove && (
          <button
            className="end"
            title="移除"
            onClick={(e) => {
              e.stopPropagation()
              remove()
            }}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {show && <div className="fields">{children}</div>}
    </section>
  )
}
export const names = (list: { id: string; name: string }[], def = '无') =>
  Object.fromEntries([['', def], ...list.map((r) => [r.id, r.name])])
export function Fields(target: any, refresh?: () => void) {
  return function field(key: string, label: string, opt?: Options | number, max?: number, step?: number) {
    return (
      <Context.Consumer key={`${key}-${label}`}>
        {({ edit }) => {
          const set = (value: unknown) => {
            if (refresh) {
              target[key] = value
              refresh()
            } else
              edit(
                () => (target[key] = value),
                typeof value === 'number' || typeof value === 'string'
                  ? (target.id || 'field') + key
                  : undefined,
              )
          }
          const x = target[key]
          return (
            <label className="field" key={key}>
              <span>{label}</span>
              {typeof opt === 'object' ? (
                <Select label={label} value={x} options={opt} onChange={set} />
              ) : typeof x === 'boolean' ? (
                <input type="checkbox" checked={x} onChange={(e) => set(e.target.checked)} />
              ) : typeof x === 'number' ? (
                <NumberBox value={x} onChange={set} label={label} min={opt} max={max} step={step} />
              ) : (
                <input
                  type={['color', 'bg', 'ground'].includes(key) ? 'color' : 'text'}
                  value={x || ''}
                  onChange={(e) => set(e.target.value)}
                />
              )}
            </label>
          )
        }}
      </Context.Consumer>
    )
  }
}
function XYZ({ value, angles = false }: { value: any; angles?: boolean }) {
  const f = Fields(value)
  return (
    <div className="triple">
      {angles ? (
        <>
          {f('pitch', '俯仰')}
          {f('yaw', '方向')}
          {f('roll', '侧倾')}
        </>
      ) : (
        <>
          {f('x', 'X')}
          {f('y', 'Y')}
          {f('z', 'Z')}
        </>
      )}
    </div>
  )
}
function fileOptions(p: Project, type: Asset['type'], empty = '无') {
  return names(
    p.assets.filter((a) => a.type === type),
    empty,
  )
}
export function FilePick({
  target,
  field,
  type = 'model',
  label = '模型',
  extra = {},
}: {
  target: any
  field: string
  type?: Asset['type']
  label?: string
  extra?: Options
}) {
  const { p, upload } = useEditor(),
    f = Fields(target)
  return (
    <div className="pair">
      {f(field, label, { ...fileOptions(p, type, type === 'model' ? '默认模型' : '未选择'), ...extra })}
      <button title={'导入' + label} onClick={() => upload(type, (id) => (target[field] = id))}>
        <Upload size={15} />
      </button>
    </div>
  )
}
export function Clip({ obj }: { obj: Entity | Resource }) {
  const { p, pose, setPose } = useEditor(),
    a = p.assets.find((a) => a.id === obj.model)
  if (!a) return null
  const current = pose.id === obj.id ? pose : { id: obj.id, playing: false, clip: '', progress: 0 }
  const set = (patch: Partial<typeof current>) => setPose({ ...current, ...patch })
  return (
    <>
      <small>
        {a.clips.length} 个片段 · {a.bones.length} 根骨骼
        <br />
        {a.bounds.map((x) => x.toFixed(2)).join(' × ')}
      </small>
      {!!a.clips.length && (
        <>
          <label className="field">
            预览片段
            <Select
              value={current.clip}
              options={{ '': '未选择', ...Object.fromEntries(a.clips.map((x) => [x, x])) }}
              onChange={(clip) => set({ clip, progress: 0, playing: false })}
            />
          </label>
          {current.clip && (
            <>
              <label className="field">
                预览动画
                <input
                  type="checkbox"
                  checked={current.playing}
                  onChange={() => set({ playing: !current.playing })}
                />
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step=".001"
                value={current.progress}
                onChange={(e) => set({ progress: +e.target.value, playing: false })}
              />
            </>
          )}
        </>
      )}
    </>
  )
}
export function ResourcePanel({ r }: { r: Resource }) {
  const f = Fields(r)
  return (
    <>
      <Section title="资源定义">
        {f('name', '名称')}
        {f('role', '资源角色', ['原料', '成品', '货币', '乘客', 'NPC', '自定义'])}
        <FilePick target={r} field="model" extra={decorations} />
        <Clip obj={r} />
      </Section>
      <Section title="基础变换">
        {f('size', '基础大小', 0.01)}
        <XYZ value={r} />
        <XYZ value={r} angles />
        {r.model === 'box' && f('color', '颜色')}
      </Section>
    </>
  )
}
export function AssetLibraryPanel() {
  const { p, assetId, setAssetId, edit, upload, addObject, removeAsset } = useEditor()
  const asset = p.assets.find((a) => a.id === assetId) || p.assets[0]
  if (!asset) return <p>素材库为空，请从左下角导入模型。</p>
  const f = Fields(asset)
  const usedBy = p.objects.filter(
    (o) =>
      o.model === asset.id ||
      o.blocks.some((b) => [b.corner, b.runClip, b.stopClip].includes(asset.id)) ||
      o.rules.some((r) => [r.image, r.sound].includes(asset.id)),
  )
  const referencedElsewhere =
    p.resources.some((r) => r.model === asset.id) ||
    p.layers.some((l) => l.image === asset.id) ||
    p.rules.some((r) => [r.image, r.sound].includes(asset.id))
  const tags = asset.tags || []
  const toggleTag = (kind: Kind) =>
    edit(() => {
      asset.tags = tags.includes(kind) ? tags.filter((a) => a !== kind) : [...tags, kind]
    })
  return (
    <div className="scroll">
      <div className="pad">
        <div className="row">
          <button onClick={() => upload('model', (id) => setAssetId(id))}>
            <Upload />
            导入 GLB
          </button>
          <button onClick={() => upload('image', (id) => setAssetId(id))}>
            <Upload />
            导入图片
          </button>
          <button onClick={() => upload('audio', (id) => setAssetId(id))}>
            <Upload />
            导入音效
          </button>
        </div>
      </div>
      <Section title="素材信息">
        {f('name', '名称')}
        {f('category', '素材分类', [
          '内置素材',
          '交互对象',
          '运输与地形',
          '装饰与表现',
          '资源模型',
          '音效',
          '图片',
        ])}
        <small>
          {asset.builtIn ? '内置素材 · ' : ''}
          {asset.type === 'model'
            ? asset.clips.length + ' 个动画 · ' + asset.bones.length + ' 根骨骼'
            : asset.type}
        </small>
        {asset.type === 'model' && (
          <>
            <Section title="可赋予类型">
              <div className="taggrid">
                {(
                  [
                    'hero',
                    'npc',
                    'car',
                    'maker',
                    'store',
                    'shop',
                    'belt',
                    'deck',
                    'ramp',
                    'prop',
                    'fx',
                  ] as Kind[]
                ).map((kind) => (
                  <button
                    key={kind}
                    className={tags.includes(kind) ? 'on' : ''}
                    onClick={() => toggleTag(kind)}
                    title={kinds[kind] + ' · 将此素材允许用于该对象类型'}
                  >
                    <Icon kind={kind} />
                    {kinds[kind]}
                  </button>
                ))}
              </div>
            </Section>
            <Section title="默认变换">
              {f('defaultSize', '默认大小', 0.01)}
              {f('defaultYaw', '默认方向')}
              {f('defaultPitch', '默认俯仰')}
              {f('defaultRoll', '默认侧倾')}
              {f('origin', '模型原点', ['底部', '中心', '原始'])}
            </Section>
            <Clip obj={{ ...resource(asset.name, asset.id, '自定义'), size: asset.defaultSize || 1 }} />
            <div className="row">
              {[...new Set(tags)].map((kind) => (
                <button key={kind} onClick={() => addObject(kind, asset.id)}>
                  放置{icons[kind] ? kinds[kind] : '对象'}
                </button>
              ))}
            </div>
          </>
        )}
        <button
          className="outlined"
          onClick={() => upload(asset.type, (id) => setAssetId(id))}
          disabled={asset.builtIn}
        >
          替换素材
        </button>
        {!asset.builtIn && (
          <button onClick={() => removeAsset(asset.id)} disabled={usedBy.length > 0 || referencedElsewhere}>
            {usedBy.length || referencedElsewhere
              ? '素材仍被工程内容引用'
              : '删除素材'}
          </button>
        )}
      </Section>
      <Section title="引用对象" open={false}>
        {usedBy.length ? (
          usedBy.map((o) => (
            <button key={o.id} onClick={() => setAssetId(o.model)}>
              {o.name}
            </button>
          ))
        ) : (
          <small>当前工程没有引用此素材。</small>
        )}
      </Section>
    </div>
  )
}
export function PointFields({ b }: { b: Block }) {
  const { p } = useEditor(),
    pt = b.point,
    f = Fields(pt)
  return (
    <>
      <XYZ value={pt} />
      {f('yaw', '方向角')}
      {f('shape', '范围形状', ['圆形', '矩形'])}
      {f('radius', pt.shape === '圆形' ? '半径' : '半宽', 0.05)}
      {pt.shape === '矩形' && f('depth', '半深', 0.05)}
      {f('who', '允许对象', {
        ...names(p.objects.filter(mobile), '全部'),
        hero: '主角',
        car: '载具',
        npc: '全部 NPC',
      })}
      {b.kind !== '升级' && f('trigger', '触发方式', ['自动', '按键', '事件'])}
      {(b.kind === '升级' || pt.trigger === '按键') && f('key', '交互键')}
      {f('stay', '停留秒数', 0)}
      {f('queue', '排队')}
      {f('finish', '离开完成')}
    </>
  )
}
export function BlockFields({ o, b }: { o: Entity; b: Block }) {
  const { p, edit, tool, setTool } = useEditor()
  const f = Fields(b),
    k = b.kind,
    res = names(p.resources, '选择资源'),
    targets = names(
      p.objects.filter((x) => x !== o),
      '当前对象',
    ),
    int = (key: string, label: string, min = 1) => f(key, label, min, 100000, 1),
    a = p.assets.find((a) => a.id === o.model)
  const recipes = ['加工', '消耗', '兑换'].includes(k)
  const clips = Object.fromEntries(['', ...(a?.clips || [])].map((c) => [c, c || '未绑定']))
  return (
    <>
      {f('enabled', '启用功能')}
      {recipes && (
        <>
          {f('input', '输入资源', res)}
          {int('cost', '每次消耗')}
          {f('from', '原料来源', names(p.objects, k === '加工' ? '当前对象' : '交互对象'))}
        </>
      )}
      {['生产', '存储', '加工', '携带', '运输', '兑换'].includes(k) &&
        f('resource', recipes ? '输出资源' : '资源类型', k === '携带' ? { '*': '全部资源', ...res } : res)}
      {capacity(b) && (
        <>
          {int('capacity', '容量上限')}
          {int('initial', '初始数量', 0)}
          {f('shared', '共享容量')}
        </>
      )}
      {k === '存储' && f('direction', '存取方式', ['双向', '取出', '存入'])}
      {k === '生产' && (
        <>
          {f('mode', '生产模式', ['自动', '事件'])}
          {f('overflow', '堵塞策略', ['暂停生产', '累计库存', '持续演出'])}
        </>
      )}
      {k === '运输' && (
        <>
          {f('from', '起点库存', targets)}
          {f('speed', '每秒速度', 0.01)}
          {f('running', '运行中')}
          <FilePick target={b} field="corner" label="转角模型" />
          {f('runClip', '运行动画', clips)}
          {f('stopClip', '停止动画', clips)}
        </>
      )}
      {['运输', '生产', '加工'].includes(k) && (
        <>
          {int('batch', '每批数量')}
          {f('to', '目标仓库', targets)}
        </>
      )}
      {['运输', '生产', '加工', '兑换', '消耗'].includes(k) && f('interval', '间隔 / 秒', 0.03)}
      {k === '兑换' && (
        <>
          {int('reward', '输出数量')}
          {f('rewardTo', '奖励去向', names(p.objects, '交互对象'))}
        </>
      )}
      {k === '消耗' && f('allOut', '全部消耗')}
      {capacity(b) && (
        <Section title="交接与堆叠" open={false}>
          {f('allIn', '一次接收全部')}
          {!b.allIn && f('rateIn', '接收 / 秒', 0.01)}
          {f('allOut', '一次交出全部')}
          {!b.allOut && f('rateOut', '交出 / 秒', 0.01)}
          {f('display', '资源显示', ['资源模型', '隐藏'])}
          {b.display !== '隐藏' && (
            <>
              {f('stack', '堆叠方式', ['向上', '矩阵', '自由碰撞'])}
              {b.stack === '矩阵' && (
                <>
                  {int('cols', '列数')}
                  {int('rows', '行数')}
                  {int('layers', '层数')}
                  {f('gapX', '横向间距')}
                  {f('gapZ', '纵向间距')}
                  {f('gapY', '层间高度')}
                  {f('axis', '排列方向', ['正向', '反向'])}
                </>
              )}
              {b.stack === '向上' && <Mount b={b} o={o} />}
              {b.stack === '自由碰撞' && (
                <>
                  <XYZ value={b.emitter} />
                  {Fields(b.emitter)('yaw', '发射方向')}
                  {f('power', '发射力度', 0)}
                  {f('spread', '散布范围', 0)}
                  {f('range', '物理范围', 0.1)}
                  {f('radius', '碰撞半径', 0.01)}
                </>
              )}
              {f('full', '满仓表现', ['无', '摇晃', '坍塌', '溢出', '溃散'])}
            </>
          )}
        </Section>
      )}
      {k === '运输' && (
        <>
          <button
            className={tool === '铺设传送带' ? 'on' : ''}
            onClick={() => setTool(tool === '铺设传送带' ? '选择' : '铺设传送带')}
          >
            铺设传送带 · {o.path.length} 点
          </button>
          <PathFields o={o} />
        </>
      )}
      {k === '升级' && (
        <>
          {f('currency', '支付货币', { 金币: '金币', ...res })}
          {f('to', '升级目标', targets)}
          {b.levels.map((l, i) => {
            const g = Fields(l)
            return (
              <Section key={i} title={'等级 ' + (i + 1)} remove={() => edit(() => b.levels.splice(i, 1))}>
                {g('cost', '费用', 0, 1e6, 1)}
                {g('capacity', '增加容量', 0, 1e6, 1)}
                {g('speed', '速度增量', 0)}
                {g('batch', '批量增加', 0, 1e5, 1)}
                <FilePick target={l} field="model" label="升级模型" />
              </Section>
            )
          })}
          <button onClick={() => edit(() => b.levels.push(level()))}>
            <Plus />
            添加等级
          </button>
        </>
      )}
      {k === '上车' && (
        <>
          {b.seats.map((s, i) => (
            <Section key={i} title={'座位 ' + (i + 1)} remove={() => edit(() => b.seats.splice(i, 1))}>
              <XYZ value={s} />
              {Fields(s)('yaw', '朝向')}
              {Fields(s)(
                'npc',
                '初始乘员',
                names(
                  p.objects.filter((a) => a.kind === 'npc'),
                  '空座',
                ),
              )}
            </Section>
          ))}
          <button onClick={() => edit(() => b.seats.push(seat()))}>
            <Plus />
            添加座位
          </button>
        </>
      )}
    </>
  )
}
function Mount({ b, o }: { b: Block; o: Entity }) {
  const { edit, p } = useEditor(),
    m = b.mount,
    f = Fields(m),
    bones = p.assets.find((a) => a.id === o.model)?.bones || []
  return (
    <>
      <div className="row">
        <button onClick={() => edit(() => (m.z = 0.4))}>胸前</button>
        <button onClick={() => edit(() => (m.z = -0.4))}>后背</button>
      </div>
      <XYZ value={m} />
      {f('yaw', '挂点旋转')}
      {f('gap', '堆叠间距', 0.01)}
      {f('bone', '挂点骨骼', { '': '对象原点', ...Object.fromEntries(bones.map((x) => [x, x])) })}
    </>
  )
}
function PathFields({ o }: { o: Entity }) {
  const { edit } = useEditor()
  return (
    <Section title="路径坐标" open={false}>
      {o.path.map((a, i) => (
        <div className="row" key={i}>
          {Fields(a)('x', 'X')}
          {Fields(a)('z', 'Z')}
          <button onClick={() => edit(() => o.path.splice(i, 1))}>
            <Trash2 />
          </button>
        </div>
      ))}
      <button onClick={() => edit(() => (o.path = []))}>清空路径</button>
    </Section>
  )
}

export function RuleFields({ r, owner }: { r: Rule; owner?: Entity }) {
  const { p, o } = useEditor(),
    f = Fields(r),
    target = p.objects.find((q) => q.id === r.target) || owner || o
  const opts = names(p.objects, '触发对象'),
    nodes = (a?: Entity) =>
      Object.fromEntries([['', '全部'], ...(a?.blocks.map((b, i) => [b.id, b.kind + (i + 1)]) || [])])
  const src = owner || p.objects.find((a) => a.id === r.source)
  return (
    <>
      {!owner && f('source', '事件来源', names(p.objects, '全局'))}
      {f('event', '事件触发', triggers)}
      {src && f('block', '关联功能', nodes(src))}
      {r.event === '定时' && f('period', '周期 / 秒', 0.04)}
      {f('test', '条件判断', [
        '总是',
        '已到达',
        '拥有资源',
        '装满',
        '有空座',
        '能接收',
        '余额足够',
        '满级',
        '任务匹配',
      ])}
      {r.test !== '总是' && (
        <>
          {f('resource', '条件资源', names(p.resources))}
          {f('value', '数量', 0)}
        </>
      )}
      {f('target', '目标对象', opts)}
      {f('action', '执行动作', effects)}
      {r.action === '执行功能' && f('link', '功能节点', nodes(target))}
      {r.action === '寻路' && f('link', '目的对象', opts)}
      {(r.action === '切换任务' || r.test === '任务匹配') && f('task', '任务', jobs)}
      {['文字', '弹窗'].includes(r.action) && f('text', '显示文字')}
      {r.action === '动画' && f('clip', '动画片段', p.assets.find((a) => a.id === target.model)?.clips || [])}
      {['图片', '序列帧'].includes(r.action) && (
        <>
          <FilePick target={r} type="image" field="image" label="图片" />
          {f('frames', '横排帧数', 1, 1024, 1)}
        </>
      )}
      {r.action === '粒子' && (
        <>
          {f('count', '粒子数量', 1, 64, 1)}
          {f('range', '扩散范围', 0.01)}
        </>
      )}
      <FilePick target={r} type="audio" field="sound" label="音效" />
      {f('mode', '播放模式', ['单次', '循环', '末帧'])}
      {f('speed', '播放速度', 0.01)}
      {f('delay', '延迟 / 秒', 0)}
      {f('duration', '持续 / 秒', 0.04)}
      {f('size', '表现缩放', 0.01)}
      <XYZ value={r.pos} />
      {Fields(r.pos)('yaw', '表现旋转')}
      {f('note', '备注')}
    </>
  )
}
export function AddBlock() {
  const { p, o, edit } = useEditor()
  return (
    <Select
      value=""
      label="添加功能"
      options={{ '': '＋  添加功能节点', ...Object.fromEntries(actions.map((a) => [a, a])) }}
      onChange={(k) =>
        edit(() => {
          const b = block(k as Block['kind'], p.resources[0]?.id)
          if (k === '兑换') b.resource = p.resources.find((x) => x.role === '货币')?.id || b.resource
          o.blocks.push(b)
        })
      }
    />
  )
}
export function Inspector({
  tab,
  setTab,
  selected,
}: {
  tab: string
  setTab: (s: string) => void
  selected: string[]
}) {
  const { p, o, edit, tool, setTool } = useEditor()
  const f = Fields(o),
    c = o.collision,
    g = Fields(c),
    model = p.assets.find((a) => a.id === o.model)
  const tabs = ['功能', '点位', '碰撞', '事件', '外观', ...(mobile(o) ? ['角色', '行为'] : [])]
  if (!tabs.includes(tab)) tab = '功能'
  return (
    <>
      <div className="objhead">
        <Icon kind={o.kind} />
        <input
          aria-label="对象名称"
          value={o.name}
          onChange={(e) => edit(() => (o.name = e.target.value), 'name')}
        />
        <small>{kinds[o.kind]}</small>
      </div>
      <div className="tabs">
        {tabs.map((t) => (
          <button className={t === tab ? 'active' : ''} key={t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="scroll" key={o.id + tab}>
        {tab === '功能' && (
          <>
            <Section title="变换">
              <XYZ value={o} />
              <XYZ value={o} angles />
              {f('size', '统一缩放', 0.01)}
              {f('group', '所属分组', names(p.groups, '未分组'))}
            </Section>
            {o.blocks.map((b, i) => (
              <Section
                key={b.id}
                title={b.kind + '  ·  ' + String(i + 1).padStart(2, '0')}
                open={i === 0}
                remove={() => edit(() => o.blocks.splice(i, 1))}
              >
                <BlockFields o={o} b={b} />
              </Section>
            ))}
            <div className="pad">
              <AddBlock />
            </div>
          </>
        )}
        {tab === '点位' && (
          <>
            {o.blocks.map((b) => (
              <Section title={b.kind === '携带' ? '资源挂点' : b.kind + '点'} key={b.id}>
                {b.kind === '携带' ? <Mount b={b} o={o} /> : <PointFields b={b} />}
              </Section>
            ))}
            {!o.blocks.length && <p>先在功能页添加需要交互的节点。</p>}
          </>
        )}
        {tab === '碰撞' && (
          <Section title="碰撞体积">
            {g('enabled', '启用碰撞')}
            {g('shape', '碰撞形状', ['盒体', '圆柱体', '胶囊体'])}
            {g('w', '宽度', 0.01)}
            {g('h', '高度', 0.01)}
            {g('d', '深度', 0.01)}
            <small>相对偏移</small>
            <XYZ value={c} />
            {g('yaw', '方向角')}
            {(o.group || selected.length > 1) && (
              <button
                onClick={() =>
                  edit(() => {
                    for (const t of p.objects)
                      if (selected.length > 1 ? selected.includes(t.id) : t.group === o.group)
                        t.collision = { ...c }
                  })
                }
              >
                应用到{selected.length > 1 ? '所选对象' : '当前分组'}
              </button>
            )}
          </Section>
        )}
        {tab === '事件' && (
          <>
            {o.rules.map((r, i) => (
              <Section
                key={r.id}
                title={r.event + ' → ' + r.action}
                remove={() => edit(() => o.rules.splice(i, 1))}
              >
                <RuleFields r={r} owner={o} />
              </Section>
            ))}
            <button className="wide" onClick={() => edit(() => o.rules.push(rule()))}>
              <Plus />
              绑定事件
            </button>
          </>
        )}
        {tab === '外观' && (
          <Section title="模型与显示">
            <FilePick target={o} field="model" extra={o.kind === 'prop' ? decorations : {}} />
            {f('visible', '可见')}
            {f('color', '基础颜色')}
            {f('w', '宽度', 0.01)}
            {f('d', '深度', 0.01)}
            {f('h', '高度', 0.01)}
            {f('face', '前向校正')}
            {f('walk', '可行走表面')}
            <Clip obj={o} />
            {f('note', '对象备注')}
          </Section>
        )}
        {tab === '角色' && (
          <>
            <Section title="角色模型">
              <FilePick target={o} field="model" />
              {f('h', '基础身高', 0.01)}
              {f('size', '基础大小', 0.01)}
              {f('face', '前向校正')}
              {f('speed', '移动速度', 0)}
              <Clip obj={o} />
            </Section>
            <Section title="动作映射">
              {!model?.clips.length ? (
                <small>请导入带动画的 GLB。</small>
              ) : (
                poses.map((pose) =>
                  Fields(o.clips)(pose, pose, {
                    '': '未绑定',
                    ...Object.fromEntries(model.clips.map((c) => [c, c])),
                  }),
                )
              )}
            </Section>
            {o.blocks
              .filter((b) => b.kind === '携带')
              .map((b) => (
                <Section title="携带挂点" key={b.id}>
                  <Mount b={b} o={o} />
                </Section>
              ))}
          </>
        )}
        {tab === '行为' && (
          <Section title="移动与任务">
            {f('speed', '移动速度', 0)}
            {f('job', '行为预设', jobs)}
            {f('auto', '自动寻路')}
            {f('from', '起点 / 载具', names(p.objects))}
            {f('to', '终点 / 跟随', names(p.objects))}
            {f('alternate', '满仓备用', jobs)}
            {f('after', '下车任务', ['继续', ...jobs])}
            <button
              className={tool === '绘制路线' ? 'on' : ''}
              onClick={() => setTool(tool === '绘制路线' ? '选择' : '绘制路线')}
            >
              绘制路线 · {o.path.length} 点
            </button>
            <PathFields o={o} />
          </Section>
        )}
      </div>
    </>
  )
}
export function MapPanel() {
  const { p, edit, tool, setTool, brush: b, refresh } = useEditor(),
    f = Fields(p),
    g = Fields(b, refresh)
  const active = p.layers.find((a) => a.id === b.layer) || p.layers.at(-1),
    index = active ? p.layers.indexOf(active) : -1
  if (active) {
    active.visible ??= true
    active.locked ??= false
    active.fill ??= false
    active.fillOpacity ??= 1
  }
  function add(water: boolean) {
    edit(() => {
      b.layer = id()
      p.layers.push({
        id: b.layer,
        name: water ? '静态水面' : '地面图层',
        water,
        image: '',
        color: water ? '#5ec9da' : '#dec68d',
        opacity: water ? 0.85 : 1,
        tile: 3,
        strokes: [],
      })
    })
    setTool('绘制蒙版')
  }
  const mode = (s: Tool) => (
    <button className={tool === s ? 'on' : ''} onClick={() => setTool(tool === s ? '选择' : s)}>
      {s}
    </button>
  )
  function sort(delta: number) {
    edit(() => {
      const j = clamp(index + delta, 0, p.layers.length - 1)
      p.layers.splice(j, 0, ...p.layers.splice(index, 1))
    })
  }
  return (
    <div className="scroll">
      <Section title="地图设置">
        {f('width', '地图宽度', 4, 512, 1)}
        {f('depth', '地图深度', 4, 512, 1)}
        {f('ground', '地面颜色')}
        {f('bg', '外部背景')}
        {f('money', '初始金币', 0, 1e8, 1)}
      </Section>
      <Section title="地面与静态水面">
        <div className="row">
          <button onClick={() => add(false)}>＋ 地面</button>
          <button onClick={() => add(true)}>＋ 水面</button>
        </div>
        {active && (
          <>
            <Select
              value={active.id}
              options={Object.fromEntries(p.layers.map((l) => [l.id, l.name]))}
              onChange={(id) => {
                b.layer = id
                refresh()
              }}
            />
            {Fields(active)('name', '图层名称')}
            <FilePick type="image" field="image" target={active} label="平铺贴图" />
            {Fields(active)('color', '底色')}
            {Fields(active)('tile', '平铺大小', 0.1)}
            {Fields(active)('opacity', '不透明度', 0, 1, 0.05)}
            {Fields(active)('visible', '显示图层')}
            {Fields(active)('locked', '锁定图层')}
            <div className="row">
              <button onClick={() => sort(1)}>上移</button>
              <button onClick={() => sort(-1)}>下移</button>
              <button onClick={() => edit(() => p.layers.splice(index, 1))}>删除</button>
            </div>
            {g('radius', '笔刷大小', 0.1, 64)}
            {g('feather', '羽化', 0, 1, 0.05)}
            {g('opacity', '绘制强度', 0, 1, 0.05)}
            {Fields(active)('fillOpacity', '填充强度', 0, 1, 0.05)}
            <div className="row">
              {mode('绘制蒙版')}
              {mode('擦除蒙版')}
              <button onClick={() => active && edit(() => (active.fill = !active.fill))}>
                {active?.fill ? '取消填充' : '整层填充'}
              </button>
              <button
                onClick={() =>
                  active &&
                  edit(() => {
                    active.strokes = []
                    active.fill = false
                  })
                }
              >
                清空
              </button>
            </div>
          </>
        )}
      </Section>
      <Section title="模型笔刷">
        {g('kind', '模型类型', {
          prop: '装饰模型',
          maker: '生产设备',
          npc: 'NPC',
          car: '载具',
          shop: '兑换台',
        })}
        {g('model', '笔刷模型', {
          ...fileOptions(p, 'model', '默认模型'),
          ...(b.kind === 'prop' ? decorations : {}),
        })}
        {g('radius', '笔刷半径', 0.1, 20)}
        {g('space', '模型间距', 0.1, 30)}
        {g('randomSize', '随机大小', 0, 1, 0.01)}
        {g('randomYaw', '随机水平旋转', 0, 180, 1)}
        {g('randomPitch', '随机俯仰', 0, 45, 1)}
        {g('randomRoll', '随机侧倾', 0, 45, 1)}
        {g('randomOffset', '随机位置偏移', 0, 2, 0.01)}
        {g('avoidOverlap', '避免模型重叠')}
        {g('autoGround', '自动贴地')}
        {g('group', '笔刷分组', names(p.groups, '自动创建'))}
        <button
          onClick={() =>
            edit(() => {
              b.group = id()
              p.groups.push({ id: b.group, name: '笔刷组 ' + (p.groups.length + 1) })
            })
          }
        >
          新建笔刷组
        </button>
        {mode('模型笔刷')}
      </Section>
    </div>
  )
}
