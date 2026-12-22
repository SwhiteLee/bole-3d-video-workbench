import { useState, useRef, useEffect, type PointerEvent } from 'react'
import {
  Circle,
  Play,
  Pause,
  Square,
  Clapperboard,
  Download,
  ChevronLeft,
  Plus,
  Camera,
  Trash2,
  Rewind,
} from 'lucide-react'
import { openStage, type Stage } from './stage'
import { useEditor, NumberBox, Select } from './panels'
import { type Take, type Input, type Project, type CameraData, id, rad, clamp, round } from './model'
import { replay, Simulation, bag } from './simulation'
import { cameraAt } from './motion'
import { movie } from './movie'
export function useCanvas(p: Project, draw: (stage: Stage, dt: number) => void, notify: (m: string) => void) {
  const canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<Stage | null>(null),
    callback = useRef(draw),
    [backend, setBackend] = useState('')
  const [compat, fallback] = useState(false)
  callback.current = draw
  const assets = p.assets.map((a) => a.id).join('|')
  useEffect(() => {
    let closed = false,
      observer: ResizeObserver,
      clock = performance.now()
    const el = canvas.current!
    const recover = () => {
      if (!closed && !compat) {
        notify('图形设备不可用，正在切换 WebGL2')
        fallback(true)
      }
    }
    openStage(el, compat)
      .then(async (s) => {
        if (closed) {
          s.dispose()
          return
        }
        stage.current = s
        s.error = notify
        setBackend(s.engine.isWebGPU ? 'WebGPU' : 'WebGL2')
        if (s.engine.isWebGPU) s.engine.onContextLostObservable.addOnce(recover)
        observer = new ResizeObserver(() => {
          if (el.clientWidth && el.clientHeight) s.engine.resize()
        })
        observer.observe(el)
        await s.preload(p.assets)
        if (closed) return
        s.engine.runRenderLoop(() => {
          const now = performance.now(),
            dt = Math.min(0.2, (now - clock) / 1000)
          clock = now
          try {
            callback.current(s, dt)
          } catch (err) {
            s.engine.stopRenderLoop()
            if (s.engine.isWebGPU) recover()
            else notify(String(err))
            console.error(err)
          }
        })
      })
      .catch((e) => {
        if (!compat) recover()
        else notify('渲染器初始化失败 ' + String(e))
        console.error(e)
      })
    return () => {
      closed = true
      observer?.disconnect()
      stage.current?.dispose()
      stage.current = null
    }
  }, [compat])
  useEffect(() => {
    stage.current?.preload(p.assets)
  }, [assets])
  return { canvas, stage, backend, compat }
}
const none = { grid: false, points: false, selected: [], collision: false, mounts: false, path: false }
const empty = (): Input => ({ x: 0, z: 0, keys: [] })
export function Player({ close, notify }: { close: () => void; notify: (m: string) => void }) {
  const { p, edit } = useEditor()
  const [mode, setMode] = useState<'live' | 'record' | 'pause' | 'play'>('live')
  const [take, setTake] = useState<Take | undefined>(p.takes.at(-1)),
    [progress, setProgress] = useState<number | null>(null)
  const [frame, setFrame] = useState(0),
    [message, msg] = useState(''),
    [cam, camSet] = useState<CameraData>({ ...p.cam, follow: true, zoom: 13 }),
    [span, spanSet] = useState(1)
  const pressed = useRef(new Set<string>()),
    taps = useRef(new Set<string>()),
    stick = useRef({ x: 0, z: 0 }),
    overlay = useRef<HTMLCanvasElement>(null),
    interval = useRef(0),
    abort = useRef<AbortController | null>(null),
    rec = useRef<Take | null>(null),
    live = useRef<Simulation | null>(null),
    until = useRef(0)
  if (!live.current) live.current = new Simulation(p)
  const sim = live.current
  const disabled = progress !== null
  const { canvas, stage, backend, compat } = useCanvas(
    p,
    (stage, dt) => {
      if (abort.current) return
      const s = live.current!
      interval.current += dt
      let lens = cam
      if (mode !== 'pause')
        while (interval.current >= 1 / 30) {
          interval.current -= 1 / 30
          if (mode === 'play' && take) {
            if (s.frame >= take.inputs.length) {
              setMode('pause')
              break
            }
            s.step(take.inputs[s.frame])
            lens = cameraAt(take.cameras, s.frame, p.cam)
            camSet(lens)
          } else {
            const down = (k: string) => +pressed.current.has(k)
            let x = down('D') + down('ARROWRIGHT') - down('A') - down('ARROWLEFT') + stick.current.x
            let z = down('W') + down('ARROWUP') - down('S') - down('ARROWDOWN') + stick.current.z
            const a = cam.yaw * rad,
              d = Math.max(1, Math.hypot(x, z))
            const input = {
              x: round((x * Math.cos(a) - z * Math.sin(a)) / d),
              z: round((x * Math.sin(a) + z * Math.cos(a)) / d),
              keys: Array.from(new Set([...pressed.current, ...taps.current])),
            }
            taps.current.clear()
            s.step(input)
            if (rec.current) {
              rec.current.inputs.push(input)
              rec.current.events.push(...s.events.filter((e) => e.event !== '定时'))
            }
          }
          if (s.failure || s.events.length) {
            msg(
              s.failure ||
                s.events
                  .filter((e) => e.event !== '定时')
                  .map((e) => s.obj(e.owner)?.name + ' ' + e.event)
                  .slice(-2)
                  .join(' · '),
            )
            until.current = s.frame + 54
          }
          if (until.current < s.frame) msg('')
          for (const e of s.bursts)
            if (e.frame === s.frame && e.rule.sound) {
              const src = stage.media.get(e.rule.sound)
              if (src) {
                const audio = new Audio(src)
                audio.playbackRate = clamp(e.rule.speed, 0.25, 4)
                audio.loop = e.rule.mode === '循环'
                audio.play().catch(() => {})
                setTimeout(() => audio.pause(), e.rule.duration * 1000)
              }
            }
          setFrame(s.frame)
        }
      else interval.current = 0
      stage.draw(s.p, lens, none, s)
      const el = overlay.current!
      if (el.width !== canvas.current!.width || el.height !== canvas.current!.height) {
        el.width = canvas.current!.width
        el.height = canvas.current!.height
      }
      stage.overlay(el.getContext('2d')!, s)
    },
    notify,
  )
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat
      )
        return
      const k = e.key.toUpperCase()
      if (k.startsWith('ARROW') || k === ' ') e.preventDefault()
      pressed.current.add(k)
      taps.current.add(k)
    }
    const up = (e: KeyboardEvent) => pressed.current.delete(e.key.toUpperCase())
    const reset = () => {
      pressed.current.clear()
      taps.current.clear()
      stick.current = { x: 0, z: 0 }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', reset)
    }
  }, [])
  function seek(t: Take, n: number, playing = false) {
    live.current = replay(p, t.inputs, n).sim
    setTake(t)
    setFrame(n)
    camSet(cameraAt(t.cameras, n, p.cam))
    setMode(playing ? 'play' : 'pause')
    msg('')
  }
  function record() {
    live.current = new Simulation(p)
    setFrame(0)
    msg('')
    rec.current = {
      id: id(),
      name: '录制 ' + (p.takes.length + 1),
      inputs: [],
      events: [],
      cameras: [{ ...cam, frame: 0 }],
    }
    setMode('record')
  }
  function stop() {
    const t = rec.current
    rec.current = null
    if (t && t.inputs.length) {
      edit(() => p.takes.push(t))
      seek(t, 0)
    } else setMode('live')
  }
  function patch(data: Partial<Input>, count = span, insert = false) {
    if (!take) return
    const at = Math.max(0, frame - 1)
    edit(() => {
      if (insert) {
        const amount = count - 1
        take.inputs.splice(at, 1, ...Array.from({ length: count }, () => ({ ...take.inputs[at] })))
        for (const c of take.cameras) if (c.frame > at) c.frame += amount
      } else
        for (let i = at; i < Math.min(take.inputs.length, at + count); i++)
          Object.assign(take.inputs[i], data)
      take.events = replay(p, take.inputs).events
    }, 'input')
    seek(take, frame || 1)
  }
  function keyFrame(remove = false) {
    const t = rec.current || take
    if (!t) return
    const apply = () => {
      t.cameras = t.cameras.filter((k) => k.frame !== frame)
      if (!remove) t.cameras.push({ ...cam, frame })
      t.cameras.sort((a, b) => a.frame - b.frame)
    }
    if (rec.current) apply()
    else edit(apply)
  }
  async function exportTake() {
    if (!stage.current || !take) return
    setMode('pause')
    setProgress(0)
    abort.current = new AbortController()
    try {
      await movie(stage.current, p, take, abort.current.signal, setProgress)
      notify('MP4 已导出')
    } catch (e) {
      if (!abort.current.signal.aborted) {
        notify(String(e))
        console.error(e)
      }
    } finally {
      abort.current = null
      setProgress(null)
    }
  }
  function joystick(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const rect = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - rect.left - rect.width / 2,
      z = rect.top + rect.height / 2 - e.clientY,
      l = Math.max(32, Math.hypot(x, z))
    stick.current = { x: x / l, z: z / l }
  }
  const playing = mode === 'play',
    recording = mode === 'record',
    liveMode = mode === 'live',
    t = rec.current || take,
    total = t?.inputs.length || 0,
    input = t?.inputs[Math.max(0, frame - 1)] || empty()
  const setLens = (next: Partial<CameraData>) => camSet({ ...cam, ...next })
  return (
    <div className="player">
      <header>
        <button
          onClick={() => {
            if (recording) stop()
            close()
          }}
          disabled={disabled}
        >
          <ChevronLeft />
          返回场景
        </button>
        <b>试玩与录制</b>
        <span>{p.name}</span>
        <span className="end" />
        <small>{backend} · 30 fps</small>
        {!recording ? (
          <button className="record" onClick={record} disabled={disabled}>
            <Circle fill="currentColor" />
            开始录制
          </button>
        ) : (
          <button className="record" onClick={stop}>
            <Square />
            停止录制
          </button>
        )}
        <button className="primary" disabled={!take || disabled || recording} onClick={exportTake}>
          <Download />
          导出 MP4
        </button>
      </header>
      <div className="playgrid">
        <aside className="left">
          <h3>
            <Clapperboard />
            录制列表 · {p.takes.length}
          </h3>
          <div className="pad">
            <button
              className={liveMode ? 'on' : ''}
              disabled={recording || disabled}
              onClick={() => {
                live.current = new Simulation(p)
                setMode('live')
                setFrame(0)
              }}
            >
              自由试玩
            </button>
            {p.takes.map((a) => (
              <button
                disabled={recording || disabled}
                className={take === a && !liveMode ? 'on' : ''}
                key={a.id}
                onClick={() => seek(a, 0)}
              >
                {a.name} <small>{(a.inputs.length / 30).toFixed(2)} s</small>
              </button>
            ))}
          </div>
          <SectionInfo />
          <div className="pad">
            <b>金币　{sim.p.money}</b>
            {p.resources.map((r) => (
              <span key={r.id}>
                {r.name}　{sim.amount(bag(sim.hero), r.id)}
              </span>
            ))}
            <small>{message}</small>
          </div>
        </aside>
        <main className="theatre">
          <div className="portrait">
            <canvas key={String(compat)} ref={canvas} />
            <canvas className="overlay" ref={overlay} />
            {sim.hint && <span className="hint">{sim.hint}</span>}
            {(liveMode || recording) && (
              <div
                className="stick"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  joystick(e)
                }}
                onPointerMove={joystick}
                onLostPointerCapture={() => (stick.current = { x: 0, z: 0 })}
              >
                <i
                  style={{
                    transform: 'translate(' + stick.current.x * 30 + 'px,' + -stick.current.z * 30 + 'px)',
                  }}
                />
              </div>
            )}
          </div>
          {disabled && (
            <div className="export">
              <b>正在导出　{Math.round(progress! * 100)}%</b>
              <progress value={progress!} />
              <button onClick={() => abort.current?.abort()}>取消导出</button>
            </div>
          )}
        </main>
        <aside className="right scroll">
          <h3>
            <Camera />
            镜头设置
          </h3>
          <div className="pad">
            {(['yaw', 'tilt', 'zoom', 'y', 'x', 'z'] as const).map((k, i) => (
              <label className="field" key={k}>
                {['水平角', '俯仰角', '取景范围', '取景高度', '中心 X', '中心 Z'][i]}
                <NumberBox
                  value={cam[k]}
                  min={k === 'tilt' ? 5 : k === 'zoom' ? 2 : -500}
                  max={k === 'tilt' ? 89 : 720}
                  onChange={(v) => setLens({ [k]: v })}
                />
              </label>
            ))}
            <label className="field">
              跟随主角
              <input
                type="checkbox"
                checked={cam.follow}
                onChange={(e) => setLens({ follow: e.target.checked })}
              />
            </label>
            {!liveMode && (
              <div className="row">
                <button onClick={() => keyFrame()}>
                  <Plus />
                  镜头关键帧
                </button>
                <button title="删除当前关键帧" onClick={() => keyFrame(true)}>
                  <Trash2 />
                </button>
              </div>
            )}
          </div>
          {take && mode === 'pause' && (
            <div className="pad">
              <b>走位与事件 · 第 {frame || 1} 帧</b>
              <label className="field">
                录制名称
                <input value={take.name} onChange={(e) => edit(() => (take.name = e.target.value), 'take')} />
              </label>
              <label className="field">
                持续帧数
                <NumberBox value={span} min={1} max={1800} step={1} onChange={spanSet} />
              </label>
              <button onClick={() => patch({}, span, true)}>延长当前帧到此时长</button>
              <label className="field">
                方向 X<NumberBox value={input.x} min={-1} max={1} onChange={(x) => patch({ x })} />
              </label>
              <label className="field">
                方向 Z<NumberBox value={input.z} min={-1} max={1} onChange={(z) => patch({ z })} />
              </label>
              <label className="field">
                交互按键
                <input
                  value={input.keys.join(' ')}
                  onChange={(e) => patch({ keys: e.target.value.toUpperCase().split(' ').filter(Boolean) })}
                />
              </label>
              <label className="field">
                功能事件
                <Select
                  options={Object.fromEntries([
                    ['', '无'],
                    ...p.objects.flatMap((o) => o.blocks.map((b) => [b.id, o.name + ' · ' + b.kind])),
                  ])}
                  value={input.events?.[0] || ''}
                  onChange={(v) => patch({ events: v ? [v] : [] }, 1)}
                />
              </label>
            </div>
          )}
        </aside>
      </div>
      <footer className="timeline">
        <div className="row">
          <button disabled={!t || recording || disabled} onClick={() => t && seek(t, 0)}>
            <Rewind />
          </button>
          <button
            title={playing ? '暂停' : '回放'}
            disabled={!t || recording || disabled}
            onClick={() =>
              playing ? setMode('pause') : t && seek(t, liveMode || frame >= total ? 0 : frame, true)
            }
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <b>
            {recording ? '● 录制中' : liveMode ? '自由试玩' : '回放'}　{(frame / 30).toFixed(2)} s
          </b>
          <span className="end" />
          1080 × 1920　 H.264 + AAC
        </div>
        <div className="track">
          {t && !liveMode && (
            <>
              {t.cameras.map((c) => (
                <i key={c.frame} style={{ left: (c.frame / total) * 100 + '%' }} />
              ))}
              {t.events.slice(-600).map((e, i) => (
                <i
                  className="event"
                  key={i}
                  title={e.event}
                  style={{ left: (e.frame / total) * 100 + '%' }}
                />
              ))}
            </>
          )}
          <input
            aria-label="播放位置"
            type="range"
            min="0"
            max={total || 1}
            value={liveMode ? 0 : frame}
            disabled={!t || recording || disabled}
            onChange={(e) => t && seek(t, +e.target.value)}
          />
        </div>
      </footer>
    </div>
  )
}
function SectionInfo() {
  return (
    <p>
      WASD 或方向键移动，也可拖动手柄。
      <br />
      走近交互点后按提示操作。
      <br />
      黄色标记表示镜头，青色表示事件。
    </p>
  )
}
