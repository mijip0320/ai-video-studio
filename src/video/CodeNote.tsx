import type { Scene } from '../project/model'
import { Otter } from './Otter'
import { followsLine, motionAt, motionsOf } from '../project/motion'
import { NoteTransition } from './NoteTransition'

// Reserve the widest automatic pose for the entire scene to avoid rewrapping code mid-line.
function pointerWidth(scene: Scene) {
  if (!followsLine(scene)) return 0
  const sizes = motionsOf(scene.character)
    .filter(m => !m.position || m.position === 'auto')
    .map(m => m.size ?? 100)
  return 206 * Math.max(100, ...sizes) / 100 - 16
}

export function CodeNote({ scene, previous, frame, progress = 1 }: {
  scene: Scene
  previous?: Scene
  frame: number
  progress?: number
}) {
  const lines = scene.code.split('\n')
  const old = previous ?? scene
  const oldLines = previous ? previous.code.split('\n') : []
  const oldFrame = old.durationInFrames - 1 + frame
  const between = (from: number, to: number) => from + (to - from) * progress
  const fontSize = (length: number) => Math.min(38, 570 / Math.max(14, length))

  // Keep the unchanged beginning and end on the paper while the edit unfolds.
  let prefix = 0
  let suffix = 0
  const shared = Math.min(lines.length, oldLines.length)
  while (prefix < shared && lines[prefix] === oldLines[prefix]) prefix++
  while (suffix < shared - prefix &&
    lines[lines.length - 1 - suffix] === oldLines[oldLines.length - 1 - suffix]) suffix++

  function pointer(s: Scene, i: number, f: number, opacity: number) {
    if (s.highlightLine !== i + 1 || opacity <= 0 || !followsLine(s)) return null
    const motion = motionAt(s, f)
    if (!motion.atLine) return null
    const drawn = Math.min(1, motion.frame * motion.speed / Math.max(1, Math.min(24, motion.durationInFrames - 1)))
    const underline = motion.pose === 'write' ? drawn : motion.pose === 'erase' ? 1 - drawn : 0
    return (
      <>
        {underline > 0 && <span className="line-underline" style={{ opacity, transform: `scaleX(${underline})` }}/>}
        <div className="line-pointer" style={{ opacity, width: 206 * motion.size / 100 }}>
          <Otter {...motion} />
        </div>
      </>
    )
  }

  function row(line: string, i: number, oldIndex?: number, current = true) {
    const source = current ? scene : old
    const currentFrame = current ? frame : oldFrame
    const wasHighlighted = oldIndex !== undefined && old.highlightLine === oldIndex + 1
    const highlighted = source.highlightLine === i + 1 && currentFrame >= 8
    const strength = oldIndex === undefined ? Number(highlighted)
      : between(Number(wasHighlighted), Number(highlighted))
    return (
      <div className="film-code-line" key={i} style={{
        backgroundColor: `rgba(55, 89, 65, ${strength})`,
        color: strength > 0.5 ? '#d4ff9a' : undefined,
      }}>
        <i>{(oldIndex !== undefined && progress < 0.5 ? oldIndex : i) + 1}</i>
        <code>{line || ' '}</code>
        {oldIndex !== undefined && pointer(old, oldIndex, oldFrame, 1 - progress)}
        {pointer(source, i, currentFrame, oldIndex === undefined ? 1 : progress)}
      </div>
    )
  }

  return (
    <div className="film-code" style={{
      fontSize: between(fontSize(previous ? oldLines.length : lines.length), fontSize(lines.length)),
      marginRight: between(pointerWidth(old), pointerWidth(scene)),
      marginBottom: 72 * between(Number(followsLine(old)), Number(followsLine(scene))),
    }}>
      {lines.slice(0, prefix).map((line, i) => row(line, i, i))}
      <NoteTransition
        progress={progress}
        before={oldLines.slice(prefix, oldLines.length - suffix).map((line, i) => row(line, prefix + i, undefined, false))}
        after={lines.slice(prefix, lines.length - suffix).map((line, i) => row(line, prefix + i))}
      />
      {lines.slice(lines.length - suffix).map((line, i) =>
        row(line, lines.length - suffix + i, oldLines.length - suffix + i))}
    </div>
  )
}
