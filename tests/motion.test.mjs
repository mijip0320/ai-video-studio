import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => server.close())
const load = (path) => server.ssrLoadModule('/src/' + path)
const { projectSchema } = await load('project/model.ts')
const { example } = await load('project/example.ts')
const { followsLine, groups, motionAt, poseNames, resolveMotion } = await load('project/motion.ts')
const { Otter } = await load('video/Otter.tsx')
const scene = example.scenes[2]

test('v1 single actions and new sequences round-trip through JSON', () => {
  for (const pose of ['peek', 'nod', 'point']) {
    const character = { visible: true, pose, speech: '테스트' }
    const project = { ...example, scenes: [{ ...scene, character }] }
    assert.deepEqual(projectSchema.parse(project), project)
  }
  assert.deepEqual(projectSchema.parse(JSON.parse(JSON.stringify(example))), example)
  const invalid = structuredClone(example)
  invalid.scenes[0].character.next = Array(4).fill({ pose: 'idle' })
  assert.equal(projectSchema.safeParse(invalid).success, false)
})

test('auto uses layout and line; explicit expressions and hidden state take precedence', () => {
  const character = { visible: true, pose: 'auto', face: 'sad', effect: 'none' }
  const code = { ...scene, character }
  assert.deepEqual(resolveMotion(code, character), { pose: 'point', face: 'sad', effect: 'none' })
  assert.equal(followsLine(code), true)
  assert.equal(motionAt({ ...code, highlightLine: null }, 0).pose, 'type')
  assert.equal(motionAt({ ...code, layout: 'notice' }, 0).pose, 'peek')
  assert.equal(motionAt({ ...code, layout: 'steps' }, 0).pose, 'check')
  assert.equal(followsLine({ ...code, character: { ...character, visible: false } }), false)
})

test('every frame belongs to one contiguous action, including short uneven scenes', () => {
  const poses = ['walk', 'debug', 'fix', 'check']
  const character = { visible: true, pose: poses[0], next: poses.slice(1).map(pose => ({pose})) }
  for (const durationInFrames of [30, 31, 151, 1800]) {
    const sequence = { ...scene, durationInFrames, character }
    assert.ok(followsLine(sequence))
    let f = 0
    for (const pose of poses) {
      const start = motionAt(sequence, f)
      assert.equal(start.pose, pose)
      for (let local = 0; local < start.durationInFrames; local++) {
        const action = motionAt(sequence, f++)
        assert.equal(action.frame, local)
        assert.equal(action.pose, pose)
      }
    }
    assert.equal(f, durationInFrames)
    assert.equal(motionAt(sequence, f + 10).pose, 'check')
  }
})

test('all selectable motions render finite and distinct SVG frames', () => {
  const poses = Object.values(groups).flat()
  assert.deepEqual(poses, Object.keys(poseNames).filter(key => key !== 'auto'))
  for (const pose of poses) {
    const action = resolveMotion(scene, { pose })
    const frames = [0, 6, 14, 23, 45].map(frame => renderToStaticMarkup(createElement(Otter, {
      ...action, frame, durationInFrames: 60, first: true,
    })))
    assert.doesNotMatch(frames.join(''), /NaN|Infinity|undefined/)
    assert.ok(new Set(frames).size > 1, pose)
  }
})

test('custom times reserve frames, split the rest, and keep settings on reorder', async () => {
  const { timeline, motionsOf, withMotions } = await load('project/motion.ts')
  const action = { pose: 'wave', frames: 43, size: 115, speed: 1.3, flip: true, position: 'left',
    bubble: '안녕!', accessory: 'glasses', repeats: 2 }
  const list = [{ pose: 'point' }, action, { pose: 'check', bubble: '' }]
  const custom = { ...scene, character: withMotions(scene.character, list) }
  assert.deepEqual(timeline(150, list).map(s => s.length), [53, 43, 54])
  assert.equal(motionAt(custom, 52).speech, scene.character.speech)
  assert.equal(motionAt(custom, 52).atLine, true)
  assert.equal(motionAt(custom, 53).speech, '안녕!')
  assert.equal(motionAt(custom, 53).atLine, false)
  assert.equal(motionAt(custom, 73).frame, 20)
  assert.equal(motionAt(custom, 74).frame, 0)
  assert.equal(motionAt(custom, 95).frame, 21)
  assert.equal(motionAt(custom, 96).speech, '')
  const sorted = [action, list[0], list[2]]
  const updated = withMotions(custom.character, sorted)
  const project = { ...example, scenes: [{ ...custom, character: updated }] }
  const restored = projectSchema.parse(JSON.parse(JSON.stringify(project)))
  assert.deepEqual(motionsOf(restored.scenes[0].character), sorted)
  assert.deepEqual(motionsOf(withMotions(updated, list)), list)
})

test('fixed-only clips hold the last pose and invalid settings are rejected', async () => {
  const { withMotions } = await load('project/motion.ts')
  const project = (options = {}) => ({ ...example, scenes: [{ ...scene,
    character: withMotions(scene.character, [{ pose: 'wave', frames: 60, ...options }]) }] })
  const fixed = project().scenes[0]
  assert.equal(motionAt(fixed, 149).frame, 59)
  for (const options of [{ frames: 151 }, { frames: 6, repeats: 4 }, { speed: 0 }, { size: 300 }, { repeats: 0 }]) {
    assert.equal(projectSchema.safeParse(project(options)).success, false)
  }
})

test('walk and run keep paws behind the belly and plant alternate feet without sliding', async () => {
  const { gaitAt } = await load('video/otter/Limbs.tsx')
  for (const pose of ['walk', 'run']) {
    const running = pose === 'run'
    const step = running ? 6 : 10
    const action = resolveMotion(scene, { pose })
    const svg = renderToStaticMarkup(createElement(Otter, {
      ...action, frame: 18, durationInFrames: 60, first: false,
    }))
    assert.match(svg, /data-part="moving-feet".*data-part="body"/s)
    for (let t = 0; t < 30; t += step) {
      const start = gaitAt(t, running)
      const mid = gaitAt(t + step / 2, running)
      const end = gaitAt(t + step, running)
      const [planted, raised] = (t / step) % 2 === 0 ? ['right', 'left'] : ['left', 'right']
      assert.equal(start[planted].x, mid[planted].x)
      assert.equal(mid[planted].x, end[planted].x)
      assert.ok(mid[raised].y < mid[planted].y)
      assert.equal(mid[planted].y < start[planted].y, running)
      assert.equal(end.left.y, end.right.y)
    }
    assert.deepEqual(gaitAt(30, running), gaitAt(60, running))
  }
})

test('jump raises both short paws together without changing their length', async () => {
  const { Arms } = await load('video/otter/Limbs.tsx')
  const pawsAt = lift => {
    const svg = renderToStaticMarkup(createElement(Arms, {
      pose: 'jump', time: 15, lift, stride: 0, reach: 0,
    }))
    const paws = [...svg.matchAll(/<path d="([^"]+)" transform="([^"]+)"/g)]
    assert.equal(paws.length, 2)
    assert.equal(paws[0][1], paws[1][1])
    return paws
  }
  const landed = pawsAt(0)
  const peak = pawsAt(1)
  for (const i of [0, 1]) {
    assert.equal(landed[i][1], peak[i][1])
    assert.notEqual(landed[i][2], peak[i][2])
  }
})

test('the dialog preview uses the edited action at its real scene offset without changing the original', async () => {
  const { MotionMonitor } = await load('features/editor/MotionMonitor.tsx')
  const { timeline, motionsOf, withMotions } = await load('project/motion.ts')
  const saved = structuredClone(scene)
  const actions = motionsOf(scene.character)
  actions[1] = { ...actions[1], speed: 1.8, flip: true, position: 'left', size: 125,
    frames: 60, repeats: 2, bubble: '편집 중' }
  const draft = { ...scene, character: withMotions(scene.character, actions) }
  function preview(target, original) {
    const slot = timeline(target.durationInFrames, motionsOf(target.character))[1]
    const markup = renderToStaticMarkup(createElement(MotionMonitor, {
      scene: target, sceneInfo: { index: 2, count: 4, previous: example.scenes[1] },
      slot, invalid: false, original,
    }))
    const clip = motionAt(target, slot.start + Math.floor(slot.length / 2))
    assert.ok(markup.includes(renderToStaticMarkup(createElement(Otter, clip))))
    return markup
  }
  const edited = preview(draft, false)
  assert.match(edited, /왼쪽 · 1.8배 · 125%/)
  assert.match(edited, /편집 중/)
  assert.match(edited, /max="59"/)
  const original = preview(scene, true)
  assert.match(original, /코드 5번째 줄/)
  assert.doesNotMatch(original, /편집 중/)
  assert.deepEqual(scene, saved)
})
