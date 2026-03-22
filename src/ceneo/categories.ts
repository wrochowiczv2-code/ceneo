import { CeneoClient } from './client.js';
import {
  type CeneoCategoryRaw,
  type CeneoODataResponse,
  type CategorySummary,
  mapCategory,
} from './types.js';
import type { RateLimitInfo } from '../lib/rate-limiter.js';

export interface GetCategoriesResult {
  categories: CategorySummary[];
  rateLimit: RateLimitInfo;
}

export async function getCategories(
  client: CeneoClient,
  parentId?: number,
  search?: string,
): Promise<GetCategoriesResult> {
  const path = parentId
    ? `/PartnerService.svc/Categories(${parentId})/Subcategories`
    : '/PartnerService.svc/Categories';

  const params: Record<string, string> = {};
  if (!parentId) {
    params.$top = '50';
  }

  const { data, rateLimit } = await client.get<CeneoODataResponse<CeneoCategoryRaw>>(
    path,
    params,
  );

  let categories = (data.value ?? []).map(mapCategory);

  if (search) {
    const lowerSearch = search.toLowerCase();
    categories = categories.filter((cat) => cat.name.toLowerCase().includes(lowerSearch));
  }

  return { categories, rateLimit };
}
