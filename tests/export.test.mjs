import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { exportName, writePosters, writeUnique } from '../scripts/export-files.mjs'

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'export-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

test('export names support Korean, matching extensions and safe defaults', () => {
  assert.equal(exportName('video'), 'study-note.mp4')
  assert.equal(exportName('still', undefined, 0), 'study-note-0.png')
  assert.equal(exportName('posters'), 'study-note-posters.zip')
  assert.equal(exportName('still', '장면 1.PNG', 45), '장면 1.png')
  for (const name of ['../bad', 'a/b', 'a\\b', '.png', ' ', '가'.repeat(100)]) {
    assert.throws(() => exportName('still', name, 45), /파일 이름/)
  }
})

test('concurrent exports preserve the original and each other', async t => {
  const dir = await workspace(t)
  const save = text => writeUnique(dir, 'video.mp4', file => writeFile(file, text))
  const first = await save('original')
  const files = await Promise.all([save('second'), save('third')])
  assert.deepEqual(files.map(file => basename(file)).sort(), ['video-2.mp4', 'video-3.mp4'])
  assert.deepEqual(await Promise.all([first, ...files].map(file => readFile(file, 'utf8'))),
    ['original', 'second', 'third'])
  assert.equal((await readdir(dir)).length, 3)
})

test('a failed poster render leaves no partial ZIP or temporary files', async t => {
  const dir = await workspace(t)
  await assert.rejects(writeUnique(dir, 'posters.zip', file =>
    writePosters(file, [45, 85], async frame => {
      if (frame === 85) throw new Error('render failed')
      return Buffer.from('first')
    })), /render failed/)
  assert.deepEqual(await readdir(dir), [])
})

test('ZIP stores numbered PNGs in scene order with the exact frame contents', async t => {
  const dir = await workspace(t)
  const frames = [45, 85, 225, 310]
  const file = await writeUnique(dir, 'posters.zip', path =>
    writePosters(path, frames, async frame => Buffer.from(String(frame))))
  const unzip = (...args) => execFileSync('unzip', args, { encoding: 'utf8' })
  const names = unzip('-Z1', file).trim().split('\n')
  assert.deepEqual(names, ['scene-01.png', 'scene-02.png', 'scene-03.png', 'scene-04.png'])
  assert.deepEqual(names.map(name => Number(unzip('-p', file, name))), frames)
})
