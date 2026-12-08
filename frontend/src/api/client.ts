import axios from 'axios'
import { localize, t } from '../i18n'

const TOKEN_KEY = 'faceattend_token'

export const api = axios.create({
  baseURL: '/api/v1',
  timeout: 30000,
})

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* storage may be unavailable */
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url: string = error?.config?.url ?? ''
    if (error?.response?.status === 401 && !url.includes('/auth/login')) {
      clearToken()
      window.dispatchEvent(new Event('faceattend:unauthorized'))
    }
    return Promise.reject(error)
  },
)

export function apiError(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return localize(detail)
    if (Array.isArray(detail)) {
      return detail
        .map((item) => (typeof item?.msg === 'string' ? item.msg : JSON.stringify(item)))
        .join('；')
    }
    if (error.code === 'ECONNABORTED') return t('请求超时，请检查服务是否运行')
    if (!error.response) return t('无法连接后端服务，请确认 API 已启动')
    return error.message || t(fallback)
  }
  return error instanceof Error ? error.message : t(fallback)
}

export function downloadBlob(data: Blob, filename: string): void {
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
