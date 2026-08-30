import { sendPingSchema, type PingKind } from '@family7/shared'
import type { FastifyInstance } from 'fastify'
import { db } from '../../db'
import { pushToCircle } from '../../lib/push'
import { broadcast } from '../live/registry'
import { getCircleIdFor } from '../locations/service'

const PING_BODIES: Record<PingKind, string> = {
  on_my_way: '🚗 On my way',
  call_me: '📞 Call me',
  arrived: '✅ Arrived',
}

export default async function pingRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.authenticate)

  app.post('/pings', async (request, reply) => {
    const body = sendPingSchema.parse(request.body)
    const circleId = await getCircleIdFor(request.userId)
    if (!circleId) return reply.code(409).send({ error: 'not in a circle' })
    broadcast(
      circleId,
      {
        type: 'member:ping',
        userId: request.userId,
        kind: body.kind,
        sentAt: new Date().toISOString(),
      },
      request.userId,
    )
    const sender = await db.user.findUnique({
      where: { id: request.userId },
      select: { name: true },
    })
    if (sender) {
      void pushToCircle(circleId, request.userId, {
        title: sender.name,
        body: PING_BODIES[body.kind],
        data: { type: 'ping' },
      })
    }
    return { ok: true }
  })
}
