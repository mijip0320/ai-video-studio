import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdir, mkdtemp, realpath, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFolderPicker } from '../scripts/export-folder.mjs'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { runnerImport } from 'vite'
import { prepareRender } from '../scripts/render-project.mjs'
import { createExportApi } from '../scripts/render-server.mjs'

const load = async path => (await runnerImport(path, { configFile: false })).module
const model = await load('./src/project/model.ts')
const { example } = await load('./src/project/example.ts')

test('rendering uses a validated copy and calculates totals per format', () => {
  const project = structuredClone(example)
  const plan = prepareRender({ kind: 'video', project }, model)
  project.scenes[0].durationInFrames = 80
  assert.equal(plan.scenes[0].durationInFrames, 120)
  assert.equal(plan.total, 510)
  const posters = prepareRender({ kind: 'posters', project }, model)
  assert.equal(posters.total, 4)
  assert.deepEqual(posters.frames, [45, 125, 245, 395])
  for (const frame of [0, 469]) {
    assert.equal(prepareRender({ kind: 'still', project, frame }, model).total, 1)
  }
  for (const frame of [-1, 470, 1.5, '10', undefined]) {
    assert.throws(() => prepareRender({ kind: 'still', project, frame }, model), /프레임/)
  }
  assert.throws(() => prepareRender({ kind: 'video', project: {} }, model), /프로젝트/)
})

function requestsFor(api) {
  async function request(method, suffix = '', origin = 'http://localhost', body = { kind: 'video', project: example }) {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = method
    req.url = '/api/exports' + suffix
    req.socket = { remoteAddress: '127.0.0.1' }
    req.headers = { host: 'localhost', origin, 'content-type': 'application/json' }
    const res = Object.assign(new EventEmitter(), {
      events: [],
      setHeader() {},
      writeHead(status) { this.status = status },
      write(data) { this.events.push(JSON.parse(data.slice(6))) },
      end(data) {
        if (data) this.body = JSON.parse(data)
        this.ended = true
        this.emit('close')
      },
    })
    await api.middleware(req, res)
    return res
  }
  return request
}

test('failed jobs finish the event stream and a retry waits for publication before reporting 100%', async t => {
  const attempts = []
  const api = createExportApi(model, (plan, report) => {
    const pending = Promise.withResolvers()
    attempts.push({ report, ...pending })
    return pending.promise
  })
  t.mock.method(console, 'error', () => {})
  const request = requestsFor(api)
  assert.equal((await request('POST', '', 'https://example.com')).status, 403)
  const first = await request('POST')
  const failed = await request('GET', '/' + first.body.id + '/events')
  attempts[0].reject(new Error('test error'))
  await attempts[0].promise.catch(() => {})
  assert.equal(failed.events.at(-1).stage, 'failed')
  assert.equal(failed.ended, true)
  const second = await request('POST')
  assert.equal(second.status, 202)
  const next = await request('GET', '/' + second.body.id + '/events')
  const retry = attempts[1]
  retry.report({ stage: 'rendering', completed: 306, progress: 0.42 })
  retry.report({ stage: 'encoding', completed: 510, progress: 0.7 })
  retry.report({ stage: 'saving', completed: 510, progress: 1 })
  retry.resolve('/out/study-note-2.mp4')
  await retry.promise
  assert.deepEqual(next.events.map(e => [e.stage, e.percent, e.completed]), [
    ['preparing', 0, 0], ['rendering', 42, 306], ['encoding', 70, 510],
    ['saving', 99, 510], ['done', 100, 510],
  ])
  assert.equal(next.events.at(-1).filename, 'study-note-2.mp4')
  assert.equal(next.ended, true)
})

test('only the folder chosen locally can direct an export, and cancelling keeps the prior selection', async t => {
  const base = await mkdtemp(join(tmpdir(), 'export-picker-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const path = join(base, '내 영상')
  await mkdir(path)
  const selections = [path, null]
  const picker = createFolderPicker(async () => selections.shift())
  const plans = []
  const request = requestsFor(createExportApi(model, async plan => {
    plans.push(plan)
    return join(plan.directory ?? 'out', plan.filename)
  }, picker))
  const pick = () => request('POST', '/folder')
  const start = folderId => request('POST', '', 'http://localhost', { project: example, kind: 'video', folderId })
  assert.equal((await request('POST', '/folder', 'https://example.com')).status, 403)
  const { folder } = (await pick()).body
  assert.equal(folder.path, await realpath(path))
  assert.equal((await pick()).body.folder, null)
  assert.equal((await start(path)).status, 400)
  assert.equal((await start(folder.id)).status, 202)
  assert.equal(plans[0].directory, folder.path)
  await rename(path, join(base, 'moved'))
  assert.equal((await start(folder.id)).status, 400)
  await mkdir(path)
  assert.equal((await start(folder.id)).status, 400)
  assert.equal((await start(undefined)).status, 202)
  assert.equal(plans.length, 2)
  assert.equal(plans[1].directory, undefined)
})
