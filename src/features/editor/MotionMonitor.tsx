import { useEffect, useState, type ComponentProps } from 'react'
import { Thumbnail } from '@remotion/player'
import { FPS, HEIGHT, WIDTH, type Scene } from '../../project/model'
import { motionAt, poseNames, positions } from '../../project/motion'
import { Otter } from '../../video/Otter'
import { SceneFrame } from '../../video/StudyNote'

export type SceneInfo = Omit<ComponentProps<typeof SceneFrame>, 'scene'>
type Props = {
  scene: Scene
  sceneInfo: SceneInfo
  slot: { start: number; length: number }
  invalid: boolean
  original: boolean
  compare?: () => void
}

// One clock drives both views. Changing speed affects the pose via motionAt,
// just as in the final video, without changing the duration of the action.
export function MotionMonitor({ scene, sceneInfo, slot, invalid, original, compare }: Props) {
  const [fullScene, setFullScene] = useState(false)
  const [playing, setPlaying] = useState(() =>
    typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const length = invalid ? 1 : slot.length
  const [cursor, setCursor] = useState(playing ? 0 : Math.floor(length / 2))
  const local = Math.min(cursor, length - 1)
  useEffect(() => {
    if (!playing || invalid) return
    const start = performance.now()
    let advanced = 0
    let request = requestAnimationFrame(tick)
    function tick(now: number) {
      const elapsed = Math.floor((now - start) * FPS / 1000)
      if (elapsed > advanced) {
        const delta = elapsed - advanced
        advanced = elapsed
        setCursor(frame => (frame + delta) % length)
      }
      request = requestAnimationFrame(tick)
    }
    return () => cancelAnimationFrame(request)
  }, [playing, invalid, length])

  if (invalid) return (
    <section className="motion-monitor monitor-invalid">
      재생 시간과 반복 횟수를 확인하면 미리보기가 다시 시작됩니다.
    </section>
  )
  const frame = slot.start + local
  const clip = motionAt(scene, frame)
  const position = clip.atLine ? `코드 ${scene.highlightLine}번째 줄`
    : positions[clip.position === 'auto' ? 'right' : clip.position]

  return (
    <section className="motion-monitor" aria-label="동작 미리보기">
      <div className="monitor-heading">
        <strong>{original ? '변경 전' : '동작 미리보기'}</strong>
        {compare && <button type="button" aria-pressed={original} onClick={compare}>
          {original ? '편집본 보기' : '변경 전 보기'}
        </button>}
      </div>
      <div className="monitor-modes" role="group" aria-label="미리보기 방식">
        <button type="button" aria-pressed={!fullScene} onClick={() => setFullScene(false)}>캐릭터 확대</button>
        <button type="button" aria-pressed={fullScene} onClick={() => setFullScene(true)}>실제 장면</button>
      </div>
      <div className="monitor-stage">
        {fullScene ? (
          <div className="monitor-film">
            <Thumbnail component={SceneFrame} inputProps={{ scene, ...sceneInfo }}
              durationInFrames={scene.durationInFrames} frameToDisplay={frame}
              compositionWidth={WIDTH} compositionHeight={HEIGHT} fps={FPS}
              style={{ width: '100%' }} />
          </div>
        ) : (
          <div className={`monitor-closeup align-${clip.position}`}>
            {clip.speech && <p title={clip.speech}>{clip.speech}</p>}
            <div className="monitor-actor" style={{ width: `calc(var(--actor-size) * ${clip.size / 100})` }}>
              <Otter {...clip} />
            </div>
          </div>
        )}
      </div>
      <div className="monitor-caption">
        <strong>{poseNames[clip.pose]}</strong>
        <span>{position} · {clip.speed}배 · {clip.size}%</span>
      </div>
      <div className="monitor-playback">
        <button type="button" onClick={() => setPlaying(value => !value)}
          aria-label={playing ? '미리보기 일시 정지' : '미리보기 재생'}>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d={playing ? 'M3 2h4v12H3zM9 2h4v12H9z' : 'M4 2l10 6-10 6z'} />
          </svg>
        </button>
        <input type="range" min={0} max={length - 1} value={local} aria-label="동작 미리보기 재생 위치"
          aria-valuetext={`${(local / FPS).toFixed(2)}초`}
          onChange={e => { setPlaying(false); setCursor(e.currentTarget.valueAsNumber) }} />
        <span>{(local / FPS).toFixed(1)} / {(length / FPS).toFixed(1)}초</span>
      </div>
    </section>
  )
}
