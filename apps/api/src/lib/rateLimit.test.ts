import { describe, expect, it } from 'vitest'
import { RateLimiter } from './rateLimit'

function clock(start = 0) {
  let time = start
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms
    },
  }
}

describe('rate limiter', () => {
  it('allows attempts up to the limit', () => {
    const time = clock()
    const limiter = new RateLimiter(3, 1000, time.now)
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(limiter.retryAfterMs('ip')).toBe(0)
      limiter.record('ip')
    }
    expect(limiter.retryAfterMs('ip')).toBe(1000)
  })

  it('reports the time left in the window', () => {
    const time = clock()
    const limiter = new RateLimiter(1, 1000, time.now)
    limiter.record('ip')
    time.advance(400)
    expect(limiter.retryAfterMs('ip')).toBe(600)
  })

  it('forgets a key once its window ends', () => {
    const time = clock()
    const limiter = new RateLimiter(1, 1000, time.now)
    limiter.record('ip')
    time.advance(1000)
    expect(limiter.retryAfterMs('ip')).toBe(0)
    limiter.record('ip')
    expect(limiter.retryAfterMs('ip')).toBe(1000)
  })

  it('keeps keys apart', () => {
    const limiter = new RateLimiter(1, 1000, clock().now)
    limiter.record('a')
    expect(limiter.retryAfterMs('a')).toBe(1000)
    expect(limiter.retryAfterMs('b')).toBe(0)
  })

  it('clears a key on demand', () => {
    const limiter = new RateLimiter(1, 1000, clock().now)
    limiter.record('a')
    limiter.clear('a')
    expect(limiter.retryAfterMs('a')).toBe(0)
  })

  it('stays bounded under many keys', () => {
    const limiter = new RateLimiter(1, 1000, clock().now)
    for (let index = 0; index < 10050; index += 1) limiter.record(`key-${index}`)
    expect(limiter.size).toBeLessThanOrEqual(10000)
    expect(limiter.retryAfterMs('key-10049')).toBe(1000)
  })
})
