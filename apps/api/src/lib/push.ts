import { db } from '../db'

const ENDPOINT = 'https://exp.host/--/api/v2/push/send'
const CHUNK_SIZE = 100

export type PushNote = {
  title: string
  body: string
  data?: Record<string, string>
}

type PushTicket = {
  status: string
  details?: { error?: string }
}

export async function pushToCircle(circleId: string, excludeUserId: string, note: PushNote) {
  const members = await db.circleMember
    .findMany({
      where: { circleId, userId: { not: excludeUserId } },
      select: { user: { select: { devices: { select: { pushToken: true } } } } },
    })
    .catch(() => [])
  const tokens = members.flatMap((member) =>
    member.user.devices.map((device) => device.pushToken),
  )
  if (tokens.length === 0) return
  await sendPush(tokens, note)
}

export async function sendPush(tokens: string[], note: PushNote) {
  for (let start = 0; start < tokens.length; start += CHUNK_SIZE) {
    const chunk = tokens.slice(start, start + CHUNK_SIZE)
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(
        chunk.map((to) => ({
          to,
          title: note.title,
          body: note.body,
          data: note.data,
          sound: 'default',
          channelId: 'default',
        })),
      ),
    }).catch(() => null)
    if (!response?.ok) continue
    const payload = (await response.json().catch(() => null)) as { data?: PushTicket[] } | null
    const tickets = payload?.data
    if (!tickets) continue
    const dead = chunk.filter(
      (_, index) => tickets[index]?.details?.error === 'DeviceNotRegistered',
    )
    if (dead.length > 0) {
      await db.device.deleteMany({ where: { pushToken: { in: dead } } }).catch(() => null)
    }
  }
}
