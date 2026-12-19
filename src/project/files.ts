import { projectSchema, type Project } from './model'

export async function readProject(file: File): Promise<Project> {
  if (file.size > 4 * 1024 * 1024)
    throw new Error('4MB 이하의 프로젝트를 열어 주세요.')
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('JSON 파일을 읽을 수 없습니다.')
  }
  const result = projectSchema.safeParse(data)
  if (!result.success)
    throw new Error('AI Video Studio 프로젝트 v1 형식과 장면 데이터를 확인해 주세요.')
  return result.data
}

export function saveProject(project: Project) {
  const file = new Blob([JSON.stringify(project, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = (project.title.trim() || 'AI Video Studio 프로젝트') + '.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
