import { z } from 'zod'
import type { Scene } from './model'

export const poseNames = {
  auto: '장면에 맞게',
  idle: '숨 고르기',
  peek: '고개 내밀기',
  wave: '손 흔들기',
  walk: '걸어오기',
  run: '달려오기',
  jump: '통통 뛰기',
  nod: '끄덕이기',
  clap: '박수치기',
  think: '연필로 고민하기',
  surprise: '깜짝 놀라기',
  confused: '고개 갸웃하기',
  aha: '깨닫기',
  panic: '허둥대기',
  sleep: '꾸벅 졸기',
  explain: '설명하기',
  point: '연필로 짚기',
  debug: '돋보기로 찾기',
  type: '키보드 치기',
  write: '밑줄 긋기',
  erase: '지우개로 문지르기',
  fix: '망치로 고치기',
  check: '체크 표시하기',
} as const

export const faceNames = {
  auto: '동작에 맞게', calm: '평온', happy: '기쁨', curious: '궁금',
  surprised: '놀람', worried: '걱정', sad: '슬픔', focused: '집중', sleepy: '졸림',
} as const

export const effectNames = {
  auto: '동작에 맞게', none: '없음', question: '물음표', alert: '느낌표',
  bulb: '전구', sparkle: '반짝임', sweat: '땀방울', heart: '하트', zzz: '잠꼬대',
} as const

export const positions = { auto: '자동', left: '왼쪽', center: '가운데', right: '오른쪽' } as const
export const accessories = { none: '없음', glasses: '동그란 안경', bow: '리본', sprout: '새싹' } as const
const MIN_FRAMES = 6

const keys = <T extends object>(names: T) => Object.keys(names) as (keyof T & string)[]
export const motionSchema = z.object({
  pose: z.enum(keys(poseNames)),
  face: z.enum(keys(faceNames)).optional(),
  effect: z.enum(keys(effectNames)).optional(),
  frames: z.number().int().min(MIN_FRAMES).max(1800).optional(),
  speed: z.number().min(.5).max(2).optional(),
  repeats: z.number().int().min(1).max(4).optional(),
  size: z.number().int().min(70).max(130).optional(),
  position: z.enum(keys(positions)).optional(),
  flip: z.boolean().optional(),
  accessory: z.enum(keys(accessories)).optional(),
  bubble: z.string().max(160).optional(),
})
export const MAX_MOTIONS = 4
export type Motion = z.infer<typeof motionSchema>
export type Pose = Exclude<Motion['pose'], 'auto'>
export type Face = Exclude<Motion['face'], 'auto' | undefined>
export type Effect = Exclude<Motion['effect'], 'auto' | undefined>

export const groups = {
  '기본 동작': ['idle', 'peek', 'wave', 'walk', 'run', 'jump', 'nod', 'clap'],
  '감정 표현': ['think', 'surprise', 'confused', 'aha', 'panic', 'sleep'],
  '개발 · 설명': ['explain', 'point', 'debug', 'type', 'write', 'erase', 'fix', 'check'],
} satisfies Record<string, Pose[]>

const defaults: Partial<Record<Pose, [Face, Effect]>> = {
  peek: ['curious', 'question'], wave: ['happy', 'heart'], jump: ['happy', 'sparkle'],
  nod: ['happy', 'none'], clap: ['happy', 'sparkle'], run: ['focused', 'sweat'],
  think: ['curious', 'question'], surprise: ['surprised', 'alert'],
  confused: ['worried', 'question'], aha: ['happy', 'bulb'],
  panic: ['worried', 'sweat'], sleep: ['sleepy', 'zzz'],
  point: ['focused', 'none'], debug: ['curious', 'question'], type: ['focused', 'none'],
  write: ['focused', 'none'], erase: ['focused', 'none'], fix: ['focused', 'none'],
  check: ['happy', 'sparkle'],
}

export function resolveMotion(scene: Scene, motion: Motion) {
  let pose = motion.pose
  if (pose === 'auto') {
    if (scene.layout === 'code') pose = scene.highlightLine ? 'point' : 'type'
    else pose = scene.layout === 'steps' ? 'check' : 'peek'
  }
  const [face, effect] = defaults[pose] ?? ['calm', 'none']
  return {
    pose,
    face: motion.face && motion.face !== 'auto' ? motion.face : face,
    effect: motion.effect && motion.effect !== 'auto' ? motion.effect : effect,
  }
}

// Keep the original v1 pose as the first action. Extra actions are optional.
export function motionsOf({ visible, speech, next, ...first }: Scene['character']): Motion[] {
  return [first, ...(next ?? [])]
}

export function withMotions(character: Scene['character'], list: Motion[]): Scene['character'] {
  const [first, ...next] = list
  return { visible: character.visible, speech: character.speech, ...first, next: next.length ? next : undefined }
}

export function followsLine(scene: Scene) {
  return scene.layout === 'code' && scene.character.visible && scene.highlightLine !== null &&
    motionsOf(scene.character).some((motion) =>
      (!motion.position || motion.position === 'auto') &&
      ['point', 'write', 'erase', 'debug', 'fix', 'check'].includes(resolveMotion(scene, motion).pose))
}

export function minimumDuration(motions: Motion[]) {
  const autoMin = Math.max(MIN_FRAMES, ...motions.filter(m => !m.frames).map(m => 3 * (m.repeats ?? 1)))
  return motions.reduce((sum, m) => sum + (m.frames ?? autoMin), 0)
}

// Fixed clips keep their lengths. Divide remaining frames without rounding gaps.
export function timeline(duration: number, motions: Motion[]) {
  const available = duration - motions.reduce((sum, m) => sum + (m.frames ?? 0), 0)
  const count = motions.filter(m => m.frames === undefined).length
  let auto = 0
  let end = 0
  return motions.map(m => {
    const start = end
    if (m.frames !== undefined) end += m.frames
    else {
      end += Math.floor((auto + 1) * available / count) - Math.floor(auto * available / count)
      auto++
    }
    return { start, end, length: end - start }
  })
}

export function clipAt(scene: Scene, motion: Motion, local: number, length: number, first: boolean) {
  const repeats = motion.repeats ?? 1
  const frame = Math.min(length - 1, Math.max(0, local))
  const cycle = Math.ceil((frame + 1) * repeats / length) - 1
  const start = Math.floor(cycle * length / repeats)
  return {
    ...resolveMotion(scene, motion),
    frame: frame - start,
    durationInFrames: Math.floor((cycle + 1) * length / repeats) - start,
    first,
    speed: motion.speed ?? 1,
    size: motion.size ?? 100,
    flip: motion.flip ?? false,
    accessory: motion.accessory,
    position: motion.position ?? 'auto',
    speech: motion.bubble ?? scene.character.speech,
  }
}

export function motionAt(scene: Scene, frame: number) {
  const motions = motionsOf(scene.character)
  const slots = timeline(scene.durationInFrames, motions)
  const index = slots.findIndex(slot => frame < slot.end)
  const i = index < 0 ? motions.length - 1 : index
  const { start, length } = slots[i]
  const clip = clipAt(scene, motions[i], frame - start, length, i === 0)
  return { ...clip, atLine: clip.position === 'auto' && followsLine(scene) }
}
