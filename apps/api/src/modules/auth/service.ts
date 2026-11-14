import type { RegisterInput } from '@family7/shared'
import { OAuth2Client } from 'google-auth-library'
import { randomBytes } from 'node:crypto'
import { config } from '../../config'
import { db } from '../../db'
import { Prisma } from '../../generated/prisma/client'
import { hashPassword, verifyPassword } from '../../lib/password'
import {
  REFRESH_TTL_MS,
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken,
} from '../../lib/tokens'
import { planGoogleSignIn } from './google-link'

const googleClient = new OAuth2Client()
const dummyHash = hashPassword(randomBytes(18).toString('base64url'))

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status = 401,
  ) {
    super(message)
  }
}

type PublicUserSource = {
  id: string
  email: string
  name: string
  avatarUrl: string | null
  statusEmoji: string | null
}

export function toPublicUser(user: PublicUserSource) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    statusEmoji: user.statusEmoji,
  }
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

export async function registerWithPassword(input: RegisterInput) {
  const passwordHash = await hashPassword(input.password)
  try {
    const user = await db.user.create({
      data: { name: input.name, email: input.email, passwordHash },
    })
    return issueSession(user.id)
  } catch (error) {
    if (isUniqueViolation(error)) throw new AuthError('email already registered', 409)
    throw error
  }
}

export async function loginWithPassword(email: string, password: string) {
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true },
  })
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash))
  if (!user?.passwordHash || !valid) throw new AuthError('invalid email or password')
  return issueSession(user.id)
}

export async function loginWithGoogle(idToken: string) {
  const ticket = await googleClient
    .verifyIdToken({ idToken, audience: config.googleClientIds })
    .catch(() => null)
  const payload = ticket?.getPayload()
  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    throw new AuthError('invalid google token')
  }
  const googleId = payload.sub
  const email = payload.email.trim().toLowerCase()
  const avatar = payload.picture ? { avatarUrl: payload.picture } : {}
  const [byGoogleId, byEmail] = await Promise.all([
    db.user.findUnique({ where: { googleId }, select: { id: true } }),
    db.user.findUnique({
      where: { email },
      select: { id: true, googleId: true, emailVerifiedAt: true },
    }),
  ])
  const plan = planGoogleSignIn(googleId, byGoogleId, byEmail)

  if (plan.kind === 'conflict') {
    throw new AuthError('this email is linked to another google account', 409)
  }
  if (plan.kind === 'existing') {
    await db.user.update({ where: { id: plan.userId }, data: avatar })
    return issueSession(plan.userId)
  }
  if (plan.kind === 'link') {
    await db.user.update({ where: { id: plan.userId }, data: { googleId, ...avatar } })
    return issueSession(plan.userId)
  }
  if (plan.kind === 'reclaim') {
    const now = new Date()
    await db.$transaction([
      db.user.update({
        where: { id: plan.userId },
        data: { googleId, emailVerifiedAt: now, passwordHash: null, ...avatar },
      }),
      db.refreshToken.updateMany({
        where: { userId: plan.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ])
    return issueSession(plan.userId)
  }
  try {
    const user = await db.user.create({
      data: {
        email,
        name: payload.name ?? email.split('@')[0] ?? 'user',
        googleId,
        emailVerifiedAt: new Date(),
        ...avatar,
      },
    })
    return issueSession(user.id)
  } catch (error) {
    if (isUniqueViolation(error)) throw new AuthError('please try again', 409)
    throw error
  }
}

export async function loginAsDev(email: string, name: string) {
  const normalized = email.trim().toLowerCase()
  const user = await db.user.upsert({
    where: { email: normalized },
    create: { email: normalized, name },
    update: { name },
  })
  return issueSession(user.id)
}

export async function rotateSession(refreshToken: string) {
  const tokenHash = hashRefreshToken(refreshToken)
  const stored = await db.refreshToken.findUnique({ where: { tokenHash } })
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new AuthError('invalid refresh token')
  }
  await db.refreshToken.update({ where: { tokenHash }, data: { revokedAt: new Date() } })
  return issueSession(stored.userId)
}

export async function revokeSession(refreshToken: string) {
  await db.refreshToken.updateMany({
    where: { tokenHash: hashRefreshToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

async function issueSession(userId: string) {
  const refreshToken = generateRefreshToken()
  await db.refreshToken.create({
    data: {
      userId,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  })
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } })
  return {
    user: toPublicUser(user),
    tokens: { accessToken: await signAccessToken(userId), refreshToken },
  }
}
