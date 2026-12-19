import type { Effect } from '../../project/motion'

export function Shine({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return <path transform={`translate(${x} ${y}) scale(${size})`} d="M0 -13 Q2 -2 11 0 Q2 2 0 13 Q-2 2 -11 0 Q-2 -2 0 -13Z" fill="#ffe17b" stroke="#754421" strokeWidth="2.4"/>
}

export function Accent({ effect, frame, flip }: { effect: Effect; frame: number; flip?: boolean }) {
  if (effect === 'none') return null
  const pulse = Math.sin(frame * Math.PI / 19)
  const pop = Math.min(1, (frame + 1) / 6) + .08 * pulse
  return (
    <g transform={`translate(206 ${36 - 4 * pulse}) scale(${flip ? -pop : pop} ${pop}) rotate(9)`}
      stroke="#563926" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {effect === 'question' && (
        <g strokeWidth="7" stroke="#366850">
          <path d="M-10 -9 C-9 -25 17 -23 11 -7 Q10 -4 4 0 Q0 2 0 6"/>
          <circle cy="17" r="1"/>
        </g>
      )}
      {effect === 'alert' && <path d="M-6 -19 Q0 -23 6 -19 L3 5 H-3Z M-5 16 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0" fill="#fa8153"/>}
      {effect === 'bulb' && (
        <>
          <path d="M-7 11 C-7 3 -14 3 -14 -7 A14 14 0 1 1 14 -7 C14 3 7 3 7 11Z" fill="#ffdb66"/>
          <path d="M-5 16 H5 M-3 21 H3 M-21 -6 H-25 M21 -6 H25 M-17 -20 L-20 -23 M17 -20 L20 -23"/>
          <path d="M0 9 V0 L-4 -5 M0 0 L5 -5" strokeWidth="2"/>
        </>
      )}
      {effect === 'sparkle' && <><Shine x={-6} y={-5} size={1.3}/><Shine x={13} y={10} size={.75 - .22 * pulse}/></>}
      {effect === 'heart' && <path fill="#ff9289" d="M0 15 C-34 -5 -13 -25 0 -12 C13 -25 34 -5 0 15Z"/>}
      {effect === 'sweat' && <path fill="#93d7f3" stroke="#386278" d="M0 -16 C-4 -8 -20 11 -3 15 C16 19 11 1 0 -16Z"/>}
      {effect === 'zzz' && <path stroke="#406871" strokeWidth="5" d="M-16 4 h12 l-12 13 h12 M0 -16 h18 l-18 19 h18"/>}
    </g>
  )
}
