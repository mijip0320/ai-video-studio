import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { bundle } from '@remotion/bundler'
import { makeCancelSignal, openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { exportName, writePosters, writeUnique } from './export-files.mjs'

export function prepareRender({ project, kind, frame, name }, model) {
  const result = model.projectSchema.safeParse(project)
  if (!result.success) throw new Error('프로젝트 형식과 장면 데이터를 확인해 주세요.')
  if (!['video', 'still', 'posters'].includes(kind)) throw new Error('출력 형식을 확인해 주세요.')
  if (name !== undefined && typeof name !== 'string') throw new Error('파일 이름을 확인해 주세요.')
  const { scenes } = result.data
  const duration = model.sceneStart(scenes, scenes.length)
  if (kind === 'still') {
    if (!Number.isInteger(frame) || frame < 0 || frame >= duration) {
      throw new Error(`전체 프레임 번호를 확인해 주세요. (0~${duration - 1})`)
    }
  } else if (frame !== undefined) {
    throw new Error('--frame은 render:still에서만 사용할 수 있습니다.')
  }
  const frames = scenes.map((_, i) => model.scenePosterFrame(scenes, i))
  const total = kind === 'video' ? duration : kind === 'still' ? 1 : frames.length
  return { scenes, kind, frame, frames, total, filename: exportName(kind, name, frame) }
}

export async function renderProject(plan, report, signal = new AbortController().signal) {
  const { scenes, kind, frame, frames, total, filename } = plan
  const directory = plan.directory ?? resolve('out')
  if (!plan.directory) await mkdir(directory, { recursive: true })
  const outDir = await mkdtemp(join(tmpdir(), 'study-note-'))
  // Use a fresh Remotion signal per operation so completed stills do not retain callbacks.
  async function run(operation) {
    signal.throwIfAborted()
    const { cancelSignal, cancel } = makeCancelSignal()
    signal.addEventListener('abort', cancel)
    try {
      return await operation(cancelSignal)
    } finally {
      signal.removeEventListener('abort', cancel)
    }
  }
  let browser
  try {
    const serveUrl = await bundle({ entryPoint: resolve('src/render/index.tsx'), outDir })
    signal.throwIfAborted()
    const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    const chromeOptions = {
      chromeMode: 'chrome-for-testing',
      browserExecutable: existsSync(chrome) ? chrome : null,
    }
    browser = await openBrowser('chrome', chromeOptions)
    const options = { ...chromeOptions, serveUrl, puppeteerInstance: browser, inputProps: { scenes } }
    const composition = await run(cancelSignal => selectComposition({ ...options, id: 'StudyNote', cancelSignal }))
    let completed = 0
    async function renderPng(frame) {
      const { buffer } = await run(cancelSignal =>
        renderStill({ ...options, composition, frame, imageFormat: 'png', cancelSignal }))
      completed++
      report({ stage: 'rendering', completed, progress: completed / total })
      return buffer
    }
    return await writeUnique(directory, filename, async file => {
      signal.throwIfAborted()
      report({ stage: 'rendering', completed: 0, progress: 0 })
      if (kind === 'video') {
        await run(cancelSignal => renderMedia({
          ...options, composition, codec: 'h264', outputLocation: file, cancelSignal,
          // Cancelling while Remotion pipes frames into FFmpeg can terminate Node with EPIPE.
          disallowParallelEncoding: true,
          onProgress: ({ progress, renderedFrames }) => {
            report({
              stage: renderedFrames >= total ? 'encoding' : 'rendering',
              completed: renderedFrames,
              progress,
            })
          },
        }))
      } else if (kind === 'posters') {
        await writePosters(file, frames, renderPng)
      } else {
        await writeFile(file, await renderPng(frame))
      }
      // No cancellation after this point: writeUnique is publishing the finished file.
      signal.throwIfAborted()
      report({ stage: 'saving', completed: total, progress: 1 })
    })
  } finally {
    await Promise.all([browser?.close({ silent: true }), rm(outDir, { recursive: true, force: true })])
  }
}
