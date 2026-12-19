import type { Pose } from '../../project/motion'
import { Shine } from './Effect'

// Both paws stay behind the torso. Their soles use ground coordinates so
// the supporting paw doesn't slide or rise with the body during a step.
export function gaitAt(time: number, running: boolean) {
  const count = running ? 5 : 3
  const phase = Math.min(count, time / (running ? 6 : 10))
  const step = Math.floor(phase)
  const progress = phase - step
  const arc = Math.sin(progress * Math.PI)
  const travel = (t: number) => {
    const fraction = Math.max(0, Math.min(count, t)) / count
    return 12 - (running ? 74 : 56) * (1 - Math.cos(Math.PI * fraction)) / 2
  }
  const landing = (n: number) => travel(n >= count - 1 ? count : n + .5)
  const air = running ? 4 * arc ** 2 : 0
  const x = travel(phase)
  function foot(side: number) {
    const swinging = step % 2 === side && step < count
    const from = landing(step - 1)
    const to = landing(step + 1)
    const planted = landing(step)
    const dx = swinging ? from + (to - from) * (1 - Math.cos(progress * Math.PI)) / 2 : planted
    const height = swinging ? arc * (running ? 12 : 7) : 0
    const pitch = swinging ? Math.sin(2 * Math.PI * progress) * (running ? 23 : 13) : 0
    return { x: dx, y: 201 - height - air, pitch }
  }
  return {
    x, left: foot(0), right: foot(1),
    bob: -13 - (running ? 8 : 3) * arc,
    lean: running ? -8 * Math.min(1, count - phase) : 0,
    stride: (running ? .8 : .65) * Math.sin(phase * Math.PI),
  }
}

export function MovingFeet({ gait }: { gait: ReturnType<typeof gaitAt> }) {
  function leg(hip: number, foot: typeof gait.left, color: string) {
    const top = hip + gait.x
    const end = hip + foot.x
    const y = foot.y
    return (
      <path fill={color} transform={`rotate(${foot.pitch} ${end} ${y - 12})`}
        d={`M${top - 8} 160
          Q${top - 8} 174 ${end - 7} ${y - 15}
          C${end - 22} ${y - 13} ${end - 23} ${y} ${end - 10} ${y}
          H${end + 2} Q${end + 12} ${y} ${end + 9} ${y - 12}
          L${top + 8} 160Z`}/>
    )
  }
  return (
    <g data-part="moving-feet">
      {leg(116, gait.left, '#966346')}
      {leg(169, gait.right, '#ad7556')}
    </g>
  )
}

export function Feet({ jump }: { jump: number }) {
  return (
    <>
      <path transform={`rotate(${-18 * jump} 120 182)`} d="M107 181 C93 182 90 196 99 199 Q114 203 125 198 Q130 192 122 187" />
      <path transform={`rotate(${-23 * jump} 172 182)`} d="M161 182 C145 183 144 198 153 200 Q168 203 177 198 Q184 191 175 185" />
    </>
  )
}

function Pencil() {
  return (
    <g strokeWidth="2.7">
      <path d="M0 0 L16 -5 H102 Q108 -5 108 0 Q108 5 102 5 H16Z" fill="#edbb50"/>
      <path d="M0 0 L16 -5 V5Z" fill="#fae5bd" strokeWidth="1.5"/>
      <path d="M0 0 L6 -2 V2Z" fill="#49372f" strokeWidth="1"/>
      <path d="M93 -5 H103 Q109 -5 109 0 Q109 5 103 5 H93Z" fill="#d98c80" strokeWidth="2"/>
    </g>
  )
}

function Keyboard({ phase }: { phase: number }) {
  return (
    <g transform="translate(45 163)" strokeWidth="3">
      <path d="M12 0 H111 L126 24 V30 H0 V24Z" fill="#65857a"/>
      <path d="M12 0 H111 L126 24 H0Z" fill="#e2f3de"/>
      {[0, 1].map(row => (
        <g key={row} transform={`translate(0 ${row * 9})`}>
          {Array.from({length: 8}, (_, i) =>
            <rect key={i} x={15 + i * 12} y="5" width="9" height="6" rx="1.5" stroke="none"
              fill={(phase > 0 ? 2 : 6) === i && !row ? '#ed995d' : '#406252'} />)}
        </g>
      ))}
    </g>
  )
}

const paw = 'M129 136 Q116 139 99 131 C88 123 79 126 80 134 Q75 141 87 147 Q106 158 127 153'
const relaxed = 'M124 139 Q116 138 108 145 Q103 148 99 143 C90 130 82 139 85 149 Q89 168 108 162 Q117 160 126 153'

// Rotate the same bent paw at both shoulders to keep its length constant.
function ShortArms({ left, right }: { left: number; right: number }) {
  const pawShape = 'M-8 1 Q-8 8 -14 11 C-24 17 -15 31 -5 25 Q10 17 9 3'
  return (
    <>
      <path d={pawShape} transform={`translate(113 137) rotate(${left})`} fill="#996346"/>
      <path d={pawShape} transform={`translate(161 136) rotate(${right})`}/>
    </>
  )
}

function WavingPaw({ time }: { time: number }) {
  // Pivot only the short forearm. The elbow stays beside the chest.
  const angle = -31 - 22 * Math.cos(time * Math.PI / 10)
  const radians = angle * Math.PI / 180
  const x = 97 + 22 * Math.sin(radians)
  const y = 147 - 22 * Math.cos(radians)
  return (
    <>
      <path d={`M114 134 Q105 140 ${x + 11} ${y}
        C${x + 11} ${y - 16} ${x - 12} ${y - 16} ${x - 12} ${y}
        Q${x - 12} 160 99 158 Q109 158 117 151`}/>
      <g transform={`translate(${x} ${y}) rotate(${angle})`} fill="#f5baa1" stroke="none">
        <ellipse cy="2" rx="5.5" ry="4.5"/>
        <circle cx="-5" cy="-4" r="1.7"/>
        <circle cy="-6" r="1.7"/>
        <circle cx="5" cy="-4" r="1.7"/>
      </g>
    </>
  )
}

type Props = { pose: Pose; time: number; stride: number; reach: number; lift: number }

export function Arms({ pose, time, stride, reach, lift }: Props) {
  const cycle = (period: number) => Math.sin(time * 2 * Math.PI / period)
  if (pose === 'walk' || pose === 'run') {
    return <ShortArms left={14 - stride * 36} right={stride * 36 - 22}/>
  }
  if (pose === 'jump') {
    const raise = lift * 70
    return <ShortArms left={8 + raise} right={-60 - raise}/>
  }
  if (pose === 'aha') {
    const raise = Math.sin(Math.min(1, time / 13) * Math.PI / 2)
    return <ShortArms left={12} right={-34 - 131 * raise}/>
  }
  if (pose === 'panic') {
    const flutter = 36 * cycle(12)
    return <ShortArms left={54 + flutter} right={-112 + flutter}/>
  }

  const tap = cycle(10)
  const swing = cycle(18)
  const swingArm = pose === 'explain' ? 15 + 20 * cycle(32) : 0
  const strike = Math.max(0, Math.cos(time * Math.PI / 14))

  if (pose === 'surprise') {
    // Keep the shoulders fixed while the paws meet just below the nose.
    const left = 94 + 7 * reach
    const right = 141 - 21 * reach
    const y = 147 - 31 * reach
    return (
      <>
        <path fill="#996346" d={`M115 136 Q110 138 ${left + 10} ${y + 3}
          C${left + 12} ${y - 13} ${left - 9} ${y - 14} ${left - 10} ${y}
          Q85 164 113 154`}/>
        <path d={`M151 134 Q141 135 ${right + 9} ${y - 3}
          C${right + 5} ${y - 17} ${right - 13} ${y - 10} ${right - 10} ${y + 3}
          Q${right - 3} 162 147 156 Q157 154 159 145`}/>
      </>
    )
  }

  if (pose === 'type') return (
    <>
      <Keyboard phase={tap}/>
      <path d="M163 136 Q161 146 132 152 C114 154 117 174 135 171 Q173 164 177 146"
        transform={`rotate(${tap * 11} 163 136)`}/>
      <path d="M120 140 Q112 148 82 150 C61 148 58 171 81 171 Q115 171 130 149"
        transform={`rotate(${-tap * 10} 120 140)`}/>
    </>
  )
  if (pose === 'clap') {
    // Slide the paws together at chest height, with a brief hold on contact.
    const gap = Math.max(0, 13 * Math.cos(time * Math.PI / 8) + 11)
    const left = 105 - gap
    const right = 127 + gap
    return (
      <>
        <path fill="#996346" d={`M115 141 Q${left + 10} 145 ${left + 10} 141
          C${left + 10} 127 ${left - 11} 127 ${left - 11} 142
          Q${left - 11} 164 112 156`}/>
        <path d={`M164 139 Q${right + 11} 147 ${right + 10} 141
          C${right + 9} 127 ${right - 10} 127 ${right - 10} 142
          Q${right - 10} 165 152 157 Q165 154 169 146`}/>
        {gap === 0 && <path d="M106 165 l-5 7 M116 166 v10 M126 165 l5 7"
          fill="none" stroke="#c97c32" strokeWidth="4"/>}
      </>
    )
  }

  return (
    <>
      <path d="M161 136 Q174 141 177 154 Q179 166 170 167 Q162 167 156 152"/>
      {pose === 'wave' ? (
        <WavingPaw time={time}/>
      ) : pose === 'point' || pose === 'write' ? (
        <g transform={`rotate(${(1 - reach) * -36 + (pose === 'write' ? swing * 3 : 0)} 127 143)`}>
          <g transform={`translate(${pose === 'write' ? 16 + 10 * cycle(30) : 6} 110) rotate(20)`}><Pencil/></g>
          <path d={paw}/>
        </g>
      ) : pose === 'think' ? (
        <g transform={`rotate(${5 * cycle(36)} 110 147)`}>
          <g transform="translate(88 110) rotate(111) scale(.78)"><Pencil/></g>
          <path d="M122 142 Q102 147 89 130 C80 115 62 125 69 139 Q86 169 125 157"/>
        </g>
      ) : pose === 'debug' ? (
        <g transform={`rotate(${10 * cycle(50)} 128 143)`}>
          <path d="M53 125 L99 151" strokeWidth="13"/>
          <path d="M53 125 L99 151" stroke="#719c84" strokeWidth="6"/>
          <circle cx="36" cy="111" r="27" fill="#bde5ed" strokeWidth="5"/>
          <path d="M21 106 Q23 97 34 96" fill="none" stroke="white" strokeWidth="5"/>
          <path d={paw}/>
        </g>
      ) : pose === 'fix' ? (
        <>
          <g transform={`rotate(${29 * (1 - strike)} 111 143)`}>
            <path d="M96 146 L34 113" strokeWidth="13"/>
            <path d="M96 146 L34 113" stroke="#e3ab72" strokeWidth="7"/>
            <rect x="18" y="89" rx="5" width="28" height="43" fill="#86afa9" transform="rotate(28 32 111)"/>
            <path d={paw}/>
          </g>
          {strike > .82 && <Shine x={12} y={119}/>}
        </>
      ) : pose === 'erase' ? (
        <g transform={`translate(${7 * swing} 0)`}>
          <path d="M106 144 L58 120" strokeWidth="15"/>
          <path d="M106 144 L58 120" stroke="#d99684" strokeWidth="8"/>
          <rect x="18" y="96" width="52" height="32" rx="6" fill="#ffb4a6" transform="rotate(17 44 112)"/>
          <path d="M42 95 L33 125" fill="none"/>
          <path d={paw}/>
        </g>
      ) : pose === 'check' ? (
        <>
          <path d="M9 110 l16 15 32 -39" fill="none" stroke="#369363" strokeWidth="10"
            pathLength="1" strokeDasharray="1" strokeDashoffset={1 - reach}/>
          <path transform={`rotate(${reach * 18} 124 143)`} d={paw}/>
        </>
      ) : (
        <path transform={`rotate(${swingArm} 122 146)`} d={relaxed}/>
      )}
    </>
  )
}
