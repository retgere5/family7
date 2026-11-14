import { describe, expect, it } from 'vitest'
import { planGoogleSignIn } from './google-link'

const verified = new Date('2026-01-01T00:00:00Z')

describe('google sign-in plan', () => {
  it('signs in the account that already uses this google id', () => {
    const plan = planGoogleSignIn('g-1', { id: 'u-1' }, null)
    expect(plan).toEqual({ kind: 'existing', userId: 'u-1' })
  })

  it('creates an account for a new email', () => {
    expect(planGoogleSignIn('g-1', null, null)).toEqual({ kind: 'create' })
  })

  it('links google to an account whose email is verified', () => {
    const plan = planGoogleSignIn('g-1', null, {
      id: 'u-1',
      googleId: null,
      emailVerifiedAt: verified,
    })
    expect(plan).toEqual({ kind: 'link', userId: 'u-1' })
  })

  it('lets google reclaim an account whose email was never verified', () => {
    const plan = planGoogleSignIn('g-1', null, { id: 'u-1', googleId: null, emailVerifiedAt: null })
    expect(plan).toEqual({ kind: 'reclaim', userId: 'u-1' })
  })

  it('refuses an email that belongs to another google account', () => {
    const plan = planGoogleSignIn('g-2', null, {
      id: 'u-1',
      googleId: 'g-1',
      emailVerifiedAt: verified,
    })
    expect(plan).toEqual({ kind: 'conflict' })
  })
})
