import { useEffect, useRef, useState } from 'react'
import {
  Alert,
  App as AntApp,
  Button,
  Empty,
  Progress,
  Segmented,
  Spin,
  Tag,
  Upload,
} from 'antd'
import {
  CameraOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  SafetyCertificateFilled,
  SafetyCertificateOutlined,
  ScanOutlined,
  StopOutlined,
  ThunderboltFilled,
  UploadOutlined,
  UserOutlined,
  WarningFilled,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { attendanceApi, recognitionApi } from '../api'
import { apiError, getToken } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import EmployeeAvatar from '../components/EmployeeAvatar'
import { attendanceStatusText, localize, useI18n } from '../i18n'
import type {
  AttendanceRecord,
  IdentifyResponse,
  WsEmployee,
  WsFace,
  WsLiveness,
  WsMessage,
} from '../types'

type SocketStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error'
type EventType = 'check_in' | 'check_out'
type LastKind = 'success' | 'duplicate' | 'unknown' | 'liveness_failed' | 'error'

interface LastEvent {
  kind: LastKind
  message: string
  employee?: WsEmployee
  record?: AttendanceRecord
  time: string
}

function friendlyCameraError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return '浏览器拒绝了摄像头权限。请点击地址栏的摄像头图标允许访问，然后重试；也可以使用右侧「上传照片识别」进行演示。'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return '没有检测到可用摄像头，请连接摄像头后重试，或使用上传照片演示。'
  }
  if (name === 'NotReadableError') {
    return '摄像头正被其他程序占用，请关闭占用摄像头的应用后重试。'
  }
  return '无法启动摄像头，请检查设备与浏览器权限后重试。'
}

export default function KioskPage() {
  const { user } = useAuth()
  const { message } = AntApp.useApp()
  const { t } = useI18n()

  const [running, setRunning] = useState(false)
  const [starting, setStarting] = useState(false)
  const [socketStatus, setSocketStatus] = useState<SocketStatus>('idle')
  const [eventType, setEventType] = useState<EventType>('check_in')
  const [faces, setFaces] = useState<WsFace[]>([])
  const [liveness, setLiveness] = useState<WsLiveness | null>(null)
  const [engine, setEngine] = useState<{ engine: string; gallery_faces: number } | null>(null)
  const [lastEvent, setLastEvent] = useState<LastEvent | null>(null)
  const [recent, setRecent] = useState<AttendanceRecord[]>([])
  const [cameraError, setCameraError] = useState<string | null>(null)

  const [uploading, setUploading] = useState(false)
  const [uploadPreview, setUploadPreview] = useState<string | null>(null)
  const [uploadResult, setUploadResult] = useState<IdentifyResponse | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const overlayRef = useRef<HTMLCanvasElement | null>(null)
  const captureRef = useRef<HTMLCanvasElement | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)
  const busyRef = useRef(false)
  const lastSentRef = useRef(0)
  const manualCloseRef = useRef(false)
  const eventTypeRef = useRef<EventType>(eventType)
  const resultTimerRef = useRef<number | null>(null)

  useEffect(() => {
    eventTypeRef.current = eventType
  }, [eventType])

  const statusLabel: Record<SocketStatus, string> = {
    idle: t('摄像头未开启'),
    connecting: t('正在连接识别服务…'),
    open: t('实时识别中'),
    closed: t('连接已断开'),
    error: t('识别服务连接异常'),
  }

  function showEvent(event: Omit<LastEvent, 'time'>) {
    setLastEvent({ ...event, time: dayjs().format('HH:mm:ss') })
    if (resultTimerRef.current) window.clearTimeout(resultTimerRef.current)
    resultTimerRef.current = window.setTimeout(() => setLastEvent(null), 9000)
  }

  function playTone(ok: boolean) {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return
      const context = new AudioCtor()
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.frequency.value = ok ? 880 : 240
      gain.gain.setValueAtTime(0.06, context.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.28)
      oscillator.start()
      oscillator.stop(context.currentTime + 0.3)
      window.setTimeout(() => void context.close(), 500)
    } catch {
      /* audio is best-effort */
    }
  }

  function drawOverlay(list: WsFace[]) {
    const video = videoRef.current
    const canvas = overlayRef.current
    if (!video || !canvas) return
    const width = video.videoWidth
    const height = video.videoHeight
    if (!width || !height) return
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    if (list.length === 0) return

    const lineWidth = Math.max(2, Math.round(width / 300))
    const fontSize = Math.max(14, Math.round(width / 46))
    const padding = Math.round(fontSize * 0.4)
    ctx.font = `600 ${fontSize}px Inter, "PingFang SC", "Microsoft YaHei", sans-serif`
    ctx.textBaseline = 'middle'

    list.forEach((face) => {
      const { x, y, width: boxWidth, height: boxHeight } = face.bbox
      const color = face.matched ? '#34D399' : '#F87171'
      ctx.strokeStyle = color
      ctx.lineWidth = lineWidth
      ctx.strokeRect(x, y, boxWidth, boxHeight)

      const label = face.matched
        ? `${face.employee_name ?? t('员工')}  ${face.confidence.toFixed(0)}%`
        : t('未识别')
      const textWidth = ctx.measureText(label).width
      const labelHeight = fontSize + padding * 2
      let labelY = y - labelHeight - 4
      if (labelY < 2) labelY = y + boxHeight + 4
      if (labelY + labelHeight > height) labelY = Math.max(2, y + 4)

      ctx.fillStyle = color
      ctx.fillRect(x, labelY, textWidth + padding * 2, labelHeight)
      ctx.fillStyle = '#04121A'
      ctx.fillText(label, x + padding, labelY + labelHeight / 2)
    })
  }

  async function loadRecent() {
    try {
      if (user?.role === 'admin') {
        const payload = (await attendanceApi.today()) as unknown as { records: AttendanceRecord[] }
        setRecent((payload.records || []).slice(0, 5))
      } else {
        const records = await attendanceApi.my(8)
        setRecent(records.slice(0, 5))
      }
    } catch {
      setRecent([])
    }
  }

  function handleMessage(payload: WsMessage) {
    if (payload.type === 'ready') {
      setEngine({
        engine: payload.engine || 'sface',
        gallery_faces: payload.gallery_faces || 0,
      })
      setLiveness({
        required: Boolean(payload.liveness_required),
        face_found: false,
        ear: null,
        blinks: 0,
        passed: false,
        progress: 0,
        message: payload.liveness_required ? '请正对摄像头并眨一下眼' : '活体检测已关闭',
      })
      return
    }
    if (payload.type === 'status') {
      setFaces(payload.faces || [])
      if (payload.liveness) setLiveness(payload.liveness)
      drawOverlay(payload.faces || [])
      return
    }
    if (payload.type === 'success' || payload.type === 'duplicate') {
      const employee = payload.employee
      showEvent({
        kind: payload.type,
        message:
          payload.message ||
          (payload.type === 'success'
            ? eventTypeRef.current === 'check_in'
              ? '签到成功'
              : '签退成功'
            : '今日已打卡'),
        employee,
        record: payload.record,
      })
      playTone(payload.type === 'success')
      setFaces([])
      drawOverlay([])
      void loadRecent()
      return
    }
    if (payload.type === 'unknown') {
      showEvent({ kind: 'unknown', message: payload.message || '未识别到已登记员工' })
      playTone(false)
      return
    }
    if (payload.type === 'liveness_failed') {
      showEvent({ kind: 'liveness_failed', message: payload.message || '活体检测未通过，请重试' })
      playTone(false)
      setLiveness((prev) =>
        prev
          ? { ...prev, passed: false, progress: 0, message: '未检测到眨眼，请重试' }
          : prev,
      )
      return
    }
    if (payload.type === 'error') {
      showEvent({ kind: 'error', message: payload.message || '识别服务返回错误' })
    }
  }

  function stopFrameLoop() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  function closeSocket() {
    stopFrameLoop()
    const socket = wsRef.current
    if (socket) {
      manualCloseRef.current = true
      try {
        socket.close()
      } catch {
        /* ignore */
      }
      wsRef.current = null
    }
  }

  function startFrameLoop() {
    stopFrameLoop()
    timerRef.current = window.setInterval(() => {
      const socket = wsRef.current
      const video = videoRef.current
      const capture = captureRef.current
      if (!socket || socket.readyState !== WebSocket.OPEN) return
      if (!video || !capture || video.videoWidth === 0) return
      if (busyRef.current) {
        if (Date.now() - lastSentRef.current > 4000) busyRef.current = false
        else return
      }
      capture.width = video.videoWidth
      capture.height = video.videoHeight
      const ctx = capture.getContext('2d')
      if (!ctx) return
      ctx.drawImage(video, 0, 0, capture.width, capture.height)
      const image = capture.toDataURL('image/jpeg', 0.72)
      busyRef.current = true
      lastSentRef.current = Date.now()
      try {
        socket.send(JSON.stringify({ type: 'frame', image }))
      } catch {
        busyRef.current = false
      }
    }, 140)
  }

  function connectSocket() {
    closeSocket()
    manualCloseRef.current = false
    const token = getToken() || ''
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const url = `${protocol}://${window.location.host}/api/v1/ws/kiosk?token=${encodeURIComponent(
      token,
    )}&event_type=${eventTypeRef.current}`
    setSocketStatus('connecting')
    const socket = new WebSocket(url)
    wsRef.current = socket

    socket.onopen = () => {
      if (wsRef.current !== socket) return
      setSocketStatus('open')
      startFrameLoop()
    }
    socket.onmessage = (event) => {
      if (wsRef.current !== socket) return
      busyRef.current = false
      try {
        const payload = JSON.parse(event.data) as WsMessage
        handleMessage(payload)
      } catch {
        /* ignore malformed frames */
      }
    }
    socket.onerror = () => {
      if (wsRef.current !== socket) return
      setSocketStatus('error')
    }
    socket.onclose = (event) => {
      if (wsRef.current !== socket) return
      stopFrameLoop()
      if (manualCloseRef.current) return
      setSocketStatus('closed')
      if (event.code === 1008) {
        showEvent({ kind: 'error', message: '登录状态已失效，请重新登录后再打卡' })
        stopCamera()
      }
    }
  }

  async function startCamera() {
    setCameraError(null)
    setStarting(true)
    setLastEvent(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      })
      streamRef.current = stream
      const video = videoRef.current
      if (!video) throw new Error('video element missing')
      video.srcObject = stream
      await video.play()
      setRunning(true)
      connectSocket()
    } catch (error) {
      setCameraError(friendlyCameraError(error))
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
    } finally {
      setStarting(false)
    }
  }

  function stopCamera() {
    stopFrameLoop()
    closeSocket()
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    const video = videoRef.current
    if (video) video.srcObject = null
    const canvas = overlayRef.current
    if (canvas) {
      const ctx = canvas.getContext('2d')
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
    busyRef.current = false
    setRunning(false)
    setSocketStatus('idle')
    setFaces([])
    setLiveness(null)
  }

  useEffect(() => {
    void loadRecent()
    return () => {
      stopFrameLoop()
      closeSocket()
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
      if (resultTimerRef.current) window.clearTimeout(resultTimerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (running) {
      connectSocket()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventType])

  const handleUpload = (file: File) => {
    const reader = new FileReader()
    setUploading(true)
    setUploadResult(null)
    reader.onload = async () => {
      const dataUrl = String(reader.result || '')
      setUploadPreview(dataUrl)
      try {
        const result = await recognitionApi.identifyBase64(dataUrl, false)
        setUploadResult(result)
      } catch (error) {
        message.error(apiError(error, '照片识别失败'))
      } finally {
        setUploading(false)
      }
    }
    reader.onerror = () => {
      setUploading(false)
      message.error(t('读取图片失败'))
    }
    reader.readAsDataURL(file)
  }

  const livenessPercent = Math.round(
    Math.min(1, Math.max(0, liveness?.progress ?? 0)) * 100,
  )
  const topFace = faces[0]
  const uploadFace = uploadResult?.faces[0] ?? null
  const uploadHasFace = Boolean(uploadResult?.faces.length)
  const displayFace = topFace ?? uploadFace
  const uploadPending = uploading && Boolean(uploadPreview)
  const showToast = lastEvent && lastEvent.kind !== 'error'

  return (
    <div className="kiosk-page">
      <div className="kiosk-panel">
        <section className="kiosk-main">
          <div className="kiosk-toolbar">
            <div className="kiosk-heading">
              <span className={`live-dot ${running ? 'on' : ''}`} />
              <div>
                <div className="kiosk-title">{t('实时识别画面')}</div>
                <div className="kiosk-sub">
                  {engine
                    ? t('{engine} 引擎 · {count} 张底库', {
                        engine: engine.engine.toUpperCase(),
                        count: engine.gallery_faces,
                      })
                    : t('正在读取识别引擎信息')}
                  <span className="dot-sep">·</span>
                  {statusLabel[socketStatus]}
                </div>
              </div>
            </div>
            <Segmented
              value={eventType}
              onChange={(value) => setEventType(value as EventType)}
              options={[
                { label: t('签到'), value: 'check_in' },
                { label: t('签退'), value: 'check_out' },
              ]}
            />
          </div>

          <div className={`kiosk-stage ${running ? 'running' : ''}`}>
            <video
              ref={videoRef}
              className="kiosk-video"
              autoPlay
              playsInline
              muted
              style={{ visibility: running ? 'visible' : 'hidden' }}
            />
            <canvas ref={overlayRef} className="kiosk-overlay" />
            <canvas ref={captureRef} style={{ display: 'none' }} />

            {!running ? (
              <div className="kiosk-placeholder">
                <div className="kiosk-placeholder-icon">
                  <CameraOutlined />
                </div>
                <h3>{t('摄像头未开启')}</h3>
                <p>{t('开启摄像头后，站到画面中央并眨一下眼即可完成打卡。')}</p>
                <Button
                  type="primary"
                  size="large"
                  icon={<ThunderboltFilled />}
                  loading={starting}
                  onClick={startCamera}
                >
                  {t('启动摄像头开始打卡')}
                </Button>
              </div>
            ) : null}

            {running ? (
              <>
                <div className="kiosk-scanline" />
                <div className="kiosk-stage-badges">
                  <span className="stage-badge live">
                    <span className="live-dot on" /> LIVE
                  </span>
                  <span className="stage-badge">
                    {eventType === 'check_in' ? t('签到模式') : t('签退模式')}
                  </span>
                  {liveness?.required ? (
                    <span className="stage-badge liveness">
                      <SafetyCertificateFilled /> {t('活体检测开')}
                    </span>
                  ) : null}
                </div>
                <div className="kiosk-corner tl" />
                <div className="kiosk-corner tr" />
                <div className="kiosk-corner bl" />
                <div className="kiosk-corner br" />
              </>
            ) : null}

            {showToast ? (
              <div className={`kiosk-toast toast-${lastEvent.kind}`}>
                <div className="toast-icon">
                  {lastEvent.kind === 'success' || lastEvent.kind === 'duplicate' ? (
                    <CheckCircleFilled />
                  ) : lastEvent.kind === 'liveness_failed' ? (
                    <CloseCircleFilled />
                  ) : (
                    <WarningFilled />
                  )}
                </div>
                <div className="toast-copy">
                  <div className="toast-title">
                    {lastEvent.employee?.name || localize(lastEvent.message)}
                  </div>
                  <div className="toast-sub">
                    {lastEvent.employee ? localize(lastEvent.message) : t('请调整位置后重试')}
                    <span className="dot-sep">·</span>
                    {lastEvent.time}
                  </div>
                  {lastEvent.record ? (
                    <div className="toast-meta">
                      {t('签到 {time}', {
                        time: lastEvent.record.check_in_at
                          ? dayjs(lastEvent.record.check_in_at).format('HH:mm:ss')
                          : '—',
                      })}
                      <span className="dot-sep">/</span>
                      {t('签退 {time}', {
                        time: lastEvent.record.check_out_at
                          ? dayjs(lastEvent.record.check_out_at).format('HH:mm:ss')
                          : '—',
                      })}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          <div className="kiosk-controls">
            {running ? (
              <Button danger size="large" icon={<StopOutlined />} onClick={stopCamera} block>
                {t('停止打卡')}
              </Button>
            ) : null}
            <div className="kiosk-hint">
              <ScanOutlined />
              {running
                ? t('请确保面部完整出现在取景框内，光线均匀')
                : uploadResult
                  ? t('照片识别仅用于演示，不会写入考勤；点击按钮可启动实时打卡')
                  : t('点击画面中央按钮启动摄像头；没有摄像头时可用右侧照片识别演示')}
            </div>
          </div>

          <div className="kiosk-privacy">
            <SafetyCertificateFilled />
            {t('人脸特征仅保存在本地数据库，原始视频不作留存')}
            <span className="kiosk-privacy-version">SFace · v1.0</span>
          </div>

          {cameraError ? (
            <Alert
              className="kiosk-alert"
              type="warning"
              showIcon
              message={t('摄像头启动失败')}
              description={t(cameraError)}
              action={
                <Button size="small" onClick={startCamera}>
                  {t('重试')}
                </Button>
              }
            />
          ) : null}
        </section>

        <aside className="kiosk-side">
          <div className="kiosk-side-block">
            <div className="kiosk-side-title">{t('识别状态')}</div>
            <div className="liveness-card">
              <Progress
                type="circle"
                size={104}
                percent={
                  running
                    ? liveness?.passed
                      ? 100
                      : livenessPercent
                    : uploadResult
                      ? uploadHasFace
                        ? 100
                        : 0
                      : 0
                }
                strokeColor={{ '0%': '#22D3EE', '100%': '#34D399' }}
                trailColor="rgba(255,255,255,0.08)"
                format={() => {
                  if (running) {
                    return liveness?.passed ? (
                      <CheckCircleFilled style={{ fontSize: 30, color: '#34D399' }} />
                    ) : (
                      <span className="liveness-percent">{livenessPercent}%</span>
                    )
                  }
                  if (uploadResult) {
                    return uploadHasFace ? (
                      <CheckCircleFilled style={{ fontSize: 30, color: '#34D399' }} />
                    ) : (
                      <WarningFilled style={{ fontSize: 28, color: '#F59E0B' }} />
                    )
                  }
                  return <span className="liveness-percent">0%</span>
                }}
              />
              <div className="liveness-copy">
                <div className="liveness-title">
                  {!running
                    ? uploadPending
                      ? t('正在识别照片')
                      : uploadResult
                        ? uploadHasFace
                          ? t('照片识别完成')
                          : t('未检测到人脸')
                        : t('摄像头未开启')
                    : liveness?.passed
                      ? t('活体检测通过')
                      : localize(liveness?.message || '等待人脸进入画面')}
                </div>
                <div className="liveness-meta">
                  {!running ? (
                    uploadPending ? (
                      <>
                        <ScanOutlined /> {t('正在比对底库')}
                      </>
                    ) : uploadResult ? (
                      <>
                        <SafetyCertificateOutlined /> {t('照片识别演示 · 不写入考勤')}
                      </>
                    ) : (
                      <>
                        <SafetyCertificateFilled /> {t('等待启动摄像头')}
                      </>
                    )
                  ) : liveness?.required ? (
                    <>
                      <SafetyCertificateFilled /> {t('眨眼 {count} 次', { count: liveness.blinks })}
                    </>
                  ) : (
                    <>
                      <SafetyCertificateFilled /> {t('活体检测已关闭')}
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="detected-face">
              <div className={`detected-dot ${displayFace?.matched ? 'matched' : ''}`} />
              <div className="detected-copy">
                <div className="detected-name">
                  {displayFace
                    ? displayFace.matched
                      ? displayFace.employee_name
                      : t('陌生人')
                    : running
                      ? t('画面中未检测到人脸')
                      : uploadPending
                        ? t('正在识别照片')
                        : uploadResult
                          ? t('未检测到人脸')
                          : t('等待开启摄像头')}
                </div>
                <div className="detected-meta">
                  {displayFace
                    ? t('相似度 {value}% · {match}', {
                        value: displayFace.confidence.toFixed(1),
                        match: displayFace.matched ? t('已匹配底库') : t('未匹配'),
                      })
                    : uploadResult
                      ? t('请更换一张光线均匀的正脸照片')
                      : uploadPending
                        ? t('正在比对底库，请稍候')
                        : t('请正对镜头，保持面部无遮挡')}
                </div>
              </div>
            </div>
          </div>

          <div className="kiosk-side-block">
            <div className="kiosk-side-title">
              {t('最近打卡')}
              <span className="kiosk-side-count">{recent.length}</span>
            </div>
            <div className="kiosk-recent">
              {recent.length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    <span style={{ color: 'rgba(255,255,255,.45)' }}>{t('暂无打卡记录')}</span>
                  }
                />
              ) : (
                recent.map((record) => (
                  <div className="kiosk-recent-row" key={record.id}>
                    <EmployeeAvatar name={record.employee_name} size={34} />
                    <div className="kiosk-recent-copy">
                      <div className="kiosk-recent-name">{record.employee_name}</div>
                      <div className="kiosk-recent-time">
                        {record.check_in_at
                          ? t('签到 {time}', {
                              time: dayjs(record.check_in_at).format('HH:mm'),
                            })
                          : t('未签到')}
                        {record.check_out_at
                          ? ` · ${t('签退 {time}', {
                              time: dayjs(record.check_out_at).format('HH:mm'),
                            })}`
                          : ''}
                      </div>
                    </div>
                    <span className={`kiosk-status status-${record.status}`}>
                      {attendanceStatusText(record.status, record.status_label)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="kiosk-side-block upload-block">
            <div className="kiosk-side-title">
              {t('照片识别演示')}
              <Tag bordered={false} color="blue">
                {t('不写考勤')}
              </Tag>
            </div>
            <p className="kiosk-upload-hint">
              {t('没有摄像头？上传一张照片体验 SFace 识别与底库匹配。')}
            </p>
            <Upload
              accept="image/*"
              showUploadList={false}
              beforeUpload={(file) => {
                void handleUpload(file)
                return Upload.LIST_IGNORE
              }}
            >
              <Button icon={<UploadOutlined />} loading={uploading} block>
                {t('上传照片识别')}
              </Button>
            </Upload>

            {uploadPreview ? (
              <div className="upload-preview">
                <img src={uploadPreview} alt={t('上传预览')} />
                {uploading ? (
                  <div className="upload-loading">
                    <Spin />
                  </div>
                ) : null}
              </div>
            ) : null}

            {uploadResult ? (
              <div className="upload-result">
                {uploadResult.faces.length === 0 ? (
                  <div className="upload-empty">
                    <UserOutlined /> {t('未检测到人脸，请换一张正脸照片')}
                  </div>
                ) : (
                  uploadResult.faces.map((face, index) => (
                    <div className="upload-face-row" key={index}>
                      <span className={`upload-face-dot ${face.matched ? 'matched' : ''}`} />
                      <span className="upload-face-name">
                        {face.matched ? face.employee_name : t('陌生人')}
                      </span>
                      <span className="upload-face-score">
                        {face.confidence.toFixed(1)}%
                      </span>
                    </div>
                  ))
                )}
                <div className="upload-elapsed">
                  {t('推理耗时 {ms} ms', { ms: uploadResult.elapsed_ms.toFixed(1) })}
                </div>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      <div className="kiosk-tips-grid">
        <div className="kiosk-tip panel">
          <div className="kiosk-tip-icon indigo">
            <ScanOutlined />
          </div>
          <div>
            <div className="kiosk-tip-title">{t('第一步 · 正对镜头')}</div>
            <div className="kiosk-tip-text">{t('站在取景框中央，避免逆光与遮挡面部')}</div>
          </div>
        </div>
        <div className="kiosk-tip panel">
          <div className="kiosk-tip-icon green">
            <SafetyCertificateFilled />
          </div>
          <div>
            <div className="kiosk-tip-title">{t('第二步 · 眨一下眼')}</div>
            <div className="kiosk-tip-text">{t('眨眼动作用于活体检测，照片无法冒充')}</div>
          </div>
        </div>
        <div className="kiosk-tip panel">
          <div className="kiosk-tip-icon amber">
            <ThunderboltFilled />
          </div>
          <div>
            <div className="kiosk-tip-title">{t('第三步 · 自动打卡')}</div>
            <div className="kiosk-tip-text">{t('稳定匹配 3 帧后自动写入签到 / 签退记录')}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
