import { Router } from 'express'
import * as cameras from './controllers/cameras'
import * as tracks from './controllers/tracks'
import * as events from './controllers/events'
import * as media from './controllers/media'
import * as live from './controllers/live'
import v1 from './controllers/v1'

const router = Router()

router.get('/api/cameras', cameras.getCameras)
router.get('/api/cameras/:id', cameras.getCamera)
router.get('/api/cameras/:id/status', cameras.getCameraStatus)
router.post('/api/cameras/:id/record/start', cameras.recordStart)
router.post('/api/cameras/:id/record/stop', cameras.recordStop)
router.get('/api/cameras/:id/snapshot', cameras.getThumb)
router.post('/api/cameras/:id/capture', cameras.capture)
router.post('/api/cameras', cameras.addCamera)
router.put('/api/cameras/:id', cameras.updateCamera)
router.delete('/api/cameras/:id', cameras.removeCamera)

router.get('/api/cameras/:id/tracks', tracks.getTracks)

router.get('/api/events', events.getEvents)

router.post('/media/:camId/download', media.startDownload)
router.get('/media/downloads/:id/status', media.getDownloadStatus)
router.get('/media/downloads/:id', media.serveDownloadFile)
router.get('/live/:camId/:file', live.serveLive)
router.get('/media/:camId/play', media.servePlayback)
router.get('/media/:camId/keyframe', media.getKeyframe)
router.get('/media/:camId/:track', media.serveTrack)
router.get('/media/:camId/events/:event', media.serveEvent)

router.use('/api/v1', v1)

router.all('/api/*', (_, res) => {
  res.status(404).send({ error: 'Not found' })
})

export default router
