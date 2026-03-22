import type { ProductSummary, OfferSummary, CategorySummary } from './types.js';
import type { RateLimitInfo } from '../lib/rate-limiter.js';
import { TokenBucket } from '../lib/rate-limiter.js';
import { CeneoClient } from './client.js';
import { searchProducts as apiSearchProducts } from './products.js';
import { getProductOffers as apiGetOffers } from './offers.js';
import { getCategories as apiGetCategories } from './categories.js';
import {
  scrapeSearchProducts,
  scrapeProductOffers,
  scrapeCategories,
} from './scraper.js';
import { config } from '../config.js';
import { CeneoAuth } from './auth.js';

export interface SearchParams {
  query: string;
  minPrice?: number;
  maxPrice?: number;
  categoryId?: number;
  pageIndex?: number;
  pageSize?: number;
}

export interface SearchResult {
  products: ProductSummary[];
  total: number;
  rateLimit: RateLimitInfo;
}

export interface OffersResult {
  offers: OfferSummary[];
  totalOffers: number;
  truncated: boolean;
  rateLimit: RateLimitInfo;
}

export interface CategoriesResult {
  categories: CategorySummary[];
  rateLimit: RateLimitInfo;
}

export interface CeneoProvider {
  searchProducts(params: SearchParams): Promise<SearchResult>;
  getProductOffers(productId: number): Promise<OffersResult>;
  getCategories(parentId?: number, search?: string): Promise<CategoriesResult>;
}

class ApiProvider implements CeneoProvider {
  constructor(private client: CeneoClient) {}

  searchProducts(params: SearchParams): Promise<SearchResult> {
    return apiSearchProducts(this.client, params);
  }

  getProductOffers(productId: number): Promise<OffersResult> {
    return apiGetOffers(this.client, productId);
  }

  getCategories(parentId?: number, search?: string): Promise<CategoriesResult> {
    return apiGetCategories(this.client, parentId, search);
  }
}

class ScraperProvider implements CeneoProvider {
  constructor(private rateLimiter: TokenBucket) {}

  async searchProducts(params: SearchParams): Promise<SearchResult> {
    const page = (params.pageIndex ?? 0) + 1;
    return scrapeSearchProducts(
      this.rateLimiter,
      params.query,
      params.minPrice,
      params.maxPrice,
      page,
    );
  }

  getProductOffers(productId: number): Promise<OffersResult> {
    return scrapeProductOffers(this.rateLimiter, productId);
  }

  async getCategories(_parentId?: number, search?: string): Promise<CategoriesResult> {
    return scrapeCategories(this.rateLimiter, search);
  }
}

export function createProvider(): CeneoProvider {
  const rateLimiter = new TokenBucket(10, 2);

  if (config.mode === 'api') {
    const auth = new CeneoAuth();
    const client = new CeneoClient(auth, rateLimiter);
    return new ApiProvider(client);
  }

  return new ScraperProvider(rateLimiter);
}
