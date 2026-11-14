import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'

const SCHEME = 'scrypt'
const COST = 32768
const BLOCK_SIZE = 8
const PARALLELISM = 3
const KEY_LENGTH = 32
const SALT_LENGTH = 16

function optionsFor(cost: number, blockSize: number, parallelism: number): ScryptOptions {
  return { N: cost, r: blockSize, p: parallelism, maxmem: 256 * cost * blockSize }
}

function derive(password: string, salt: Buffer, keyLength: number, options: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, keyLength, options, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}

function isPowerOfTwo(value: number) {
  return Number.isInteger(value) && value > 1 && (value & (value - 1)) === 0
}

export async function hashPassword(password: string) {
  const salt = randomBytes(SALT_LENGTH)
  const key = await derive(password, salt, KEY_LENGTH, optionsFor(COST, BLOCK_SIZE, PARALLELISM))
  return [
    SCHEME,
    COST,
    BLOCK_SIZE,
    PARALLELISM,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$')
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, costText, blockText, parallelText, saltText, keyText, ...rest] = stored.split('$')
  if (scheme !== SCHEME || rest.length > 0 || !saltText || !keyText) return false
  const cost = Number(costText)
  const blockSize = Number(blockText)
  const parallelism = Number(parallelText)
  if (!isPowerOfTwo(cost) || cost > 1 << 20) return false
  if (!Number.isInteger(blockSize) || blockSize < 1 || blockSize > 32) return false
  if (!Number.isInteger(parallelism) || parallelism < 1 || parallelism > 16) return false
  const salt = Buffer.from(saltText, 'base64url')
  const expected = Buffer.from(keyText, 'base64url')
  if (salt.length < 8 || expected.length < 16) return false
  const actual = await derive(
    password,
    salt,
    expected.length,
    optionsFor(cost, blockSize, parallelism),
  )
  return timingSafeEqual(actual, expected)
}
