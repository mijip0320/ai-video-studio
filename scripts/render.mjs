import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { runnerImport } from 'vite'
import { prepareRender, renderProject } from './render-project.mjs'

const load = async path => (await runnerImport(path, { configFile: false })).module

async function main() {
  const [kind, ...args] = process.argv.slice(2)
  const { values } = parseArgs({
    args,
    options: { project: { type: 'string' }, frame: { type: 'string' }, name: { type: 'string' } },
  })
  const model = await load('./src/project/model.ts')
  let project
  let frame = values.frame
  if (values.project !== undefined) {
    const { readProject } = await load('./src/project/files.ts')
    project = await readProject(new File([await readFile(values.project)], values.project))
  } else {
    project = (await load('./src/project/example.ts')).example
    if (kind === 'still' && frame === undefined) {
      const index = project.scenes.findIndex(s => s.id === 'cleanup')
      frame = String(model.scenePosterFrame(project.scenes, index))
    }
  }
  if (frame !== undefined && /^\d+$/.test(frame)) frame = Number(frame)
  const plan = prepareRender({ project, kind, frame, name: values.name }, model)
  const { WIDTH, HEIGHT, FPS, sceneStart } = model
  console.log(`${WIDTH} × ${HEIGHT}, ${FPS} fps, ${sceneStart(plan.scenes, plan.scenes.length)}프레임`)
  let last = 0
  const output = await renderProject(plan, ({ progress, completed, stage }) => {
    if (stage === 'saving') return
    if (kind === 'video') {
      const percent = Math.floor(progress * 10) * 10
      if (percent > last) console.log(`MP4 렌더링 ${percent}%`)
      last = percent
    } else if (completed) {
      console.log(`전체 프레임 ${frame ?? plan.frames[completed - 1]} PNG 완료`)
    }
  })
  console.log(`저장 완료 → ${output}`)
}

main().catch(error => {
  console.error('내보내기 실패', error.message)
  process.exitCode = 1
})
