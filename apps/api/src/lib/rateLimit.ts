type Window = { count: number; resetAt: number }

const MAX_KEYS = 10000

export class RateLimiter {
  private readonly windows = new Map<string, Window>()

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  retryAfterMs(key: string) {
    const window = this.active(key)
    if (!window || window.count < this.limit) return 0
    return window.resetAt - this.now()
  }

  record(key: string) {
    const window = this.active(key)
    if (window) {
      window.count += 1
      return
    }
    if (this.windows.size >= MAX_KEYS) this.makeRoom()
    this.windows.set(key, { count: 1, resetAt: this.now() + this.windowMs })
  }

  clear(key: string) {
    this.windows.delete(key)
  }

  get size() {
    return this.windows.size
  }

  private active(key: string) {
    const window = this.windows.get(key)
    if (!window) return null
    if (window.resetAt <= this.now()) {
      this.windows.delete(key)
      return null
    }
    return window
  }

  private makeRoom() {
    const now = this.now()
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key)
    }
    if (this.windows.size < MAX_KEYS) return
    const oldest = this.windows.keys().next()
    if (!oldest.done) this.windows.delete(oldest.value)
  }
}
