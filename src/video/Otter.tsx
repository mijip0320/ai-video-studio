import { Easing, interpolate } from 'remotion'
import type { Effect, Face, Motion, Pose } from '../project/motion'
import { OtterFace } from './otter/Face'
import { Accent } from './otter/Effect'
import { Arms, Feet } from './otter/Limbs'

type Props = {
  pose: Pose
  face: Face
  effect: Effect
  durationInFrames: number
  frame: number
  first: boolean
  speed?: number
  flip?: boolean
  accessory?: Motion['accessory']
}

// All movement follows the Remotion frame, including when scrubbing or exporting a still.
export function Otter({ pose, face, effect, durationInFrames, frame, first, speed = 1, flip, accessory }: Props) {
  const time = frame * Math.max(1, 32 / Math.max(1, durationInFrames - 1)) * speed
  const motion = (at: number[], values: number[], t = time) =>
    interpolate(t, at, values, {
      easing: Easing.inOut(Easing.sin),
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
  const wave = (period: number) => Math.sin(time * Math.PI * 2 / period)
  const peek = pose === 'peek'
  const running = pose === 'run'
  const walking = running || pose === 'walk'
  const entrance = motion([0, 15, 23], [0, 1.05, 1])
  const gait = time / (running ? 3 : 5)
  const stepping = walking && time < 30
  const step = stepping ? Math.floor(gait) % 4 : null
  const stride = stepping ? Math.cos(gait * Math.PI / 2) : 0
  const bounce = pose === 'jump' ? time % 40 : time
  const startled = pose === 'surprise'
  const lift = startled ? motion([0, 4, 10, 16, 21], [0, -.09, .45, -.06, 0])
    : pose === 'jump' || pose === 'aha' ? motion([0, 6, 15, 24, 30], [0, -.15, 1, -.1, 0], bounce) : 0
  const nod = pose === 'nod' ? motion([0, 10, 19, 29, 41], [0, 1, .05, .8, 0], time % 70)
    : pose === 'sleep' ? .5 + .5 * wave(64) : 0
  const tilt = peek ? motion([0, 20, 40, 76], [12, -10, -10, 12], time % 80)
    : pose === 'think' ? 10 + 6 * wave(60)
    : pose === 'confused' ? 17 * wave(54)
    : pose === 'panic' ? 7 * wave(7)
    : pose === 'debug' ? -8 + 4 * wave(50)
    : pose === 'point' || pose === 'type' ? -7 : -2
  const x = peek ? 32 * (1 - entrance) : pose === 'panic' ? 5 * wave(6)
    : walking ? motion([0, 30], [12, running ? -62 : -44]) : 0
  const y = (peek ? 66 : first && !walking && !startled ? 10 : 0) * (1 - entrance) +
    1.7 * wave(84) - lift * (pose === 'jump' ? 38 : 22) - Math.abs(stride) * 6
  const reach = startled ? motion([0, 2, 9, 14], [0, .06, 1.04, 1])
    : pose === 'check' ? motion([0, 13], [0, 1])
    : motion([0, 7, 17], [0, -.14, 1])
  const blink = motion([0, 2, 5], [1, .12, 1], (frame * speed + 50) % 89)
  const gaze = pose === 'think' ? 2 : pose === 'debug' || pose === 'point' ? -2 : 0
  const talk = pose === 'explain' ? 3 + 3 * wave(9) : 0
  const tail = wave(pose === 'wave' || pose === 'clap' ? 16 : 64) * 10
  return (
    <svg className="film-otter" viewBox="0 0 240 220" aria-hidden="true" data-pose={pose}
      style={{ transform: flip ? 'scaleX(-1)' : undefined }}>
      <ellipse cx={148 + x} cy="202" rx={69 - lift * 19} ry="7" fill="#385240" opacity=".13"/>
      <g transform={`translate(${x} ${y}) rotate(${running && stepping ? -8 : 0} 140 190)`}
        fill="#ad7556" stroke="#49372f" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round">
        <path transform={`rotate(${tail} 169 173)`} d="M160 160 Q189 173 215 150 Q229 141 223 159 Q208 194 173 189Z" fill="#966346"/>
        <path d="M113 111 C102 132 94 164 106 185 Q118 201 149 199 Q185 201 192 183 C196 159 174 127 161 112Z"/>
        <path d="M112 145 C124 127 148 137 156 158 Q167 184 150 194 Q127 202 110 188 Q97 176 112 145Z" fill="#ebc9a0" stroke="none"/>
        <Feet step={step} jump={lift}/>
        <g transform={`translate(0 ${nod * 10}) rotate(${tilt - 14 * nod} 142 116)`}>
          <OtterFace face={face} blink={blink} talk={talk} gaze={gaze}/>
          {accessory === 'glasses' && (
            <g fill="none" stroke="#283d3b" strokeWidth="3">
              <circle cx="97" cy="83" r="13"/>
              <circle cx="134" cy="80" r="13"/>
              <path d="M110 82 Q115 78 121 81 M147 79 L170 72"/>
            </g>
          )}
          {accessory === 'bow' && (
            <g fill="#ff9289" strokeWidth="2.8" transform="translate(159 55) rotate(20)">
              <path d="M0 0 Q-22 -24 -19 -2 Q-23 18 0 0 Q22 20 19 0 Q23 -20 0 0Z"/>
              <circle r="6" fill="#ffd18e"/>
            </g>
          )}
          {accessory === 'sprout' && (
            <g stroke="#375739" strokeWidth="2.8" fill="#9dce77">
              <path d="M137 48 Q137 38 135 31 M135 35 Q118 37 115 22 Q132 19 135 35Z M136 36 Q139 18 156 21 Q153 36 136 36Z"/>
            </g>
          )}
        </g>
        <Arms pose={pose} time={time} stride={stride} reach={reach}/>
      </g>
      <g transform={`translate(${Math.min(0, x)} 0)`}>
        <Accent effect={effect} frame={time} flip={flip}/>
      </g>
    </svg>
  )
}
