import { useState, useRef } from 'react'
import { Network, GitBranch, Plus, LocateFixed, Bot } from 'lucide-react'
import {
  Fields,
  useEditor,
  BlockFields,
  RuleFields,
  PointFields,
  AddBlock,
  Section,
  Select,
  names,
} from './panels'
import { rule, type Entity, type Rule, type Block } from './model'
export function Graph({ select, locate }: { select: (id: string) => void; locate: () => void }) {
  const { p, o, edit } = useEditor(),
    [global, toggle] = useState(true),
    [key, focus] = useState(''),
    [zoom, scale] = useState(1)
  type Node = {
    id: string
    owner?: Entity
    title: string
    summary: string
    b?: Block
    r?: Rule
    to: string[]
    group: string
  }
  const nodes: Node[] = [],
    links = [...p.objects.filter((a) => global || a === o)]
  for (const a of links) {
    if (!a.blocks.length && !a.rules.length && !a.from && !a.to && a !== o) continue
    nodes.push({
      id: a.id,
      owner: a,
      title: a.name,
      summary: a.job + ' · ' + a.blocks.length + ' 个功能',
      group: '',
      to: [a.to, ...a.blocks.map((b) => b.id), ...a.rules.map((r) => r.id)],
    })
    for (const b of a.blocks)
      nodes.push({
        id: b.id,
        b,
        owner: a,
        title: b.kind + ' · ' + a.name,
        summary:
          b.point.trigger + '  /  ' + (p.resources.find((x) => x.id === b.resource)?.name || '全部资源'),
        group: b.group,
        to: [b.to, b.rewardTo],
      })
  }
  function addRule(r: Rule, owner?: Entity) {
    nodes.push({
      id: r.id,
      r,
      owner,
      title: r.event + ' → ' + r.action,
      summary: r.test + ' · ' + (owner?.name || '全局'),
      group: r.group,
      to: [r.target, r.link],
    })
  }
  for (const a of links) for (const r of a.rules) addRule(r, a)
  if (global) for (const r of p.rules) addRule(r)
  for (const n of nodes) {
    const from = n.b?.from || n.r?.source || (!n.b && !n.r ? n.owner?.from : '')
    if (from) nodes.find((x) => x.id === from)?.to.push(n.id)
  }
  const selected = nodes.find((n) => n.id === key) || nodes.find((n) => n.id === o.id) || nodes[0]
  const field = selected?.b || selected?.r,
    folder = p.folders.find((f) => f.name === field?.group)
  const autoLayout = new Map<string, { x: number; y: number }>()
  let row = 0
  for (const a of links) {
    const group = nodes.filter((n) => n.owner === a)
    if (!group.length) continue
    const blocks = group.filter((n) => n.b),
      rules = group.filter((n) => n.r)
    autoLayout.set(a.id, { x: 32, y: row + 46 })
    for (const [i, n] of blocks.entries()) autoLayout.set(n.id, { x: 290, y: row + 46 + i * 112 })
    for (const [i, n] of rules.entries()) autoLayout.set(n.id, { x: 550, y: row + 46 + i * 112 })
    row += Math.max(1, blocks.length, rules.length) * 112 + 18
  }
  for (const n of nodes.filter((n) => !n.owner)) {
    autoLayout.set(n.id, { x: 550, y: row + 46 })
    row += 112
  }
  const pos = (n: Node) => p.graph[n.id] || autoLayout.get(n.id)!
  const drag = useRef<{ x: number; y: number; ids: { n: Node; x: number; y: number }[] } | null>(null)
  const visible = nodes.filter((n) => !p.folders.find((f) => f.name === n.group)?.closed)
  const palette = (n: Node) =>
    n.r ? '#bb99ff' : !n.b ? '#61b7ff' : ['运输', '上车', '下车'].includes(n.b.kind) ? '#fab065' : '#51d8bc'
  function add() {
    const r = rule()
    edit(() => {
      ;(global ? p.rules : o.rules).push(r)
    })
    focus(r.id)
  }
  return (
    <>
      <aside className="left">
        <h3>
          <Network />
          蓝图范围
        </h3>
        <div className="pad row">
          <button className={global ? 'on' : ''} onClick={() => toggle(true)}>
            全局蓝图
          </button>
          <button className={!global ? 'on' : ''} onClick={() => toggle(false)}>
            对象蓝图
          </button>
        </div>
        <div className="pad">
          <Select
            value={o.id}
            options={names(p.objects)}
            onChange={(s) => {
              if (s) {
                select(s)
                focus(s)
              }
            }}
          />
          <AddBlock />
          <button onClick={add}>
            <Plus />
            添加{global ? '全局' : '对象'}事件
          </button>
        </div>
        <div className="scroll">
          <Section title="节点分组">
            {p.folders.map((f, i) => (
              <div key={i}>
                <button onClick={() => edit(() => (f.closed = !f.closed))}>
                  {f.closed ? '▸' : '▾'} {f.name}
                </button>
                {Fields(f)('note', '备注')}
              </div>
            ))}
            <button
              onClick={() => {
                const name = prompt('分组名称')
                if (name && !p.folders.some((f) => f.name === name))
                  edit(() => p.folders.push({ name, note: '', closed: false }))
              }}
            >
              ＋ 新建分组
            </button>
          </Section>
          <Section title="画布备注">{Fields(p)('notes', '备注')}</Section>
          <button disabled title="预留结构，未接入模型服务">
            <Bot />
            AI 蓝图 · 未连接
          </button>
        </div>
      </aside>
      <main className="graph">
        <div className="graphbar">
          <GitBranch />
          {global ? '全局蓝图' : o.name}
          <span className="end" />
          <button onClick={() => scale(Math.max(0.35, zoom - 0.1))}>−</button>
          {Math.round(zoom * 100)}%<button onClick={() => scale(Math.min(2, zoom + 0.1))}>＋</button>
        </div>
        <div className="graphview">
          <div
            style={{
              position: 'relative',
              width: Math.max(950, ...visible.map((n) => pos(n).x + 300)),
              height: Math.max(800, ...visible.map((n) => pos(n).y + 200)),
              transform: 'scale(' + zoom + ')',
              transformOrigin: '0 0',
            }}
          >
            <svg width="100%" height="100%" style={{ position: 'absolute' }}>
              {visible.flatMap((n) =>
                n.to.map((t, i) => {
                  const dest = visible.find((x) => x.id === t)
                  if (!dest) return null
                  const a = pos(n),
                    b = pos(dest),
                    x = a.x + 184,
                    y = a.y + 40,
                    v = b.y + 40
                  const route =
                    b.x >= x
                      ? 'M' +
                        x +
                        ' ' +
                        y +
                        ' C' +
                        (x + 55) +
                        ' ' +
                        y +
                        ',' +
                        (b.x - 55) +
                        ' ' +
                        v +
                        ',' +
                        b.x +
                        ' ' +
                        v
                      : 'M' + x + ' ' + y + ' h20 V' + (y + 55) + ' H' + (b.x - 18) + ' V' + v + ' H' + b.x
                  return (
                    <path
                      key={n.id + i}
                      fill="none"
                      stroke={palette(n)}
                      strokeWidth={2}
                      opacity=".75"
                      d={route}
                    />
                  )
                }),
              )}
            </svg>
            {visible.map((n) => (
              <div
                className={'node ' + (selected === n ? 'selected' : '')}
                key={n.id}
                style={{ left: pos(n).x, top: pos(n).y, borderTopColor: palette(n) }}
                onPointerDown={(e) => {
                  focus(n.id)
                  if (n.owner) select(n.owner.id)
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current = {
                    x: e.clientX,
                    y: e.clientY,
                    ids: nodes
                      .filter((a) => a === n || (a.group && a.group === n.group && !e.altKey))
                      .map((a) => ({ n: a, ...pos(a) })),
                  }
                }}
                onPointerMove={(e) => {
                  const d = drag.current
                  if (!d || !e.buttons) return
                  edit(() => {
                    for (const q of d.ids)
                      p.graph[q.n.id] = {
                        x: Math.max(0, q.x + (e.clientX - d.x) / zoom),
                        y: Math.max(0, q.y + (e.clientY - d.y) / zoom),
                      }
                  }, 'graph')
                }}
                onPointerUp={() => (drag.current = null)}
                onDoubleClick={() => {
                  if (n.owner) locate()
                }}
              >
                <b>{n.title}</b>
                <span>{n.summary}</span>
                <small>{n.group || n.b?.note || n.r?.note || n.owner?.note || ' '}</small>
              </div>
            ))}
          </div>
        </div>
      </main>
      <aside className="right">
        <h3>
          节点属性
          <button className="end" title="定位场景对象" onClick={locate}>
            <LocateFixed />
          </button>
        </h3>
        <div className="scroll">
          {selected && (
            <Section title={selected.title}>
              {selected.b ? (
                <BlockFields b={selected.b} o={selected.owner!} />
              ) : selected.r ? (
                <RuleFields r={selected.r} owner={selected.owner} />
              ) : (
                <>
                  {Fields(o)('name', '对象名称')}
                  {Fields(o)('note', '对象备注')}
                  <AddBlock />
                </>
              )}
            </Section>
          )}
          {selected?.b && (
            <Section title="交互点位" open={false}>
              <PointFields b={selected.b} />
            </Section>
          )}
          {field && (
            <Section title="分组与备注">
              {Fields(field)('group', '分组', {
                '': '无',
                ...Object.fromEntries(p.folders.map((f) => [f.name, f.name])),
              })}
              {Fields(field)('note', '节点备注')}
              {folder && Fields(folder)('note', '分组备注')}
              <button
                onClick={() =>
                  edit(() => {
                    const list = selected.b ? selected.owner!.blocks : selected.owner?.rules || p.rules
                    list.splice(
                      list.findIndex((n) => n.id === field.id),
                      1,
                    )
                  })
                }
              >
                移除节点
              </button>
            </Section>
          )}
        </div>
      </aside>
    </>
  )
}
