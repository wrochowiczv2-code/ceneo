import { CeneoClient } from './client.js';
import {
  type CeneoProductRaw,
  type CeneoODataResponse,
  type ProductSummary,
  mapProduct,
} from './types.js';
import type { RateLimitInfo } from '../lib/rate-limiter.js';

export interface SearchProductsParams {
  query: string;
  minPrice?: number;
  maxPrice?: number;
  categoryId?: number;
  pageIndex?: number;
  pageSize?: number;
}

export interface SearchProductsResult {
  products: ProductSummary[];
  total: number;
  rateLimit: RateLimitInfo;
}

export async function searchProducts(
  client: CeneoClient,
  params: SearchProductsParams,
): Promise<SearchProductsResult> {
  const odataParams: Record<string, string> = {
    searchtext: `'${params.query}'`,
    $inlinecount: 'allpages',
  };

  if (params.minPrice !== undefined) {
    odataParams.lowestPrice = `${params.minPrice}m`;
  }
  if (params.maxPrice !== undefined) {
    odataParams.highestPrice = `${params.maxPrice}m`;
  }
  if (params.categoryId !== undefined) {
    odataParams.categoryId = String(params.categoryId);
  }

  const pageSize = params.pageSize ?? 20;
  const pageIndex = params.pageIndex ?? 0;
  odataParams.$top = String(pageSize);
  odataParams.$skip = String(pageIndex * pageSize);
  odataParams.$orderby = 'Popularity desc';

  const { data, rateLimit } = await client.get<CeneoODataResponse<CeneoProductRaw>>(
    '/PartnerService.svc/GetProducts',
    odataParams,
  );

  const products = (data.value ?? []).map(mapProduct);
  const total = data['odata.count'] ?? products.length;

  return { products, total, rateLimit };
}
