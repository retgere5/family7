import { registerDeviceSchema, removeDeviceSchema } from '@family7/shared'
import type { FastifyInstance } from 'fastify'
import { db } from '../../db'

export default async function deviceRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.authenticate)

  app.post('/devices', async (request) => {
    const body = registerDeviceSchema.parse(request.body)
    await db.device.upsert({
      where: { pushToken: body.pushToken },
      create: { userId: request.userId, pushToken: body.pushToken, platform: body.platform },
      update: { userId: request.userId, platform: body.platform },
    })
    return { ok: true }
  })

  app.delete('/devices', async (request) => {
    const body = removeDeviceSchema.parse(request.body)
    await db.device.deleteMany({
      where: { pushToken: body.pushToken, userId: request.userId },
    })
    return { ok: true }
  })
}
