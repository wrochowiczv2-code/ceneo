import { CeneoClient } from './client.js';
import {
  type CeneoOfferRaw,
  type CeneoODataResponse,
  type OfferSummary,
  mapOffer,
} from './types.js';
import type { RateLimitInfo } from '../lib/rate-limiter.js';

const MAX_OFFERS = 20;

export interface GetOffersResult {
  offers: OfferSummary[];
  totalOffers: number;
  truncated: boolean;
  rateLimit: RateLimitInfo;
}

export async function getProductOffers(
  client: CeneoClient,
  productId: number,
): Promise<GetOffersResult> {
  const { data, rateLimit } = await client.get<CeneoODataResponse<CeneoOfferRaw>>(
    `/PartnerService.svc/GetProducts(${productId})/Offers`,
    { $orderby: 'Price asc' },
  );

  const rawOffers = data.value ?? [];
  const allOffers = rawOffers.map(mapOffer);
  const totalOffers = allOffers.length;
  const truncated = totalOffers > MAX_OFFERS;
  const offers = allOffers.slice(0, MAX_OFFERS);

  return { offers, totalOffers, truncated, rateLimit };
}
