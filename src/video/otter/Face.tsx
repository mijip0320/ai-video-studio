import type { Face } from '../../project/motion'

type Props = { face: Face; blink: number; talk: number; gaze: number }

export function OtterFace({ face, blink, talk, gaze }: Props) {
  const happy = face === 'happy'
  const sad = face === 'sad'
  const worried = sad || face === 'worried'
  const surprised = face === 'surprised'
  const focused = face === 'focused'
  const curious = face === 'curious'
  const sleepy = face === 'sleepy'
  const radius = surprised ? 8.5 : curious ? 6.5 : 5.2
  const open = Math.max(talk, surprised ? 6 : sleepy ? 2.5 : 0)
  const ink = '#352c29'

  function eye(x: number, y: number, side: number) {
    const brow = worried ? 26 * side : focused ? -26 * side : 0
    return (
      <g transform={`translate(${x} ${y})`}>
        {happy || sleepy ? (
          <path d={happy ? 'M-6 1 Q0 -9 6 1' : 'M-6 0 Q0 5 6 0'} stroke={ink} fill="none" strokeWidth="3.5" />
        ) : (
          <g transform={`translate(${gaze} 0) scale(1 ${blink})`} stroke="none">
            <ellipse rx={radius * .88} ry={radius} fill={ink}/>
            <circle cx="-1.4" cy={-radius * .4} r={radius * .27} fill="white"/>
          </g>
        )}
        {(worried || surprised || focused || curious) && (
          <path d="M-5 0 Q0 -2 5 0" strokeWidth="2.8" fill="none"
            transform={`translate(0 ${surprised || (curious && side > 0) ? -15 : -10}) rotate(${brow})`}/>
        )}
      </g>
    )
  }

  return (
    <>
      <circle cx="93" cy="67" r="13" />
      <circle cx="171" cy="60" r="14" />
      <circle cx="172" cy="60" r="6" fill="#cd987a" stroke="none" />
      <path d="M86 77 C91 50 117 45 139 48 C163 48 181 63 183 85 C188 111 171 126 140 130 C110 134 82 124 79 105 Q76 90 86 77Z" />
      <path d="M89 98 Q98 87 110 93 Q128 83 141 98 C150 112 138 123 119 124 Q91 128 85 114 Q82 106 89 98Z" fill="#f3d9b7" stroke="none" />
      {(happy || curious || surprised) && (
        <g fill="#f4a38c" stroke="none">
          <ellipse cx="88" cy="95" rx="7" ry="4"/>
          <ellipse cx="151" cy="91" rx="9" ry="5"/>
        </g>
      )}
      {eye(97, 83, -1)}
      {eye(134, 80, 1)}
      <path d="M100 95 Q108 91 116 94 Q119 97 110 103 Q105 104 100 99Z" fill={ink} stroke="none"/>
      <g fill="none" strokeWidth="2.4">
        <path d="M94 104 L77 101 M94 110 L79 114 M132 101 L149 96 M133 107 L151 108" />
        {open > 1 ? (
          <ellipse cx="110" cy="111" rx={surprised ? 5 : 6.5} ry={open} fill="#974e45"/>
        ) : (
          <path d={worried ? 'M103 111 Q109 103 117 110' : happy
            ? 'M100 106 Q110 121 121 104' : 'M109 102 L109 106 Q106 111 101 108 M109 106 Q112 110 117 106'} />
        )}
        {sad && <path d="M139 88 q-10 14 0 14 q9 -2 0 -14Z" fill="#9eddea" stroke="#486d79"/>}
      </g>
    </>
  )
}
