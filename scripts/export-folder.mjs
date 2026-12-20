import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { access, realpath, stat } from 'node:fs/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const picker = `
  activate
  try
    set destination to choose folder with prompt "AI Video Studio — 내보낼 폴더를 선택하세요"
    return POSIX path of destination
  on error number -128
    return ""
  end try
`

async function chooseMacFolder() {
  if (process.platform !== 'darwin') throw new Error('폴더 선택은 macOS에서 지원합니다.')
  try {
    const { stdout } = await run('/usr/bin/osascript', ['-e', picker])
    return stdout.replace(/\n$/, '') || null
  } catch {
    throw new Error('폴더 선택 창을 열지 못했습니다. macOS 권한을 확인해 주세요.')
  }
}

async function inspectFolder(path) {
  try {
    const info = await stat(path, { bigint: true })
    if (!info.isDirectory()) throw new Error()
    await access(path, constants.W_OK | constants.X_OK)
    return { path, dev: info.dev, ino: info.ino }
  } catch {
    throw new Error('저장 폴더에 쓸 수 없습니다. 위치와 접근 권한을 확인해 주세요.')
  }
}

// A request may refer only to directories selected in the native dialog on this server.
export function createFolderPicker(choose = chooseMacFolder) {
  const folders = new Map()
  let choosing = false
  return {
    async pick() {
      if (choosing) throw new Error('이미 열려 있는 폴더 선택 창을 확인해 주세요.')
      choosing = true
      try {
        const selected = await choose()
        if (!selected) return null
        const path = await realpath(selected)
        const folder = await inspectFolder(path)
        const id = randomUUID()
        folders.set(id, folder)
        return { id, path }
      } finally {
        choosing = false
      }
    },
    async resolve(id) {
      const folder = folders.get(id)
      if (!folder) throw new Error('저장 위치가 만료되었습니다. 폴더를 다시 선택해 주세요.')
      const current = await inspectFolder(folder.path)
      if (current.dev !== folder.dev || current.ino !== folder.ino) {
        throw new Error('저장 위치가 변경되었습니다. 폴더를 다시 선택해 주세요.')
      }
      return current.path
    },
  }
}
