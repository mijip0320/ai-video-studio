import type { SceneInfo } from './MotionMonitor'
import { useState } from 'react'
import { FPS, type Scene } from '../../project/model'
import {
  followsLine, groups, timeline, MAX_MOTIONS, withMotions,
  motionsOf, poseNames, resolveMotion, type Motion,
} from '../../project/motion'
import { MotionDialog, MotionPreview, ExpressionFields } from './MotionDialog'

type Props = {
  scene: Scene
  sceneInfo: SceneInfo
  setCharacter: (value: Scene['character']) => void
  pause: () => void
  seek: (frame: number) => void
}

export function MotionEditor({ sceneInfo, scene, setCharacter, pause, seek }: Props) {
  const motions = motionsOf(scene.character)
  const [selected, setSelected] = useState(0)
  const index = Math.min(selected, motions.length - 1)
  const active = motions[index]
  const [dialogIndex, setDialogIndex] = useState<number | null>(null)
  const slot = timeline(scene.durationInFrames, motions)[index]

  function open(i: number) {
    pause()
    setDialogIndex(i)
  }
  function select(i: number, list = motions) {
    setSelected(i)
    const { start, length } = timeline(scene.durationInFrames, list)[i]
    seek(start + Math.floor(length * .6))
  }
  function save(list: Motion[], i: number) {
    setCharacter(withMotions(scene.character, list))
    select(i, list)
    setDialogIndex(null)
  }
  function move(offset: number) {
    const target = index + offset
    const list = [...motions]
    list.splice(target, 0, ...list.splice(index, 1))
    save(list, target)
  }
  function edit(patch: Partial<Motion>) {
    save(motions.map((m, i) => i === index ? { ...m, ...patch } : m), index)
  }

  return (
    <div className="motion-editor">
      <div className="motion-order" role="group" aria-label="동작 순서">
        {motions.map((m, i) => (
          <button type="button" key={i} aria-pressed={index === i} onClick={() => select(i)}>
            {i + 1}. {poseNames[resolveMotion(scene, m).pose]}
          </button>
        ))}
        {motions.length < MAX_MOTIONS && (
          <button type="button" className="motion-add"
            onClick={() => open(motions.length)}>
            + 동작 추가
          </button>
        )}
      </div>
      <div className="motion-time">
        <span>{(slot.start / FPS).toFixed(1)}–{(slot.end / FPS).toFixed(1)}초 · {index + 1}/{motions.length}</span>
        {motions.length > 1 && (
          <div>
            <button type="button" aria-label="동작 앞으로" disabled={index === 0} onClick={() => move(-1)}>←</button>
            <button type="button" aria-label="동작 뒤로" disabled={index === motions.length - 1} onClick={() => move(1)}>→</button>
            <button type="button" className="motion-remove"
              onClick={() => save(motions.filter((_, i) => i !== index), Math.max(0, index - 1))}>
              선택 삭제
            </button>
          </div>
        )}
      </div>
      <MotionPreview key={[index, active.pose, active.face, active.effect, slot.length].join('/')}
        scene={scene} motion={active} length={slot.length} first={index === 0} />
      <label>
        캐릭터 동작
        <select aria-label="캐릭터 동작" value={active.pose} onChange={e => edit({ pose: e.target.value as Motion['pose'] })}>
          <option value="auto">{poseNames.auto}</option>
          {Object.entries(groups).map(([group, poses]) => (
            <optgroup key={group} label={group}>
              {poses.map(pose => <option key={pose} value={pose}>{poseNames[pose]}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <ExpressionFields motion={active} edit={edit} />
      <button type="button" className="motion-detail" onClick={() => open(index)}>동작 상세 설정</button>
      {dialogIndex !== null && (
        <MotionDialog sceneInfo={sceneInfo} scene={scene} index={dialogIndex} close={() => setDialogIndex(null)}
          apply={list => save(list, dialogIndex)} />
      )}
      <p className="motion-hint">
        {active.bubble !== undefined && (active.bubble ? '개별 말풍선을 사용해요. ' : '이 동작에서는 말풍선을 숨겨요. ')}
        {scene.layout === 'code' && (followsLine(scene) && (!active.position || active.position === 'auto')
          ? `이 동작은 ${scene.highlightLine}번째 줄 옆에서 재생돼요.`
          : '위치를 자동으로 두고 강조 줄과 연필·돋보기 동작을 고르면 줄 옆에 나타나요.')}
      </p>
    </div>
  )
}
