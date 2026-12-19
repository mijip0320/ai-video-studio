import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runnerImport } from 'vite'

const load = async path => (await runnerImport(path, { configFile: false })).module
const { example } = await load('./src/project/example.ts')
const { projectSchema, scenePosterFrame, sceneStart } = await load('./src/project/model.ts')
const { scenes } = projectSchema.parse(example)

test('the example has four posters on the 510-frame timeline', () => {
  assert.equal(sceneStart(scenes, scenes.length), 510)
  assert.deepEqual(scenes.map((_, i) => scenePosterFrame(scenes, i)), [45, 165, 285, 435])
})

test('posters follow their scenes after reordering and changing durations', () => {
  const [notice, cause, cleanup, order] = scenes
  const edited = projectSchema.parse({
    ...example,
    scenes: [
      { ...order, durationInFrames: 81 },
      { ...cleanup, durationInFrames: 90, posterFrame: 0 },
      { ...notice, posterFrame: 119 },
      cause,
    ],
  })
  const posters = edited.scenes.map((scene, i) => [scene.id, scenePosterFrame(edited.scenes, i)])
  assert.deepEqual(posters, [
    ['order', 45],
    ['cleanup', 81],
    ['notice', 290],
    ['cause', 336],
  ])
})
