export interface RateLimitInfo {
  remaining: number;
  limit: number;
  resetIn: number;
}

export class TokenBucket {
  private tokens: number;
  private lastRefill: number;

  constructor(
    private capacity: number = 10,
    private refillRate: number = 2,
  ) {
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  tryConsume(): { allowed: boolean; retryAfter?: number; info: RateLimitInfo } {
    this.refill();

    const info: RateLimitInfo = {
      remaining: Math.floor(this.tokens),
      limit: this.capacity,
      resetIn: this.tokens < this.capacity
        ? Math.ceil((this.capacity - this.tokens) / this.refillRate)
        : 0,
    };

    if (this.tokens < 1) {
      const retryAfter = Math.ceil(1 / this.refillRate);
      return { allowed: false, retryAfter, info };
    }

    this.tokens -= 1;
    info.remaining = Math.floor(this.tokens);
    return { allowed: true, info };
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillRate);
    this.lastRefill = now;
  }
}
