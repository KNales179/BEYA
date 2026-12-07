import type { Workspace } from './types'

// The BEYA API (Prototype 2). The app reaches it at /api/v1 on its own domain: Vite's proxy in
// development and a Vercel rewrite in production send it on to the server, so the sign-in cookie is
// first-party everywhere (Safari included). VITE_API_URL can point elsewhere when needed.

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api/v1'

export interface ApiUser {
  id: string
  email: string
  emailVerified: boolean
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** For a 409 on the workspace: the newer copy. */
  readonly data?: unknown
  /** Which fields were wrong, for a 400. */
  readonly details?: unknown
  constructor(message: string, status: number, code: string, data?: unknown, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.data = data
    this.details = details
  }
}

/** The short-lived access token, kept in memory only; the refresh cookie brings a new one. */
let accessToken = ''

async function raw(method: string, path: string, body?: unknown): Promise<{ status: number; json: Record<string, any> }> {
  let response: Response
  try {
    response = await fetch(BASE + path, {
      method,
      credentials: 'include',
      headers: { 'content-type': 'application/json', ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('offline', 0, 'OFFLINE')
  }
  const json = (await response.json().catch(() => ({}))) as Record<string, any>
  if (json?.data?.accessToken) accessToken = json.data.accessToken
  return { status: response.status, json }
}

/** A call that refreshes the access token once when it has expired. */
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let res = await raw(method, path, body)
  if (res.status === 401 && !path.startsWith('/auth/')) {
    const refreshed = await raw('POST', '/auth/refresh')
    if (refreshed.status === 200) res = await raw(method, path, body)
  }
  if (res.status === 0 || res.status >= 502) throw new ApiError('offline', res.status, 'OFFLINE')
  if (res.status >= 400) {
    const e = res.json?.error ?? {}
    throw new ApiError(e.message ?? 'Something went wrong.', res.status, e.code ?? 'ERROR', res.json?.data, e.details)
  }
  return res.json.data as T
}

export const auth = {
  register: (input: { firstName: string; lastName: string; email: string; password: string; inviteCode: string }) =>
    api<{ user: ApiUser }>('POST', '/auth/register', input),
  login: (email: string, password: string) => api<{ user: ApiUser }>('POST', '/auth/login', { email, password }),
  /** Signs in again from the cookie (after a reload); throws when the session is over. */
  refresh: () => api<{ user: ApiUser }>('POST', '/auth/refresh'),
  logout: async () => {
    await api('POST', '/auth/logout').catch(() => undefined)
    accessToken = ''
  },
  me: () => api<{ user: ApiUser }>('GET', '/auth/me'),
  verifyEmail: (token: string) => api('POST', '/auth/verify-email', { token }),
  resendVerification: () => api('POST', '/auth/resend-verification'),
  forgotPassword: (email: string) => api('POST', '/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) => api('POST', '/auth/reset-password', { token, password }),
  sessions: () => api<{ sessions: Array<{ id: string; userAgent: string | null; createdAt: string; current: boolean }> }>('GET', '/auth/sessions'),
  revokeSession: (id: string) => api('DELETE', `/auth/sessions/${id}`),
  revokeOthers: () => api('POST', '/auth/sessions/revoke-others'),
}

export const workspaceApi = {
  get: () => api<{ revision: number; workspace: Workspace | null }>('GET', '/workspace'),
  /** Saves the workspace on top of `revision`; a 409 ApiError carries the newer copy in `data`. */
  save: (revision: number, data: Workspace) => api<{ revision: number }>('PUT', '/workspace', { revision, data }),
}
