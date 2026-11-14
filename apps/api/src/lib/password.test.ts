import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from './password'

describe('password hashing', () => {
  it('accepts the original password', async () => {
    const stored = await hashPassword('correct horse battery')
    await expect(verifyPassword('correct horse battery', stored)).resolves.toBe(true)
  })

  it('rejects a different password', async () => {
    const stored = await hashPassword('correct horse battery')
    await expect(verifyPassword('correct horse batterY', stored)).resolves.toBe(false)
  })

  it('salts every hash', async () => {
    const [first, second] = await Promise.all([hashPassword('same'), hashPassword('same')])
    expect(first).not.toBe(second)
  })

  it('keeps its parameters next to the hash', async () => {
    const stored = await hashPassword('anything')
    expect(stored.split('$').slice(0, 4)).toEqual(['scrypt', '32768', '8', '3'])
  })

  it('treats composed and decomposed letters alike', async () => {
    const stored = await hashPassword('Karaşin')
    await expect(verifyPassword('Karaşin', stored)).resolves.toBe(true)
  })

  it('rejects malformed hashes', async () => {
    const stored = await hashPassword('anything')
    const [, , , , salt, key] = stored.split('$')
    const broken = [
      '',
      'plain-text',
      'scrypt$32768$8$3',
      `bcrypt$32768$8$3$${salt}$${key}`,
      `scrypt$1000$8$3$${salt}$${key}`,
      `scrypt$33554432$8$3$${salt}$${key}`,
      `scrypt$32768$8$3$${salt}$${key}$extra`,
      `scrypt$32768$8$3$$${key}`,
    ]
    for (const value of broken) {
      await expect(verifyPassword('anything', value)).resolves.toBe(false)
    }
  })
})
