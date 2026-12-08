export type Role = 'admin' | 'employee'

export interface User {
  id: number
  username: string
  role: Role
  employee_id: number | null
  employee_name: string | null
  department_name: string | null
  is_active: boolean
  last_login_at: string | null
}

export interface TokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  user: User
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface Department {
  id: number
  name: string
  code: string
  description: string | null
  employee_count: number
  created_at: string
}

export interface Employee {
  id: number
  employee_no: string
  name: string
  department_id: number | null
  department_name: string | null
  position: string | null
  email: string | null
  phone: string | null
  hire_date: string | null
  status: 'active' | 'inactive'
  face_count: number
  avatar_base64: string | null
  created_at: string
}

export interface FaceImage {
  id: number
  quality: number
  image_base64: string | null
  created_at: string
}

export interface EnrollFileResult {
  filename: string
  success: boolean
  message: string
  quality: number
  duplicate: boolean
}

export interface EnrollResult {
  employee_id: number
  saved: number
  failed: number
  face_count: number
  results: EnrollFileResult[]
}

export type AttendanceStatus =
  | 'present'
  | 'late'
  | 'early_leave'
  | 'late_and_early_leave'
  | 'absent'

export interface AttendanceRecord {
  id: number
  employee_id: number
  employee_name: string
  employee_no: string
  department_name: string | null
  work_date: string
  check_in_at: string | null
  check_out_at: string | null
  status: AttendanceStatus | string
  status_label: string
  confidence: number
  liveness_passed: boolean
  source: string
  note: string | null
}

export interface TodaySummary {
  total_employees: number
  checked_in: number
  late: number
  not_checked_in: number
  attendance_rate: number
  unknown_attempts: number
}

export interface TrendPoint {
  date: string
  present: number
  late: number
}

export interface DepartmentStat {
  name: string
  value: number
}

export interface RecentRecord {
  id: number
  employee_name: string
  employee_no: string
  department_name: string | null
  check_in_at: string | null
  check_out_at: string | null
  status: string
  status_label: string
}

export interface RecentLog {
  id: number
  predicted_name: string | null
  result: string
  result_label: string
  confidence: number
  created_at: string
}

export interface DashboardData {
  summary: TodaySummary
  trend: TrendPoint[]
  departments: DepartmentStat[]
  recent_records: RecentRecord[]
  recent_logs: RecentLog[]
}

export interface RecognitionLog {
  id: number
  employee_id: number | null
  predicted_name: string | null
  confidence: number
  distance: number
  liveness_passed: boolean
  result: string
  result_label: string
  ip: string | null
  created_at: string
}

export interface SettingsData {
  company_name: string
  work_start: string
  work_end: string
  late_grace_minutes: number
  early_leave_grace_minutes: number
  duplicate_interval_minutes: number
  match_threshold_sface: number
  match_threshold_dlib: number
  liveness_required: boolean
  min_enrollment_images: number
}

export interface FaceBox {
  x: number
  y: number
  width: number
  height: number
}

export interface FaceMatch {
  bbox: FaceBox
  matched: boolean
  employee_id: number | null
  employee_name: string | null
  employee_no: string | null
  confidence: number
  similarity: number
  engine: string
}

export interface IdentifyResponse {
  faces: FaceMatch[]
  faces_detected: number
  elapsed_ms: number
}

export interface EngineMetrics {
  name: string
  display_name: string
  threshold: number
  accuracy: number
  precision: number
  recall: number
  f1: number
  roc_auc: number
  detection_rate: number
  avg_latency_ms: number
  gallery_faces: number
  probe_images: number
  skipped_probe: number
  best_threshold: number
  best_accuracy: number
  labels: string[]
  confusion_matrix: number[][]
  threshold_curve: { thresholds: number[]; accuracy: number[]; f1: number[] }
  roc: { fpr: number[]; tpr: number[] }
}

export interface RobustnessRow {
  group: string
  accuracy: number
  detection_rate: number
}

export interface EvaluationSummary {
  generated_at?: string | null
  dataset: {
    people?: number
    images?: number
    gallery?: number
    probe?: number
    split_ratio?: number
    seed?: number
  }
  engines: EngineMetrics[]
  robustness?: RobustnessRow[]
  assets: string[]
}

export interface WsFace {
  bbox: FaceBox
  matched: boolean
  employee_id: number | null
  employee_name: string | null
  employee_no: string | null
  confidence: number
  similarity: number
}

export interface WsLiveness {
  required: boolean
  face_found: boolean
  ear: number | null
  blinks: number
  passed: boolean
  progress: number
  message: string
}

export interface WsEmployee {
  id: number
  name: string
  employee_no: string
  confidence: number
}

export interface WsMessage {
  type:
    | 'ready'
    | 'status'
    | 'success'
    | 'duplicate'
    | 'unknown'
    | 'liveness_failed'
    | 'error'
    | 'pong'
    | 'reset_ok'
  message?: string
  faces?: WsFace[]
  largest_face_index?: number | null
  liveness?: WsLiveness
  elapsed_ms?: number
  employee?: WsEmployee
  record?: AttendanceRecord
  action?: string
  engine?: string
  gallery_faces?: number
  liveness_required?: boolean
  event_type?: string
  company_name?: string
}
