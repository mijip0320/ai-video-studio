import { constants, createWriteStream } from 'node:fs'
import { copyFile, link, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { makeZip } from 'client-zip'

export function exportName(kind, name, frame) {
  const extension = { video: '.mp4', still: '.png', posters: '.zip' }[kind]
  const suffix = kind === 'still' ? `-${frame}` : kind === 'posters' ? '-posters' : ''
  let stem = name === undefined ? 'study-note' + suffix : name.trim()
  if (stem.toLowerCase().endsWith(extension)) stem = stem.slice(0, -extension.length).trim()
  if (!stem || /^[.]/.test(stem) || /[\\/:*?"<>|\x00-\x1f]/.test(stem) || Buffer.byteLength(stem) > 220) {
    throw new Error('경로 없이 유효한 파일 이름을 입력해 주세요. (최대 220바이트)')
  }
  return stem + extension
}

async function publish(file, output) {
  try {
    await link(file, output)
  } catch (error) {
    // External drives and cloud folders may not support hard links.
    if (!['ENOTSUP', 'EPERM', 'EXDEV', 'ENOSYS', 'EOPNOTSUPP'].includes(error.code)) throw error
    await copyFile(file, output, constants.COPYFILE_EXCL)
  }
}

// Both publication methods reject existing names, including concurrent exports.
export async function writeUnique(directory, filename, render) {
  const temp = await mkdtemp(join(directory, '.render-'))
  try {
    const file = join(temp, filename)
    await render(file)
    const dot = filename.lastIndexOf('.')
    for (let n = 1; ; n++) {
      const next = n === 1 ? filename : `${filename.slice(0, dot)}-${n}${filename.slice(dot)}`
      const output = join(directory, next)
      try {
        await publish(file, output)
        return output
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
      }
    }
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

export async function writePosters(output, frames, renderPng) {
  async function* entries() {
    for (const [index, frame] of frames.entries()) {
      const name = `scene-${String(index + 1).padStart(2, '0')}.png`
      yield { name, input: await renderPng(frame) }
    }
  }
  await pipeline(makeZip(entries()), createWriteStream(output, { flags: 'wx' }))
}
