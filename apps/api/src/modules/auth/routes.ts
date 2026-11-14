import {
  devLoginSchema,
  googleLoginSchema,
  passwordLoginSchema,
  refreshSchema,
  registerSchema,
} from '@family7/shared'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { config } from '../../config'
import { db } from '../../db'
import { RateLimiter } from '../../lib/rateLimit'
import {
  AuthError,
  loginAsDev,
  loginWithGoogle,
  loginWithPassword,
  registerWithPassword,
  revokeSession,
  rotateSession,
  toPublicUser,
} from './service'

const MINUTE = 60 * 1000

async function respond<T>(reply: FastifyReply, run: () => Promise<T>) {
  try {
    return await run()
  } catch (error) {
    if (error instanceof AuthError) return reply.code(error.status).send({ error: error.message })
    throw error
  }
}

function tooManyAttempts(reply: FastifyReply, retryAfterMs: number) {
  return reply
    .code(429)
    .header('retry-after', Math.ceil(retryAfterMs / 1000))
    .send({ error: 'too many attempts' })
}

export default async function authRoutes(app: FastifyInstance) {
  const signUpsByIp = new RateLimiter(10, 60 * MINUTE)
  const failedLoginsByIp = new RateLimiter(30, 15 * MINUTE)
  const failedLoginsByEmail = new RateLimiter(5, 15 * MINUTE)

  app.post('/auth/register', async (request, reply) => {
    const wait = signUpsByIp.retryAfterMs(request.ip)
    if (wait > 0) return tooManyAttempts(reply, wait)
    signUpsByIp.record(request.ip)
    const body = registerSchema.parse(request.body)
    return respond(reply, () => registerWithPassword(body))
  })

  app.post('/auth/login', async (request, reply) => {
    const body = passwordLoginSchema.parse(request.body)
    const wait = Math.max(
      failedLoginsByIp.retryAfterMs(request.ip),
      failedLoginsByEmail.retryAfterMs(body.email),
    )
    if (wait > 0) return tooManyAttempts(reply, wait)
    return respond(reply, async () => {
      try {
        const session = await loginWithPassword(body.email, body.password)
        failedLoginsByEmail.clear(body.email)
        return session
      } catch (error) {
        if (error instanceof AuthError) {
          failedLoginsByIp.record(request.ip)
          failedLoginsByEmail.record(body.email)
        }
        throw error
      }
    })
  })

  app.post('/auth/google', async (request, reply) => {
    const body = googleLoginSchema.parse(request.body)
    return respond(reply, () => loginWithGoogle(body.idToken))
  })

  if (config.AUTH_DEV) {
    app.post('/auth/dev', async (request) => {
      const body = devLoginSchema.parse(request.body)
      return loginAsDev(body.email, body.name)
    })
  }

  app.post('/auth/refresh', async (request, reply) => {
    const body = refreshSchema.parse(request.body)
    return respond(reply, () => rotateSession(body.refreshToken))
  })

  app.post('/auth/logout', async (request) => {
    const body = refreshSchema.parse(request.body)
    await revokeSession(body.refreshToken)
    return { ok: true }
  })

  app.get('/me', { preHandler: app.authenticate }, async (request) => {
    const user = await db.user.findUniqueOrThrow({ where: { id: request.userId } })
    return { user: toPublicUser(user) }
  })
}
