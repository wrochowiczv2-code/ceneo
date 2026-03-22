import { config } from '../config.js';
import { clientError, externalError } from '../lib/errors.js';
import type { CeneoTokenResponse } from './types.js';

const REFRESH_MARGIN_MS = 60_000;

export class CeneoAuth {
  private token: string | null = null;
  private expiresAt: number = 0;

  async getToken(): Promise<string> {
    if (!config.hasApiKey) {
      throw clientError(
        'API_KEY_MISSING',
        'CENEO_API_KEY is not configured. Create a .env file from .env.example and set your Ceneo Partner API key. Apply at https://partnerzy.ceneo.pl/',
      );
    }

    if (this.token && Date.now() < this.expiresAt - REFRESH_MARGIN_MS) {
      return this.token;
    }

    return this.refresh();
  }

  private async refresh(): Promise<string> {
    const url = `${config.ceneoBaseUrl}/AuthorizationService.svc/GetToken?grantType='client_credentials'`;

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Basic ${config.ceneoApiKey}`,
        },
      });
    } catch (err) {
      throw externalError(
        'AUTH_NETWORK_ERROR',
        `Failed to connect to Ceneo auth service: ${err instanceof Error ? err.message : String(err)}`,
        30,
      );
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw clientError('INVALID_API_KEY', 'Ceneo API key is invalid or expired. Check your CENEO_API_KEY.');
      }
      throw externalError(
        'AUTH_FAILED',
        `Ceneo auth returned HTTP ${response.status}`,
        60,
      );
    }

    const data = (await response.json()) as CeneoTokenResponse;
    this.token = data.access_token;
    this.expiresAt = Date.now() + data.expires_in * 1000;
    return this.token;
  }
}
