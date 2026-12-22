import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny'
import { Simulation } from './simulation'
import { cameraAt } from './motion'
import { binary, download } from './io'
import type { Project, Take } from './model'
import type { Stage } from './stage'
export async function movie(
  stage: Stage,
  p: Project,
  t: Take,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  if (!(await canEncodeVideo('avc', { width: 1080, height: 1920, bitrate: 8000000 })))
    throw Error('当前浏览器不支持 H.264 编码，请使用桌面版 Chrome 或 Edge')
  if (!(await canEncodeAudio('aac'))) (await import('@mediabunny/aac-encoder')).registerAacEncoder()
  const surface = document.createElement('canvas'),
    labels = document.createElement('canvas')
  surface.width = labels.width = 1080
  surface.height = labels.height = 1920
  const ctx = surface.getContext('2d')!,
    overlay = labels.getContext('2d')!
  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() })
  const video = new CanvasSource(surface, { codec: 'avc', bitrate: 8000000, keyFrameInterval: 2 }),
    audio = new AudioBufferSource({ codec: 'aac', bitrate: 128000 })
  output.addVideoTrack(video, { frameRate: 30 })
  output.addAudioTrack(audio)
  const engine = stage.engine,
    canvas = engine.getRenderingCanvas()!,
    sim = new Simulation(p)
  const mixer = new OfflineAudioContext(2, t.inputs.length * 1600, 48000),
    sounds = new Map<string, AudioBuffer>()
  const view = { grid: false, points: false, path: false, collision: false, mounts: false, selected: [] }
  try {
    for (const a of p.assets)
      if (a.type === 'audio') sounds.set(a.id, await mixer.decodeAudioData(binary(a.data).buffer))
    await output.start()
    engine.setSize(1080, 1920)
    stage.draw(sim.p, t.cameras[0] || p.cam, view, sim)
    await stage.scene.whenReadyAsync()
    for (const [i, input] of t.inputs.entries()) {
      signal.throwIfAborted()
      sim.step(input)
      const cam = cameraAt(t.cameras, i + 1, p.cam)
      engine.beginFrame()
      stage.draw(sim.p, cam, view, sim)
      engine.endFrame()
      ctx.drawImage(canvas, 0, 0, 1080, 1920)
      stage.overlay(overlay, sim)
      ctx.drawImage(labels, 0, 0)
      for (const e of sim.bursts)
        if (e.frame === sim.frame && sounds.has(e.rule.sound)) {
          const source = mixer.createBufferSource()
          source.buffer = sounds.get(e.rule.sound)!
          source.playbackRate.value = e.rule.speed
          source.loop = e.rule.mode === '循环'
          source.connect(mixer.destination)
          source.start(i / 30)
          source.stop(i / 30 + e.rule.duration)
        }
      await video.add(i / 30, 1 / 30)
      if (i % 4 === 0) {
        progress((i + 1) / t.inputs.length)
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    video.close()
    await audio.add(await mixer.startRendering())
    audio.close()
    signal.throwIfAborted()
    await output.finalize()
    download(t.name + '.mp4', new Blob([output.target.buffer!], { type: 'video/mp4' }))
  } catch (e) {
    if (output.state === 'started') await output.cancel()
    throw e
  } finally {
    engine.resize(true)
  }
}
