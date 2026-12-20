// Run with pnpm dev --host 127.0.0.1 on port 5173. Exercises real Chrome and Remotion.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runnerImport } from 'vite'

const { module: { example } } = await runnerImport('./src/project/example.ts', { configFile: false })
const api = 'http://127.0.0.1:5173/api/exports'
const headers = { 'Content-Type': 'application/json', Origin: new URL(api).origin }
async function start(request) {
  return fetch(api, { method: 'POST', headers, body: JSON.stringify(request) })
}

async function verify(kind, cancel = false) {
  const request = { project: example, kind, frame: kind === 'still' ? 285 : undefined, name: '내보내기 검증' }
  const response = await start(request)
  const job = await response.json()
  assert.equal(response.status, 202, JSON.stringify(job))
  const url = api + '/' + job.id
  const events = await fetch(url + '/events', { headers, signal: AbortSignal.timeout(240000) })
  assert.equal(events.status, 200)
  assert.equal((await start(request)).status, 409)
  let buffer = ''
  let previous
  let cancelled = false
  let count = 0
  for await (const part of events.body.pipeThrough(new TextDecoderStream())) {
    buffer += part
    const messages = buffer.split('\n\n')
    buffer = messages.pop()
    for (const message of messages) {
      const event = JSON.parse(message.slice(6))
      if (event.stage !== previous?.stage || event.percent >= (previous?.percent ?? 0) + 10) {
        console.log(kind, event.stage, event.percent + '%', event.completed, '/', event.total, event.error ?? '')
      }
      assert.ok(event.percent >= 0 && event.percent <= 100)
      assert.equal(event.percent === 100, event.stage === 'done')
      assert.ok(event.completed >= (previous?.completed ?? 0) && event.completed <= event.total)
      if (event.completed > 0 && event.completed < event.total) count++
      if (cancel && !cancelled && event.completed > 0) {
        cancelled = true
        assert.equal((await fetch(url, { method: 'DELETE', headers })).status, 200)
      }
      previous = event
    }
  }
  assert.equal(previous.stage, cancel ? 'cancelled' : 'done', JSON.stringify(previous))
  if (kind !== 'still') assert.ok(count > 0)
  const file = await fetch(url + '/file')
  if (cancel) return assert.equal(file.status, 404)
  assert.equal(file.status, 200)
  assert.match(file.headers.get('Content-Disposition'), /attachment/)
  const data = Buffer.from(await file.arrayBuffer())
  assert.deepEqual(data, await readFile('out/' + previous.filename))
  console.log(previous.filename, data.length, 'bytes downloaded')
}

assert.equal((await start({ project: {}, kind: 'video' })).status, 400)
assert.equal((await start({ project: example, kind: 'still', frame: 510 })).status, 400)
await verify('video', true)
await verify('still')
await verify('posters')
await verify('video')
