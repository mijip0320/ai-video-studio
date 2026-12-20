import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { PlayerRef } from '@remotion/player'
import { FPS, HEIGHT, WIDTH, sceneStart, type Project } from '../../project/model'
import './export.css'

const formats = {
  video: ['MP4 영상', 'mp4'],
  still: ['현재 화면 PNG', 'png'],
  posters: ['전체 장면 PNG', 'zip'],
} as const
type Kind = keyof typeof formats
const stages = {
  preparing: '내보내기 준비 중',
  rendering: '렌더링 중',
  encoding: '영상 인코딩 중',
  saving: '파일 저장 중',
  cancelling: '취소 중',
  cancelled: '내보내기 취소됨',
  failed: '내보내기 실패',
  done: '내보내기 완료',
}
type Job = {
  id: string
  stage: keyof typeof stages
  filename: string
  directory: string
  total: number
  completed: number
  percent: number
  error?: string
}
type Folder = { id: string; path: string }
type Request = { project: Project; kind: Kind; frame?: number; name?: string; folderId?: string }
const terminal = (job: Job) => ['done', 'cancelled', 'failed'].includes(job.stage)
const endpoint = '/api/exports'

export function ExportMenu({ project, player }: {
  project: Project
  player: RefObject<PlayerRef | null>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [kind, setKind] = useState<Kind>('video')
  const [frame, setFrame] = useState(0)
  const [name, setName] = useState('')
  const [folder, setFolder] = useState<Folder | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [job, setJob] = useState<Job | null>(null)
  const [snapshot, setSnapshot] = useState<Request | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [connection, setConnection] = useState('')
  const id = job && !terminal(job) ? job.id : null

  useEffect(() => {
    if (!id) return
    const stream = new EventSource(`${endpoint}/${id}/events`)
    stream.onmessage = event => {
      const state: Job = JSON.parse(event.data)
      setJob(state)
      setConnection('')
      if (terminal(state)) stream.close()
    }
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) {
        setConnection('')
        setJob(current => current && !terminal(current)
          ? { ...current, stage: 'failed', error: '작업을 찾을 수 없습니다. 저장 폴더를 확인해 주세요.' }
          : current)
      } else {
        setConnection('진행 상황에 다시 연결하는 중입니다.')
      }
    }
    return () => stream.close()
  }, [id])

  function open() {
    player.current?.pause()
    setFrame(player.current?.getCurrentFrame() ?? 0)
    setError('')
    dialog.current?.showModal()
    if (body.current) body.current.scrollTop = 0
  }

  async function chooseFolder() {
    setChoosing(true)
    setError('')
    try {
      const response = await fetch(`${endpoint}/folder`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      })
      const result = await response.json()
      if (!response.ok) setError(result.error || '폴더를 선택할 수 없습니다.')
      else if (result.folder) setFolder(result.folder)
    } catch {
      setError('폴더 선택 창을 열 수 없습니다. 로컬 서버를 확인해 주세요.')
    } finally {
      setChoosing(false)
    }
  }

  async function start(request: Request) {
    setSubmitting(true)
    setError('')
    setConnection('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error || '요청을 확인해 주세요.')
        return
      }
      setSnapshot(request)
      setJob(result)
      setCollapsed(false)
      dialog.current?.close()
    } catch {
      setError('서버에 연결할 수 없습니다. pnpm dev 실행 여부를 확인해 주세요.')
    } finally {
      setSubmitting(false)
    }
  }

  async function cancel() {
    setError('')
    try {
      const response = await fetch(`${endpoint}/${id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error()
    } catch {
      setError('취소 요청을 전달하지 못했습니다. 다시 시도해 주세요.')
    }
  }

  const descriptions = {
    video: `전체 ${(sceneStart(project.scenes, project.scenes.length) / FPS).toFixed(1)}초 · H.264 · ${FPS} fps`,
    still: `프레임 ${frame} · 현재 보이는 화면 한 장`,
    posters: `대표 이미지 ${project.scenes.length}장 · ZIP 파일`,
  }
  const placeholder = { video: 'study-note', still: `study-note-${frame}`, posters: 'study-note-posters' }
  const ready = job?.stage === 'done'
  const busy = job && !terminal(job)
  return (
    <>
      <button className="primary export-trigger" onClick={() => job ? setCollapsed(!collapsed) : open()}
        aria-haspopup={job ? undefined : 'dialog'} aria-expanded={job ? !collapsed : undefined}>
        <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none"
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 13V2m-4 4 4-4 4 4M3 11v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>
        </svg>
        {busy ? `내보내기 ${job.percent}%` : job ? stages[job.stage] : '내보내기'}
      </button>
      {createPortal(
        <dialog ref={dialog} className="export-dialog" aria-labelledby="export-title"
          onCancel={e => { if (choosing || submitting) e.preventDefault() }}>
          <form onSubmit={e => {
            e.preventDefault()
            if (choosing || submitting) return
            void start({
              project, kind, name: name.trim() || undefined, folderId: folder?.id,
              frame: kind === 'still' ? frame : undefined,
            })
          }}>
            <header>
              <div className="export-row">
                <h2 id="export-title">내보내기</h2>
                <button type="button" className="export-close" aria-label="닫기" disabled={choosing || submitting}
                  onClick={() => dialog.current?.close()}>×</button>
              </div>
              <p>{project.title || '제목 없는 프로젝트'} · {WIDTH} × {HEIGHT}</p>
            </header>
            <div className="export-body" ref={body}>
              <div className="export-options">
                {(Object.keys(formats) as Kind[]).map(key => (
                  <label key={key}>
                    <input type="radio" name="format" checked={key === kind} onChange={() => setKind(key)} />
                    <span><strong>{formats[key][0]}</strong><small>{descriptions[key]}</small></span>
                    <b>{formats[key][1].toUpperCase()}</b>
                  </label>
                ))}
              </div>
              <label className="export-name">파일 이름
                <span>
                  <input value={name} placeholder={placeholder[kind]} onChange={e => setName(e.target.value)} />
                  .{formats[kind][1]}
                </span>
              </label>
              <div className="export-folder">
                <div className="export-row">
                  <strong>저장 위치</strong>
                  {folder && <button type="button" className="folder-reset" disabled={choosing || submitting}
                    onClick={() => { setFolder(null); setError('') }}>기본 위치로 변경</button>}
                </div>
                <div className="export-row">
                  <span aria-live="polite" dir="ltr">{folder?.path ?? '프로젝트 폴더 / out'}</span>
                  <button type="button" onClick={chooseFolder} disabled={choosing || submitting}>
                    {choosing ? '선택 중…' : '폴더 선택'}
                  </button>
                </div>
              </div>
              <p>같은 이름의 파일이 있으면 번호를 붙여 저장합니다.</p>
            </div>
            <footer>
              {error && <p role="alert">{error}</p>}
              <button className="export-action" disabled={choosing || submitting}>{submitting ? '요청 중…' : '내보내기 시작'}</button>
            </footer>
          </form>
        </dialog>, document.body)}
      {job && snapshot && !collapsed && createPortal(
        <aside className="export-status" aria-label="내보내기 진행 상황">
          <div className="export-row">
            <h2 role="status">{stages[job.stage]}</h2>
            <button className="export-close" aria-label={busy ? '진행 상황 접기' : '닫기'}
              onClick={() => {
                if (busy) setCollapsed(true)
                else { setJob(null); setSnapshot(null) }
              }}>{busy ? '−' : '×'}</button>
          </div>
          <p>{job.filename}</p>
          {(busy || ready) && <>
            <div className="export-row counts">
              <span>{job.completed} / {job.total} {snapshot.kind === 'video' ? '프레임' : '장'}</span>
              <strong>{job.percent}%</strong>
            </div>
            <progress aria-label="전체 내보내기 진행률" max={100}
              value={job.stage === 'preparing' ? undefined : job.percent} />
          </>}
          {busy && <p>{connection || (snapshot.kind === 'video'
            ? '전체 진행률에는 인코딩이 포함됩니다. 이후 편집은 다음 출력에 반영됩니다.'
            : '시작할 때의 편집 내용으로 이미지를 만듭니다.')}</p>}
          {ready && <p>저장 위치 · {job.directory === 'out' ? '프로젝트 폴더 / out' : job.directory}</p>}
          {(job.error || error) && <p role="alert">{error || job.error}</p>}
          <div className="export-row export-buttons">
            {busy ? <button disabled={['saving', 'cancelling'].includes(job.stage)} onClick={cancel}>취소</button> : <>
              <button disabled={submitting} onClick={() => { setJob(null); open() }}>새로 내보내기</button>
              {ready
                ? <a className="export-action" href={`${endpoint}/${job.id}/file`} download={job.filename}>다운로드</a>
                : <button className="export-action" disabled={submitting} onClick={() => start(snapshot)}>다시 시도</button>}
            </>}
          </div>
        </aside>, document.body)}
    </>
  )
}
