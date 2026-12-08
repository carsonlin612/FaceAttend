import { api } from './client'
import { getLang } from '../i18n'
import type {
  AttendanceRecord,
  DashboardData,
  Department,
  Employee,
  EnrollResult,
  EvaluationSummary,
  FaceImage,
  IdentifyResponse,
  Page,
  RecognitionLog,
  SettingsData,
  TokenResponse,
  User,
} from '../types'

export interface EmployeeQuery {
  search?: string
  department_id?: number
  status?: string
  page?: number
  page_size?: number
}

export interface AttendanceQuery {
  start_date?: string
  end_date?: string
  department_id?: number
  status?: string
  keyword?: string
  page?: number
  page_size?: number
}

export const authApi = {
  async login(username: string, password: string): Promise<TokenResponse> {
    const { data } = await api.post<TokenResponse>('/auth/login', { username, password })
    return data
  },
  async me(): Promise<User> {
    const { data } = await api.get<User>('/auth/me')
    return data
  },
  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await api.post('/auth/change-password', {
      old_password: oldPassword,
      new_password: newPassword,
    })
  },
}

export const departmentApi = {
  async list(): Promise<Department[]> {
    const { data } = await api.get<Department[]>('/departments')
    return data
  },
  async create(payload: { name: string; code: string; description?: string }): Promise<Department> {
    const { data } = await api.post<Department>('/departments', payload)
    return data
  },
  async update(id: number, payload: Partial<Department>): Promise<Department> {
    const { data } = await api.put<Department>(`/departments/${id}`, payload)
    return data
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/departments/${id}`)
  },
}

export const employeeApi = {
  async list(params: EmployeeQuery = {}): Promise<Page<Employee>> {
    const { data } = await api.get<Page<Employee>>('/employees', { params })
    return data
  },
  async get(id: number): Promise<Employee> {
    const { data } = await api.get<Employee>(`/employees/${id}`)
    return data
  },
  async create(payload: Record<string, unknown>): Promise<Employee> {
    const { data } = await api.post<Employee>('/employees', payload)
    return data
  },
  async update(id: number, payload: Record<string, unknown>): Promise<Employee> {
    const { data } = await api.put<Employee>(`/employees/${id}`, payload)
    return data
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/employees/${id}`)
  },
  async faces(id: number): Promise<FaceImage[]> {
    const { data } = await api.get<FaceImage[]>(`/employees/${id}/faces`)
    return data
  },
  async enroll(id: number, files: File[]): Promise<EnrollResult> {
    const form = new FormData()
    files.forEach((file) => form.append('files', file, file.name))
    const { data } = await api.post<EnrollResult>(`/employees/${id}/faces`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    })
    return data
  },
  async deleteFace(employeeId: number, faceId: number): Promise<void> {
    await api.delete(`/employees/${employeeId}/faces/${faceId}`)
  },
}

export const attendanceApi = {
  async records(params: AttendanceQuery = {}): Promise<Page<AttendanceRecord>> {
    const { data } = await api.get<Page<AttendanceRecord>>('/attendance/records', { params })
    return data
  },
  async today(): Promise<{ records: AttendanceRecord[] } & Record<string, unknown>> {
    const { data } = await api.get('/attendance/today')
    return data
  },
  async my(limit = 30): Promise<AttendanceRecord[]> {
    const { data } = await api.get<AttendanceRecord[]>('/attendance/my', { params: { limit } })
    return data
  },
  async createManual(payload: Record<string, unknown>): Promise<AttendanceRecord> {
    const { data } = await api.post<AttendanceRecord>('/attendance/manual', payload)
    return data
  },
  async update(id: number, payload: Record<string, unknown>): Promise<AttendanceRecord> {
    const { data } = await api.put<AttendanceRecord>(`/attendance/records/${id}`, payload)
    return data
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/attendance/records/${id}`)
  },
  async export(params: AttendanceQuery & { fmt?: 'xlsx' | 'csv' }): Promise<Blob> {
    const { data } = await api.get('/attendance/export', {
      params: { ...params, page: undefined, page_size: undefined, lang: getLang() },
      responseType: 'blob',
    })
    return data
  },
}

export const recognitionApi = {
  async identifyBase64(imageBase64: string, log = true): Promise<IdentifyResponse> {
    const { data } = await api.post<IdentifyResponse>('/recognition/identify-base64', {
      image_base64: imageBase64,
      log,
    })
    return data
  },
  async engine(): Promise<{ engine: string; gallery_faces: number; engine_loaded: boolean }> {
    const { data } = await api.get('/recognition/engine')
    return data
  },
  async logs(params: {
    result?: string
    page?: number
    page_size?: number
  } = {}): Promise<Page<RecognitionLog>> {
    const { data } = await api.get<Page<RecognitionLog>>('/recognition/logs', { params })
    return data
  },
}

export const dashboardApi = {
  async summary(days = 7): Promise<DashboardData> {
    const { data } = await api.get<DashboardData>('/dashboard/summary', { params: { days } })
    return data
  },
}

export const settingsApi = {
  async get(): Promise<SettingsData> {
    const { data } = await api.get<SettingsData>('/settings')
    return data
  },
  async update(payload: Partial<SettingsData>): Promise<SettingsData> {
    const { data } = await api.put<SettingsData>('/settings', payload)
    return data
  },
}

export const evaluationApi = {
  async summary(): Promise<EvaluationSummary> {
    const { data } = await api.get<EvaluationSummary>('/evaluation/summary')
    return data
  },
}
