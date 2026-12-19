import { Composition, registerRoot } from 'remotion'
import { example } from '../project/example'
import { FPS, HEIGHT, WIDTH, projectSchema, sceneStart } from '../project/model'
import { StudyNote } from '../video/StudyNote'

const { scenes } = projectSchema.parse(example)

function RenderRoot() {
  return (
    <Composition
      id="StudyNote"
      component={StudyNote}
      defaultProps={{ scenes }}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      calculateMetadata={({ props }) => ({
        durationInFrames: sceneStart(props.scenes, props.scenes.length),
      })}
    />
  )
}

registerRoot(RenderRoot)
