import { z } from 'zod'
import { MAX_MOTIONS, minimumDuration, motionSchema } from './motion'

export const FPS = 30
export const WIDTH = 1080
export const HEIGHT = 1920
export const layoutNames = {
  notice: '알림',
  code: '코드',
  steps: '순서',
} as const

const sceneSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().max(80),
    body: z.string().max(320),
    layout: z.enum(['notice', 'code', 'steps']),
    code: z.string().max(2400),
    highlightLine: z.number().int().positive().nullable(),
    durationInFrames: z
      .number()
      .int()
      .min(FPS)
      .max(FPS * 60),
    posterFrame: z.number().int().nonnegative(),
    character: motionSchema.extend({
      visible: z.boolean(),
      next: z.array(motionSchema).max(MAX_MOTIONS - 1).optional(),
      speech: z.string().max(160),
    }),
  })
  .refine(
    s => {
      const motions = [s.character, ...(s.character.next ?? [])]
      return minimumDuration(motions) <= s.durationInFrames &&
        motions.every(m => !m.frames || m.frames >= 3 * (m.repeats ?? 1))
    },
    '동작 길이가 장면 길이를 초과합니다.',
  )
  .refine(
    (s) => s.posterFrame < s.durationInFrames,
    '대표 프레임이 장면 범위를 벗어났습니다.',
  )
  .refine(
    (s) =>
      s.highlightLine === null || s.highlightLine <= s.code.split('\n').length,
    '강조할 코드 줄을 찾을 수 없습니다.',
  )

export const projectSchema = z
  .object({
    version: z.literal(1),
    template: z.literal('study-note'),
    aspectRatio: z.literal('9:16'),
    title: z.string().max(100),
    goal: z.string().max(240),
    scenes: z.array(sceneSchema).min(1).max(80),
  })
  .refine(
    (p) => new Set(p.scenes.map((s) => s.id)).size === p.scenes.length,
    '장면 ID가 중복되었습니다.',
  )

export type Project = z.infer<typeof projectSchema>
export type Scene = Project['scenes'][number]

export function sceneStart(scenes: Scene[], index: number) {
  return scenes
    .slice(0, index)
    .reduce((frames, scene) => frames + scene.durationInFrames, 0)
}

export function scenePosterFrame(scenes: Scene[], index: number) {
  return sceneStart(scenes, index) + scenes[index].posterFrame
}
