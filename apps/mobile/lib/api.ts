import type {
  AuthResponse,
  Circle,
  DevicePlatform,
  GroceryItem,
  LocationPoint,
  MemberEvent,
  PingKind,
  Place,
  UpsertPlaceInput,
  User,
} from '@family7/shared'
import * as SecureStore from 'expo-secure-store'

const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001'
const REFRESH_KEY = 'family7.refreshToken'
const REQUEST_TIMEOUT_MS = 12000

function fetchWithTimeout(url: string, init: RequestInit = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer))
}

let accessToken: string | null = null
let refreshToken: string | null = null
let refreshing: Promise<AuthResponse | null> | null = null

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

async function saveTokens(tokens: AuthResponse['tokens']) {
  accessToken = tokens.accessToken
  refreshToken = tokens.refreshToken
  await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken)
}

async function dropTokens() {
  accessToken = null
  refreshToken = null
  await SecureStore.deleteItemAsync(REFRESH_KEY)
}

async function refreshSession() {
  refreshing ??= (async () => {
    if (!refreshToken) return null
    const response = await fetchWithTimeout(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => null)
    if (!response) return null
    if (response.status === 401 || response.status === 403) {
      await dropTokens()
      return null
    }
    if (!response.ok) return null
    const session = (await response.json()) as AuthResponse
    await saveTokens(session.tokens)
    return session
  })()
  const result = await refreshing
  refreshing = null
  return result
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (accessToken) headers.authorization = `Bearer ${accessToken}`
  const response = await fetchWithTimeout(`${baseUrl}${path}`, { ...init, headers })
  if (response.status === 401 && retry) {
    const session = await refreshSession()
    if (session) return request(path, init, false)
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(response.status, body?.error ?? 'request failed')
  }
  return (await response.json()) as T
}

export async function restoreSession() {
  refreshToken = await SecureStore.getItemAsync(REFRESH_KEY)
  if (!refreshToken) return null
  return refreshSession()
}

export async function signUpWithPassword(name: string, email: string, password: string) {
  const session = await request<AuthResponse>(
    '/auth/register',
    { method: 'POST', body: JSON.stringify({ name, email, password }) },
    false,
  )
  await saveTokens(session.tokens)
  return session
}

export async function signInWithPassword(email: string, password: string) {
  const session = await request<AuthResponse>(
    '/auth/login',
    { method: 'POST', body: JSON.stringify({ email, password }) },
    false,
  )
  await saveTokens(session.tokens)
  return session
}

export async function signInWithDevLogin(email: string, name: string) {
  const session = await request<AuthResponse>('/auth/dev', {
    method: 'POST',
    body: JSON.stringify({ email, name }),
  })
  await saveTokens(session.tokens)
  return session
}

export async function signOut() {
  const current = refreshToken
  await dropTokens()
  if (current) {
    await fetchWithTimeout(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: current }),
    }).catch(() => null)
  }
}

export function getAccessToken() {
  return accessToken
}

export function hasRefreshToken() {
  return refreshToken != null
}

export function apiWsUrl() {
  return `${baseUrl.replace(/^http/, 'ws')}/ws`
}

export function getMyCircle() {
  return request<{ circle: Circle | null }>('/circles/mine')
}

export function registerDevice(pushToken: string, platform: DevicePlatform) {
  return request<{ ok: boolean }>('/devices', {
    method: 'POST',
    body: JSON.stringify({ pushToken, platform }),
  })
}

export function removeDevice(pushToken: string) {
  return request<{ ok: boolean }>('/devices', {
    method: 'DELETE',
    body: JSON.stringify({ pushToken }),
  })
}

export function postLocations(points: LocationPoint[]) {
  return request<{ stored: number }>('/locations', {
    method: 'POST',
    body: JSON.stringify({ locations: points }),
  })
}

export function getMemberEvents(memberId: string, since: string) {
  return request<{ events: MemberEvent[] }>(
    `/members/${memberId}/events?since=${encodeURIComponent(since)}`,
  )
}

export function getGroceries() {
  return request<{ items: GroceryItem[] }>('/groceries')
}

export function addGrocery(name: string) {
  return request<{ item: GroceryItem }>('/groceries', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export function setGroceryChecked(id: string, checked: boolean) {
  return request<{ item: GroceryItem }>(`/groceries/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ checked }),
  })
}

export function deleteGrocery(id: string) {
  return request<{ ok: boolean }>(`/groceries/${id}`, { method: 'DELETE' })
}

export function getPlaces() {
  return request<{ places: Place[] }>('/places')
}

export function createPlace(input: UpsertPlaceInput) {
  return request<{ place: Place }>('/places', { method: 'POST', body: JSON.stringify(input) })
}

export function updatePlace(id: string, input: Partial<UpsertPlaceInput>) {
  return request<{ place: Place }>(`/places/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deletePlace(id: string) {
  return request<{ ok: boolean }>(`/places/${id}`, { method: 'DELETE' })
}

export function sendPing(kind: PingKind) {
  return request<{ ok: boolean }>('/pings', {
    method: 'POST',
    body: JSON.stringify({ kind }),
  })
}

export function updateStatus(statusEmoji: string | null) {
  return request<{ user: User }>('/me/status', {
    method: 'PATCH',
    body: JSON.stringify({ statusEmoji }),
  })
}

export function updateSharing(paused: boolean) {
  return request<{ user: User; sharingPaused: boolean }>('/me/sharing', {
    method: 'PATCH',
    body: JSON.stringify({ paused }),
  })
}

export function createCircle(name: string) {
  return request<Circle>('/circles', { method: 'POST', body: JSON.stringify({ name }) })
}

export function joinCircle(code: string) {
  return request<Circle>('/circles/join', { method: 'POST', body: JSON.stringify({ code }) })
}
