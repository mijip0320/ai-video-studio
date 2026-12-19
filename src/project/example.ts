import type { Project, Scene } from './model'

const connection = [
  'useEffect(() => {',
  '  const connection =',
  '    createConnection(roomId)',
  '  connection.connect()',
]
const close = '}, [roomId])'

const base: Scene = {
  id: 'notice',
  title: '이상한 알림',
  layout: 'notice',
  body: 'B방에 들어왔는데\nA방에서 알림이 왔다.',
  durationInFrames: 120,
  posterFrame: 45,
  code: '',
  highlightLine: null,
  character: {
    visible: true,
    pose: 'auto',
    next: [{ pose: 'surprise' }],
    speech: '어? 지금 B방인데 왜 A방 알림이 오지?',
  },
}

export const example: Project = {
  version: 1,
  template: 'study-note',
  aspectRatio: '9:16',
  title: 'useEffect로 채팅방 연결 정리하기',
  goal: 'A방에서 B방으로 옮길 때, 이전 연결은 언제 어디서 끊어야 할까?',
  scenes: [
    base,
    {
      ...base,
      id: 'cause',
      title: '원인 찾기',
      layout: 'code',
      body: 'A방 연결은 어디서 끊지?',
      code: [...connection, '', close].join('\n'),
      highlightLine: 4,
      character: { visible: true, pose: 'debug', next: [{ pose: 'think' }], speech: '' },
    },
    {
      ...base,
      id: 'cleanup',
      title: '한 줄로 설명',
      layout: 'code',
      body: '이전 연결을 정리하는 한 줄',
      durationInFrames: 150,
      code: [
        ...connection,
        '  return () => connection.disconnect()',
        close,
      ].join('\n'),
      highlightLine: 5,
      character: {
        visible: true,
        pose: 'point',
        next: [{ pose: 'write' }, { pose: 'check' }],
        speech: 'B방에 연결하기 전에, 여기서 A방 연결을 끊어.',
      },
    },
    {
      ...base,
      id: 'order',
      title: '순서 확인',
      layout: 'steps',
      body: 'A방 연결\nA방 정리\nB방 연결',
      character: { visible: true, pose: 'nod', next: [{ pose: 'clap' }, { pose: 'wave' }], speech: '' },
    },
  ],
}
