import type { ReactNode } from 'react'

// Two complementary grid tracks let the surrounding text follow both sections'
// natural heights, including wrapped lines, without measuring the DOM.
export function NoteTransition({
  before,
  after,
  progress,
}: {
  before?: ReactNode
  after?: ReactNode
  progress: number
}) {
  const section = (content: ReactNode, amount: number, leaving: boolean) => {
    if (!content || amount <= 0) return null
    if (amount === 1) return <div className="note-full">{content}</div>
    return (
      <div
        className="note-track"
        style={{
          gridTemplateRows: `${amount}fr`,
          opacity: Math.max(0, (amount - 0.35) / 0.65),
        }}
      >
        <div className="note-crop">
          <div style={{ transform: `translateY(${(leaving ? -20 : 20) * (1 - amount)}px)` }}>
            {content}
          </div>
        </div>
      </div>
    )
  }
  return <>{section(before, 1 - progress, true)}{section(after, progress, false)}</>
}
