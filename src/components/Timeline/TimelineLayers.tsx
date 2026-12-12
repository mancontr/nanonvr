import { Suspense } from 'react'
import { useCameras } from 'src/hooks/api'
import { usePlayPointState } from 'src/routes/Home/PlayPointContext'
import Loading from '../Loading/Loading'
import CameraRecords from './CameraRecords'
import { useSlice } from './SliceContext'
import './Timeline.sass'
import useTimelineEvents from './useTimelineEvents'
import useTimelineHotkeys from './useTimelineHotkeys'

const TimelineLayers = () => {
  const cameras = useCameras()
  const {playPoint, setPlayPoint, playbackTs, paused, setPaused} = usePlayPointState()
  const slice = useSlice()
  const events = useTimelineEvents()
  const ts = playbackTs || playPoint?.ts || null
  useTimelineHotkeys(cameras, playPoint, setPlayPoint, ts, paused, setPaused)
  return (
    <div id="layers">
      <div className="legend">
        {cameras.map(cam =>
          <div className={'layer-entry' + (cam.uuid === playPoint?.camId ? ' active' : '')} key={cam.uuid}
            onClick={() => setPlayPoint({ camId: cam.uuid, ts: ts ?? undefined })}>
            {cam.name}
          </div>
        )}
      </div>
      <div className="lines" {...events}>
        {cameras.map(cam =>
          <Suspense key={cam.uuid} fallback={<div className="layer-entry" />}>
            <CameraRecords cam={cam.uuid} active={cam.uuid === playPoint?.camId} />
          </Suspense>
        )}
        {ts &&
          <div className="needle" style={{ left: (ts - slice[0]) * 100 / (slice[1] - slice[0]) + '%' }} />
        }
      </div>
    </div>
  )
}

const TimelineLayersPlaceholder = () =>
  <div id="layers" className="placeholder">
    <div className="legend">
      <Loading />
    </div>
    <div className="lines" />
  </div>

const TimelineLayersWrapper = () =>
  <Suspense fallback={<TimelineLayersPlaceholder />}>
    <TimelineLayers />
  </Suspense>

export default TimelineLayersWrapper
