import 'dotenv/config';

export type CeneoMode = 'api' | 'scraper';

export const config = {
  ceneoApiKey: process.env.CENEO_API_KEY ?? '',
  ceneoBaseUrl: 'https://api.ceneo.pl',
  mode: (process.env.CENEO_MODE ?? 'scraper') as CeneoMode,
  get hasApiKey(): boolean {
    return this.ceneoApiKey.length > 0 && this.ceneoApiKey !== 'your_api_key_here';
  },
} as const;
