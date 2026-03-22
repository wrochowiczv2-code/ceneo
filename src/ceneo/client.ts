import { config } from '../config.js';
import { externalError } from '../lib/errors.js';
import { TokenBucket, type RateLimitInfo } from '../lib/rate-limiter.js';
import { CeneoAuth } from './auth.js';

export interface CeneoResponse<T> {
  data: T;
  rateLimit: RateLimitInfo;
}

export class CeneoClient {
  constructor(
    private auth: CeneoAuth,
    private rateLimiter: TokenBucket,
  ) {}

  async get<T>(path: string, params: Record<string, string> = {}): Promise<CeneoResponse<T>> {
    const rateCheck = this.rateLimiter.tryConsume();
    if (!rateCheck.allowed) {
      throw externalError(
        'RATE_LIMITED',
        `Rate limit exceeded. Try again in ${rateCheck.retryAfter} seconds.`,
        rateCheck.retryAfter,
      );
    }

    const token = await this.auth.getToken();

    const url = new URL(path, config.ceneoBaseUrl);
    url.searchParams.set('$format', 'json');
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    let response: Response;
    try {
      response = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
    } catch (err) {
      throw externalError(
        'NETWORK_ERROR',
        `Failed to connect to Ceneo API: ${err instanceof Error ? err.message : String(err)}`,
        30,
      );
    }

    if (!response.ok) {
      if (response.status === 429) {
        const retryAfter = parseInt(response.headers.get('Retry-After') ?? '60', 10);
        throw externalError('CENEO_RATE_LIMITED', 'Ceneo API rate limit reached.', retryAfter);
      }
      if (response.status >= 500) {
        throw externalError('CENEO_SERVER_ERROR', `Ceneo API returned HTTP ${response.status}`, 60);
      }
      throw externalError('CENEO_ERROR', `Ceneo API returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as T;
    return { data, rateLimit: rateCheck.info };
  }
}
