import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Player, Thumbnail, type PlayerRef } from '@remotion/player'
import { example } from '../../project/example'
import { readProject, saveProject } from '../../project/files'
import {
  FPS,
  HEIGHT,
  WIDTH,
  layoutNames,
  scenePosterFrame,
  sceneStart,
  type Project,
  type Scene,
} from '../../project/model'
import { SceneFrame, StudyNote } from '../../video/StudyNote'
import { Inspector } from './Inspector'
import { ExportMenu } from './ExportMenu'

const ordinal = (index: number) => String(index + 1).padStart(2, '0')

export function Editor() {
  const [project, setProject] = useState<Project>(example)
  const [activeId, setActiveId] = useState(example.scenes[0].id)
  const [message, setMessage] = useState('')
  const [jump, setJump] = useState<{ frame: number } | null>(null)
  const player = useRef<PlayerRef>(null)
  const frameNumber = useRef<HTMLElement>(null)
  const selectedCard = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const { scenes } = project
  const index = Math.max(
    0,
    scenes.findIndex((s) => s.id === activeId),
  )
  const scene = scenes[index]
  const total = sceneStart(scenes, scenes.length)

  useLayoutEffect(() => {
    // Follow playback inside the storyboard without moving the page or the player.
    const card = selectedCard.current
    const list = card?.parentElement
    if (!card || !list) return
    const item = card.getBoundingClientRect()
    const bounds = list.getBoundingClientRect()
    const left = item.left - bounds.left
    const top = item.top - bounds.top
    list.scrollBy({
      left: left < 0 ? left : Math.max(0, left + item.width - list.clientWidth),
      top: top < 0 ? top : Math.max(0, top + item.height - list.clientHeight),
    })
  }, [scene.id, index])

  useLayoutEffect(() => {
    if (jump) {
      player.current?.pause()
      player.current?.seekTo(jump.frame)
    }
  }, [jump])

  useEffect(() => {
    const p = player.current
    if (!p) return
    // Keep the export frame in sync without re-rendering all thumbnails during playback.
    const showFrame = (frame: number) => {
      if (frameNumber.current) frameNumber.current.textContent = String(frame)
    }
    showFrame(p.getCurrentFrame())
    const follow = ({ detail }: { detail: { frame: number } }) => {
      showFrame(detail.frame)
      let end = 0
      const current = scenes.find((s) => {
        end += s.durationInFrames
        return detail.frame < end
      })
      if (current) setActiveId(current.id)
    }
    p.addEventListener('frameupdate', follow)
    return () => p.removeEventListener('frameupdate', follow)
  }, [scenes])

  function select(list: Scene[], next: number) {
    setActiveId(list[next].id)
    setJump({ frame: scenePosterFrame(list, next) })
  }
  function update(patch: Partial<Scene>) {
    const list = scenes.map((s) => (s.id === scene.id ? { ...s, ...patch } : s))
    setProject({ ...project, scenes: list })
    if (patch.durationInFrames !== undefined) select(list, index)
    setMessage('')
  }
  function move(offset: number) {
    const list = [...scenes]
    const next = index + offset
    ;[list[index], list[next]] = [list[next], list[index]]
    setProject({ ...project, scenes: list })
    select(list, next)
    setMessage('')
  }
  async function open(file?: File) {
    if (!file) return
    try {
      const loaded = await readProject(file)
      setProject(loaded)
      select(loaded.scenes, 0)
      setMessage('프로젝트를 열었습니다.')
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : '파일을 열 수 없습니다.',
      )
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="brand-icon" aria-hidden="true">
            ▸
          </span>
          AI Video <span>Studio</span>
        </div>
        <div className="actions">
          <button onClick={() => input.current?.click()}>열기</button>
          <button
            onClick={() => {
              saveProject(project)
              setMessage('프로젝트 JSON 다운로드를 요청했습니다.')
            }}
          >
            JSON 저장
          </button>
          <ExportMenu project={project} player={player} />
          <input
            ref={input}
            type="file"
            aria-label="프로젝트 파일"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              void open(file)
            }}
          />
        </div>
      </header>
      <main>
        <section className="project-head">
          <div>
            <div className="eyebrow">PROJECT</div>
            <h1>{project.title || '제목 없는 프로젝트'}</h1>
            <p>{project.goal}</p>
          </div>
          <details>
            <summary>프로젝트 설정</summary>
            <div className="settings">
              <label>
                프로젝트 제목
                <input
                  maxLength={100}
                  value={project.title}
                  onChange={(e) => {
                    setProject({ ...project, title: e.target.value })
                    setMessage('')
                  }}
                />
              </label>
              <label>
                설명 목표
                <textarea
                  rows={3}
                  maxLength={240}
                  value={project.goal}
                  onChange={(e) => {
                    setProject({ ...project, goal: e.target.value })
                    setMessage('')
                  }}
                />
              </label>
            </div>
          </details>
        </section>
        <div className="workspace">
          <section className="story panel">
            <div className="section-head">
              <h2>스토리보드</h2>
              <span>{scenes.length}개 장면</span>
            </div>
            <div className="scene-list">
              {scenes.map((s, i) => (
                <button
                  className="scene-card"
                  key={s.id}
                  ref={i === index ? selectedCard : null}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => select(scenes, i)}
                >
                  <span className="mini" aria-hidden="true">
                    <Thumbnail
                      component={SceneFrame}
                      inputProps={{ scene: s, previous: scenes[i - 1], index: i, count: scenes.length }}
                      durationInFrames={s.durationInFrames}
                      frameToDisplay={s.posterFrame}
                      compositionWidth={WIDTH}
                      compositionHeight={HEIGHT}
                      fps={FPS}
                      style={{ width: '100%' }}
                    />
                  </span>
                  <span className="card-copy">
                    <small>SCENE {ordinal(i)}</small>
                    <strong>{s.title || '제목 없는 장면'}</strong>
                    <span>
                      {layoutNames[s.layout]} ·{' '}
                      {(s.durationInFrames / FPS).toFixed(1)}초
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className="reorder">
              <button disabled={index === 0} onClick={() => move(-1)}>
                ↑ 앞으로
              </button>
              <button
                disabled={index === scenes.length - 1}
                onClick={() => move(1)}
              >
                ↓ 뒤로
              </button>
            </div>
          </section>
          <section className="preview panel">
            <div className="section-head">
              <h2>미리보기</h2>
              <span>9:16 · {FPS} fps</span>
            </div>
            <div className="stage">
              <Player
                ref={player}
                component={StudyNote}
                inputProps={{ scenes }}
                durationInFrames={total}
                compositionWidth={WIDTH}
                compositionHeight={HEIGHT}
                fps={FPS}
                controls
                loop
                initialFrame={Math.min(
                  example.scenes[0].posterFrame,
                  total - 1,
                )}
                style={{
                  width: 'min(100%, 298px)',
                  boxShadow: '0 10px 28px #0d1b1526',
                }}
              />
            </div>
            <div className="preview-caption">
              <span>
                장면 {ordinal(index)} <b>/ {ordinal(scenes.length - 1)}</b>
              </span>
              <span title="전체 영상에서 0부터 센 프레임 번호">프레임 <b ref={frameNumber} /></span>
              <span>전체 {(total / FPS).toFixed(1)}초</span>
            </div>
          </section>
          <Inspector
            sceneInfo={{ previous: scenes[index - 1], index, count: scenes.length }}
            pause={() => player.current?.pause()}
            key={scene.id}
            seek={(frame) => setJump({ frame: sceneStart(scenes, index) + frame })}
            scene={scene}
            update={update}
            setPoster={() => {
              const current = player.current
              if (!current) return
              current.pause()
              const frame = Math.max(
                0,
                Math.min(
                  scene.durationInFrames - 1,
                  current.getCurrentFrame() - sceneStart(scenes, index),
                ),
              )
              update({ posterFrame: frame })
              setMessage('스토리보드 대표 프레임을 지정했습니다.')
            }}
          />
        </div>
      </main>
      <div className={message ? 'status visible' : 'status'} role="status">
        {message}
        {message && (
          <button aria-label="알림 닫기" onClick={() => setMessage('')}>
            ×
          </button>
        )}
      </div>
    </>
  )
}
