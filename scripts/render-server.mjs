import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { prepareRender, renderProject } from './render-project.mjs'
import { createFolderPicker } from './export-folder.mjs'

const finished = stage => ['done', 'failed', 'cancelled'].includes(stage)
const mime = { video: 'video/mp4', still: 'image/png', posters: 'application/zip' }

async function readRequest(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new Error('JSON 형식으로 요청해 주세요.')
  }
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 4 * 1024 * 1024) throw new Error('4MB 이하의 프로젝트만 내보낼 수 있습니다.')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    throw new Error('프로젝트 JSON을 읽을 수 없습니다.')
  }
}

export function createExportApi(model, render = renderProject, folders = createFolderPicker()) {
  const jobs = new Map()
  let active

  function start(plan) {
    const id = randomUUID()
    const controller = new AbortController()
    const listeners = new Set()
    const job = {
      controller, listeners,
      state: {
        id, stage: 'preparing', total: plan.total, completed: 0, percent: 0,
        filename: plan.filename, directory: plan.directory ?? 'out',
      },
    }
    jobs.set(id, job)
    active = job
    function update(patch) {
      Object.assign(job.state, patch)
      for (const notify of listeners) notify()
    }
    job.cancel = () => {
      if (finished(job.state.stage) || job.state.stage === 'saving' || controller.signal.aborted) return
      update({ stage: 'cancelling' })
      controller.abort()
    }
    async function execute() {
      try {
        const output = await render(plan, ({ stage, completed, progress }) => {
          if (controller.signal.aborted) return
          // Remotion rounds progress before final muxing and file publication.
          const percent = Math.min(99, Math.round(progress * 100))
          update({ stage, completed, percent })
        }, controller.signal)
        job.output = output
        job.kind = plan.kind
        update({ stage: 'done', completed: plan.total, percent: 100, filename: basename(output) })
      } catch (error) {
        if (controller.signal.aborted) {
          update({ stage: 'cancelled' })
        } else {
          console.error('내보내기 실패', error)
          update({ stage: 'failed', error: error.message || '파일을 만들지 못했습니다.' })
        }
      } finally {
        active = undefined
        // Expire only the download reference, never the saved file.
        setTimeout(() => jobs.delete(id), 24 * 60 * 60 * 1000).unref()
      }
    }
    void execute()
    return job.state
  }

  async function middleware(req, res, next) {
    const path = req.url.split('?')[0]
    if (path !== '/api/exports' && !path.startsWith('/api/exports/')) return next()
    res.setHeader('Cache-Control', 'no-store')
    function json(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    const { host, origin } = req.headers
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    if (!local || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
        (origin && origin !== `http://${host}` && origin !== `https://${host}`)) {
      return json(403, { error: '이 컴퓨터에서 편집기를 열어 주세요.' })
    }
    if (req.method === 'POST' && path === '/api/exports/folder') {
      if (!origin) return json(403, { error: '편집기에서 폴더를 선택해 주세요.' })
      try {
        await readRequest(req)
        return json(200, { folder: await folders.pick() })
      } catch (error) {
        return json(400, { error: error.message })
      }
    }
    if (req.method === 'POST' && path === '/api/exports') {
      try {
        const body = await readRequest(req)
        const plan = prepareRender(body ?? {}, model)
        if (body.folderId !== undefined) plan.directory = await folders.resolve(body.folderId)
        if (active) return json(409, { error: '이미 내보내는 중입니다. 완료 후 다시 시도해 주세요.' })
        return json(202, start(plan))
      } catch (error) {
        return json(400, { error: error.message })
      }
    }
    const match = path.match(/^\/api\/exports\/([a-f0-9-]+)(?:\/(events|file))?$/)
    const job = match && jobs.get(match[1])
    if (!job) return json(404, { error: '내보내기 기록이 만료되었습니다. 저장 폴더를 확인해 주세요.' })
    if (req.method === 'DELETE' && !match[2]) {
      job.cancel()
      return json(200, job.state)
    }
    if (req.method === 'GET' && match[2] === 'events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
      const notify = () => {
        res.write(`data: ${JSON.stringify(job.state)}\n\n`)
        if (finished(job.state.stage)) res.end()
      }
      job.listeners.add(notify)
      res.on('close', () => job.listeners.delete(notify))
      notify()
      return
    }
    if (req.method === 'GET' && match[2] === 'file' && job.output) {
      const info = await stat(job.output).catch(() => null)
      if (!info?.isFile()) return json(404, { error: '저장된 파일을 찾을 수 없습니다.' })
      res.writeHead(200, {
        'Content-Type': mime[job.kind],
        'Content-Length': info.size,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(job.state.filename).replaceAll("'", '%27')}`,
      })
      const stream = createReadStream(job.output)
      res.on('close', () => stream.destroy())
      stream.on('error', () => res.destroy()).pipe(res)
      return
    }
    return json(404, { error: '요청한 결과를 찾을 수 없습니다.' })
  }
  return { middleware, close: () => active?.cancel() }
}

export function exportPlugin(model) {
  function install(server) {
    const api = createExportApi(model)
    server.middlewares.use(api.middleware)
    server.httpServer?.once('close', api.close)
  }
  return { name: 'local-export', configureServer: install, configurePreviewServer: install }
}
