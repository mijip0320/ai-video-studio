import { AbsoluteFill, Easing, Series, interpolate, useCurrentFrame } from 'remotion'
import type { Scene } from '../project/model'
import { CodeNote } from './CodeNote'
import { motionAt, motionsOf, timeline } from '../project/motion'
import { NoteTransition } from './NoteTransition'
import { Otter } from './Otter'
import './video.css'

const twoDigits = (n: number) => String(n).padStart(2, '0')
const kicker = { code: 'CODE NOTE', steps: 'RECAP', notice: 'REACT NOTE' }
const progressAt = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, end], [0, 1], {
    easing: Easing.inOut(Easing.sin),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

function heading(scene: Scene) {
  return (
    <>
      <div className="film-kicker">{kicker[scene.layout]}</div>
      <h2>{scene.title}</h2>
      {scene.layout !== 'steps' && <p className="film-body">{scene.body}</p>}
    </>
  )
}

function detail(scene: Scene, frame: number) {
  if (scene.layout === 'code') return <CodeNote scene={scene} frame={frame} />
  if (scene.layout === 'notice') {
    return (
      <div className="chat-card">
        <div className="chat-top"><span>●</span> B방 채팅</div>
        <div className="chat-notice" style={{ opacity: progressAt(frame, 8, 16) }}>
          <b>A</b>
          <div><strong>A방</strong><small>새 메시지가 도착했어요.</small></div>
        </div>
      </div>
    )
  }
  return (
    <ol className="film-steps">
      {scene.body.split('\n').filter(Boolean).map((step, i) => {
        const start = Math.min(i * 8, scene.durationInFrames - 10)
        return (
          <li key={i} style={{ opacity: progressAt(frame, start, start + 8) }}>
            <b>{twoDigits(i + 1)}</b>{step}
          </li>
        )
      })}
    </ol>
  )
}

function character(scene: Scene, frame: number) {
  if (!scene.character.visible) return null
  const motion = motionAt(scene, frame)
  const { atLine, position, speech, size } = motion
  if (atLine && !speech) return null
  const opacity = Math.min(1, frame / Math.min(10, motion.durationInFrames))
  return (
    <div className={`film-character position-${position}`}>
      {speech && <div className="speech" style={{ opacity }}>{speech}</div>}
      {!atLine && <div className="otter-slot" style={{ width: 250 * size / 100 }}><Otter {...motion} /></div>}
    </div>
  )
}

export function SceneFrame({ scene, previous, index, count }: {
  scene: Scene
  previous?: Scene
  index: number
  count: number
}) {
  const frame = useCurrentFrame()
  // Keep the first action visible even in a one-second scene with four motions.
  const firstLength = scene.character.visible
    ? timeline(scene.durationInFrames, motionsOf(scene.character))[0].length : scene.durationInFrames
  const duration = Math.min(22, Math.floor(scene.durationInFrames * 0.4), Math.floor(firstLength / 2))
  const before = frame < duration ? previous : undefined
  const oldFrame = before ? before.durationInFrames - 1 + frame : 0
  const phase = (start: number, end: number) =>
    before ? progressAt(frame, start * duration, end * duration) : 1
  const detailProgress = phase(0.12, 1)
  const sameHeading = before?.layout === scene.layout && before.title === scene.title &&
    (scene.layout === 'steps' || before.body === scene.body)
  const sameDetail = previous?.layout === scene.layout &&
    (scene.layout === 'notice' || (scene.layout === 'steps' && previous.body === scene.body))

  return (
    <AbsoluteFill className="film" lang="ko">
      <div className="film-head">
        <span>개발 노트</span>
        <span>{twoDigits(index + 1)} / {twoDigits(count)}</span>
      </div>
      <div className="film-content">
        <NoteTransition
          progress={sameHeading ? 1 : phase(0, 0.68)}
          before={before && heading(before)}
          after={heading(scene)}
        />
        {before?.layout === 'code' && scene.layout === 'code' ? (
          <CodeNote scene={scene} previous={before} frame={frame} progress={detailProgress} />
        ) : (
          <NoteTransition
            progress={sameDetail ? 1 : detailProgress}
            before={before && detail(before, oldFrame)}
            after={detail(scene, sameDetail ? scene.durationInFrames - 1 : frame)}
          />
        )}
      </div>
      <NoteTransition
        progress={phase(0.20, 0.95)}
        before={before && character(before, oldFrame)}
        after={character(scene, frame)}
      />
      <div className="film-footer">
        <span>AI Video Studio</span>
        <div>
          {Array.from({ length: count }, (_, i) => (
            <i key={i} className={i === index ? 'on' : ''} />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  )
}

export function StudyNote({ scenes }: { scenes: Scene[] }) {
  return (
    <Series>
      {scenes.map((scene, index) => (
        <Series.Sequence key={scene.id} durationInFrames={scene.durationInFrames}>
          <SceneFrame scene={scene} previous={scenes[index - 1]} index={index} count={scenes.length} />
        </Series.Sequence>
      ))}
    </Series>
  )
}
