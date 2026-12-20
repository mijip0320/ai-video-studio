import { MotionMonitor, type SceneInfo } from './MotionMonitor'
import { useEffect, useRef, useState } from 'react'
import { FPS, type Scene } from '../../project/model'
import {
  accessories, clipAt, effectNames, faceNames, groups, minimumDuration,
  motionsOf, motionSchema, poseNames, positions, resolveMotion, timeline, withMotions, type Motion,
} from '../../project/motion'
import { Otter } from '../../video/Otter'
import './motion-dialog.css'

type FieldsProps = { motion: Motion; edit: (patch: Partial<Motion>) => void }

export function ExpressionFields({ motion, edit }: FieldsProps) {
  return (
    <div className="motion-fields">
      <label>표정
        <select aria-label="표정" value={motion.face ?? 'auto'} onChange={e => edit({ face: e.target.value as Motion['face'] })}>
          {Object.entries(faceNames).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>효과
        <select aria-label="효과" value={motion.effect ?? 'auto'} onChange={e => edit({ effect: e.target.value as Motion['effect'] })}>
          {Object.entries(effectNames).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
    </div>
  )
}

type PreviewProps = { scene: Scene; motion: Motion; length: number; first: boolean }

export function MotionPreview({ scene, motion, length, first }: PreviewProps) {
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [frame, setFrame] = useState(playing ? 0 : Math.floor(length / 2))
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setFrame(f => (f + 1) % length), 1000 / FPS)
    return () => window.clearInterval(timer)
  }, [playing, length])
  const clip = clipAt(scene, motion, frame, length, first)
  return (
    <div className="motion-preview">
      <div className="preview-otter">
        <div style={{ width: clip.size * .76 + '%' }}><Otter {...clip} /></div>
      </div>
      <div className="motion-summary">
        <strong>{poseNames[clip.pose]}</strong>
        <span>{faceNames[clip.face]} · {effectNames[clip.effect]}</span>
        <button type="button" onClick={() => setPlaying(!playing)}>
          {playing ? '동작 멈춤' : '동작 재생'}
        </button>
      </div>
    </div>
  )
}

function LibraryCard({ scene, motion, selected, choose }: {
  scene: Scene; motion: Motion; selected: boolean; choose: () => void
}) {
  const [hover, setHover] = useState(false)
  const [frame, setFrame] = useState(18)
  useEffect(() => {
    if (!hover || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setFrame(0)
    const timer = window.setInterval(() => setFrame(f => (f + 2) % 60), 2000 / FPS)
    return () => window.clearInterval(timer)
  }, [hover])
  return (
    <button type="button" aria-pressed={selected} onClick={choose}
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}
      onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
      <Otter {...clipAt(scene, motion, hover ? frame : 18, 60, false)} />
      {poseNames[motion.pose]}
    </button>
  )
}

const library = { '전체': Object.values(groups).flat(), ...groups }
type Category = keyof typeof library
type DialogProps = {
  scene: Scene
  sceneInfo: SceneInfo
  index: number
  close: () => void
  apply: (motions: Motion[]) => void
}

export function MotionDialog({ sceneInfo, scene, index, close, apply }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const motions = motionsOf(scene.character)
  const adding = index === motions.length
  const [pane, setPane] = useState<'library' | 'settings'>(adding ? 'library' : 'settings')
  const [original, setOriginal] = useState(false)
  const [category, setCategory] = useState<Category>('전체')
  const [draft, setDraft] = useState<Motion>(() => {
    if (!adding) return motions[index]
    const used = motions.map(m => resolveMotion(scene, m).pose)
    const candidates = scene.layout === 'code' ? groups['개발 · 설명'] : groups['기본 동작']
    return { pose: candidates.find(pose => !used.includes(pose)) ?? 'auto' }
  })
  const [seconds, setSeconds] = useState(draft.frames ? String(draft.frames / FPS) : '')
  function edit(patch: Partial<Motion>) {
    setOriginal(false)
    setDraft(m => ({ ...m, ...patch }))
  }
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  const frames = Math.round(Number(seconds) * FPS)
  const motion = { ...draft, frames: seconds === '' ? undefined : frames }
  const list = [...motions]
  list[index] = motion
  const min = minimumDuration(list)
  const over = min - scene.durationInFrames
  const invalid = !motionSchema.safeParse(motion).success || (seconds !== '' && (Number(seconds) < .2 || Number(seconds) > 60))
  const slots = timeline(Math.max(scene.durationInFrames, min), list)
  const slot = slots[index]
  const error = invalid ? '재생 시간을 0.2~60초로 입력하세요.'
    : over > 0 ? `장면 길이보다 ${(over / FPS).toFixed(2)}초 길어요. 시간을 줄이거나 장면 길이를 늘려주세요.`
    : list.some((m, i) => slots[i].length < 3 * (m.repeats ?? 1))
      ? '반복 구간이 너무 짧아요. 시간을 늘리거나 반복 횟수를 줄여주세요.' : ''
  const unused = scene.durationInFrames - slots[slots.length - 1].end
  const length = error ? FPS : slot.length
  const previewScene = original ? scene : { ...scene, character: withMotions(scene.character, list) }
  const previewSlot = original ? timeline(scene.durationInFrames, motions)[index] : slot
  const mode = draft.bubble === undefined ? 'scene' : 'own'

  return (
    <dialog ref={dialog} className="motion-dialog" aria-labelledby="motion-title" onCancel={close}>
      <header>
        <div>
          <h2 id="motion-title">{adding ? '동작 추가' : '동작 상세 설정'}</h2>
          <span>{scene.title} · {index + 1}번째 동작</span>
        </div>
        <button type="button" onClick={close} aria-label="닫기">×</button>
      </header>
      <div className="motion-body" data-pane={pane}>
        <MotionMonitor scene={previewScene} sceneInfo={sceneInfo} slot={previewSlot}
          invalid={!!error && !original} original={original}
          compare={adding ? undefined : () => setOriginal(value => !value)} />
        <div className="motion-panes" role="group" aria-label="편집 영역">
          <button type="button" aria-pressed={pane === 'library'} onClick={() => setPane('library')}>동작 선택</button>
          <button type="button" aria-pressed={pane === 'settings'} onClick={() => setPane('settings')}>상세 설정</button>
        </div>
        <section className="motion-library" aria-label="동작 라이브러리">
          <div className="library-tabs">
            {(Object.keys(library) as Category[]).map(k => (
              <button key={k} type="button" aria-pressed={category === k} onClick={() => setCategory(k)}>{k}</button>
            ))}
          </div>
          <div className="library-grid" key={category}>
            {category === '전체' && <LibraryCard scene={scene} motion={{ pose: 'auto' }} selected={draft.pose === 'auto'} choose={() => edit({ pose: 'auto' })} />}
            {library[category].map(pose => (
              <LibraryCard key={pose} scene={scene} motion={{ pose }} selected={draft.pose === pose}
                choose={() => edit({ pose })} />
            ))}
          </div>
        </section>
        <section className="motion-controls" aria-label="선택한 동작 설정">
          <ExpressionFields motion={draft} edit={edit} />
          <div className="motion-fields">
            <label>재생 시간 (초)
              <input type="number" min="0.2" max="60" step="0.1" placeholder={`자동 · ${(length / FPS).toFixed(2)}`}
                value={seconds} onChange={e => { setOriginal(false); setSeconds(e.target.value) }} />
            </label>
            <label>구간 반복
              <select value={draft.repeats ?? 1} onChange={e => edit({ repeats: Number(e.target.value) })}>
                {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}회</option>)}
              </select>
            </label>
          </div>
          <p className="motion-hint">시간을 비우면 남은 시간을 나눠 써요. 반복은 이 구간 안에서 재생돼요.</p>
          <div className="motion-fields">
            <label>속도 · {draft.speed ?? 1}배
              <input type="range" aria-label="속도" min=".5" max="2" step=".1" value={draft.speed ?? 1}
                onChange={e => edit({ speed: Number(e.target.value) })} />
            </label>
            <label>크기 · {draft.size ?? 100}%
              <input type="range" aria-label="크기" min="70" max="130" step="5" value={draft.size ?? 100}
                onChange={e => edit({ size: Number(e.target.value) })} />
            </label>
            <label>위치
              <select aria-label="위치" value={draft.position ?? 'auto'} onChange={e => edit({ position: e.target.value as Motion['position'] })}>
                {Object.entries(positions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label>방향
              <select aria-label="방향" value={draft.flip ? 'right' : 'left'} onChange={e => edit({ flip: e.target.value === 'right' })}>
                <option value="left">왼쪽 보기</option><option value="right">오른쪽 보기</option>
              </select>
            </label>
            <label>소품
              <select aria-label="소품" value={draft.accessory ?? 'none'} onChange={e => edit({ accessory: e.target.value as Motion['accessory'] })}>
                {Object.entries(accessories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label>말풍선
              <select aria-label="말풍선" value={mode} onChange={e => edit({ bubble: e.target.value === 'scene' ? undefined : '' })}>
                <option value="scene">장면 기본값</option><option value="own">직접 설정</option>
              </select>
            </label>
          </div>
          {mode === 'own' && <label>이 동작의 말풍선
            <textarea value={draft.bubble} rows={2} maxLength={160} placeholder="비워 두면 말풍선을 숨겨요."
              onChange={e => edit({ bubble: e.target.value })}/>
          </label>}
        </section>
      </div>
      <footer>
        {error ? <span role="alert">{error}</span> : (
          <span>{(slot.start / FPS).toFixed(2)}–{(slot.end / FPS).toFixed(2)}초
            {unused > 0 && ` · 마지막 자세 ${(unused / FPS).toFixed(2)}초 유지`}</span>
        )}
        <button type="button" onClick={close}>취소</button>
        <button type="button" className="apply-motion" disabled={!!error} onClick={() => apply(list)}>
          {adding ? '추가하기' : original ? '편집본 적용하기' : '적용하기'}
        </button>
      </footer>
    </dialog>
  )
}
