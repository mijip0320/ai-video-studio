import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { bundle } from '@remotion/bundler'
import { renderStill, selectComposition } from '@remotion/renderer'
import { runnerImport } from 'vite'

const { module: model } = await runnerImport('./src/project/model.ts', { configFile: false })
// Chrome Headless Shell timed out while loading the composition on macOS.
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const outDir = await mkdtemp(join(tmpdir(), 'study-note-'))
try {
  const serveUrl = await bundle({ entryPoint: resolve('src/render/index.tsx'), outDir })
  const options = {
    serveUrl,
    chromeMode: 'chrome-for-testing',
    browserExecutable: existsSync(chrome) ? chrome : null,
  }
  const composition = await selectComposition({ ...options, id: 'StudyNote' })
  const { scenes } = composition.props
  const index = scenes.findIndex(scene => scene.id === 'cleanup')
  if (index < 0) throw new Error('예제에서 cleanup 장면을 찾을 수 없습니다.')

  const frame = model.scenePosterFrame(scenes, index)
  const output = resolve('out', `study-note-${frame}.png`)
  await mkdir('out', { recursive: true })
  await renderStill({ ...options, composition, frame, imageFormat: 'png', output })
  console.log(`${composition.width} × ${composition.height}, ${composition.fps} fps, ${composition.durationInFrames}프레임`)
  console.log(`전체 프레임 ${frame} → ${output}`)
} finally {
  await rm(outDir, { recursive: true, force: true })
}
