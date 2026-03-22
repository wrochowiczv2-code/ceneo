import { parse as parseHTML } from 'node-html-parser';
import type { ProductSummary, OfferSummary, CategorySummary } from './types.js';
import { TokenBucket, type RateLimitInfo } from '../lib/rate-limiter.js';
import { externalError } from '../lib/errors.js';

const BASE_URL = 'https://www.ceneo.pl';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchPage(url: string, rateLimiter: TokenBucket): Promise<{ html: string; rateLimit: RateLimitInfo }> {
  const rateCheck = rateLimiter.tryConsume();
  if (!rateCheck.allowed) {
    throw externalError('RATE_LIMITED', `Rate limit exceeded. Try again in ${rateCheck.retryAfter} seconds.`, rateCheck.retryAfter);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pl-PL,pl;q=0.9,en;q=0.8',
      },
    });
  } catch (err) {
    throw externalError('NETWORK_ERROR', `Failed to fetch ${url}: ${err instanceof Error ? err.message : String(err)}`, 30);
  }

  if (!response.ok) {
    throw externalError('SCRAPE_ERROR', `Ceneo returned HTTP ${response.status} for ${url}`, response.status === 429 ? 120 : 30);
  }

  return { html: await response.text(), rateLimit: rateCheck.info };
}

function extractJsonLd(html: string): unknown[] {
  const root = parseHTML(html);
  const scripts = root.querySelectorAll('script[type="application/ld+json"]');
  const results: unknown[] = [];
  for (const script of scripts) {
    try {
      results.push(JSON.parse(script.textContent));
    } catch { /* ignore malformed JSON-LD */ }
  }
  return results;
}

interface DataLayerItem {
  item_name?: string;
  item_id?: string;
  price?: number;
  affiliation?: string;
  item_variant?: string;
  index?: number;
  quantity?: number;
}

function extractDataLayer(html: string): DataLayerItem[] {
  // Extract items from dataLayer ecommerce events
  const match = html.match(/dataLayer\.push\(\s*(\{[\s\S]*?"ecommerce"[\s\S]*?\})\s*\)/);
  if (!match) return [];

  try {
    const data = JSON.parse(match[1]);
    return data?.ecommerce?.items ?? [];
  } catch {
    return [];
  }
}

function parsePolishPrice(text: string): number {
  // "3 996,00zł" → 3996.00
  const cleaned = text.replace(/[^\d,]/g, '').replace(',', '.');
  return parseFloat(cleaned) || 0;
}

// --- Public scraper functions ---

export interface ScraperSearchResult {
  products: ProductSummary[];
  total: number;
  rateLimit: RateLimitInfo;
}

export async function scrapeSearchProducts(
  rateLimiter: TokenBucket,
  query: string,
  minPrice?: number,
  maxPrice?: number,
  page: number = 1,
): Promise<ScraperSearchResult> {
  const params = new URLSearchParams();
  if (minPrice !== undefined) params.set('m', String(minPrice));
  if (maxPrice !== undefined) params.set('n', String(maxPrice));

  const searchPath = encodeURIComponent(query).replace(/%20/g, '+');
  const pageParam = page > 1 ? `;0020-30-0-0-0.htm?p=${page}` : '';
  const priceParams = params.toString() ? `&${params.toString()}` : '';
  const url = `${BASE_URL}/;szukaj-${searchPath}${pageParam}${priceParams}`;

  const { html, rateLimit } = await fetchPage(url, rateLimiter);
  const jsonLdList = extractJsonLd(html);

  const products: ProductSummary[] = [];

  for (const jsonLd of jsonLdList) {
    const data = jsonLd as Record<string, unknown>;

    // ItemList contains product entries
    if (data['@type'] === 'ItemList' && Array.isArray(data.itemListElement)) {
      for (const entry of data.itemListElement) {
        const item = (entry as Record<string, unknown>).item as Record<string, unknown> | undefined;
        if (!item || item['@type'] !== 'Product') continue;

        const offers = item.offers as Record<string, unknown> | undefined;
        const rating = item.aggregateRating as Record<string, unknown> | undefined;
        const brand = item.brand as Record<string, unknown> | undefined;

        const urlStr = String(item.url ?? '');
        const idMatch = urlStr.match(/\/(\d+)/);
        const id = idMatch ? parseInt(idMatch[1], 10) : 0;

        products.push({
          id,
          name: String(item.name ?? ''),
          lowestPrice: Number(offers?.lowPrice ?? 0),
          highestPrice: Number(offers?.highPrice ?? 0),
          shopCount: Number(offers?.offerCount ?? 0),
          rating: Number(rating?.ratingValue ?? 0),
          reviewCount: Number(rating?.reviewCount ?? rating?.ratingCount ?? 0),
          manufacturer: String(brand?.name ?? ''),
          url: urlStr.startsWith('http') ? urlStr : `${BASE_URL}${urlStr}`,
        });
      }
    }

    // Single Product on page
    if (data['@type'] === 'Product') {
      const offers = data.offers as Record<string, unknown> | undefined;
      const rating = data.aggregateRating as Record<string, unknown> | undefined;
      const brand = data.brand as Record<string, unknown> | undefined;
      const sku = String(data.sku ?? '0');

      products.push({
        id: parseInt(sku, 10) || 0,
        name: String(data.name ?? ''),
        lowestPrice: Number(offers?.lowPrice ?? 0),
        highestPrice: Number(offers?.highPrice ?? 0),
        shopCount: Number(offers?.offerCount ?? 0),
        rating: Number(rating?.ratingValue ?? 0),
        reviewCount: Number(rating?.reviewCount ?? rating?.ratingCount ?? 0),
        manufacturer: String(brand?.name ?? ''),
        url: `${BASE_URL}/${sku}`,
      });
    }
  }

  // Try to extract total count from HTML
  let total = products.length;
  const countMatch = html.match(/(\d[\d\s]*)\s*(?:produkt|wynik)/i);
  if (countMatch) {
    total = parseInt(countMatch[1].replace(/\s/g, ''), 10) || products.length;
  }

  return { products, total, rateLimit };
}

export interface ScraperOffersResult {
  offers: OfferSummary[];
  totalOffers: number;
  truncated: boolean;
  rateLimit: RateLimitInfo;
}

export async function scrapeProductOffers(
  rateLimiter: TokenBucket,
  productId: number,
): Promise<ScraperOffersResult> {
  const url = `${BASE_URL}/${productId}`;
  const { html, rateLimit } = await fetchPage(url, rateLimiter);

  const offers: OfferSummary[] = [];

  // Strategy 1: Parse dataLayer items (most reliable for offers)
  const dlItems = extractDataLayer(html);
  if (dlItems.length > 0) {
    for (const item of dlItems) {
      if (!item.affiliation || !item.price) continue;
      offers.push({
        shopName: item.affiliation,
        price: item.price,
        deliveryCost: 0, // dataLayer doesn't include delivery — we'll try to enrich below
        totalCost: item.price,
        inStock: true,
        url: `${BASE_URL}/Click/Offer/?p=${productId}&s=${encodeURIComponent(item.affiliation)}`,
      });
    }
  }

  // Strategy 2: Parse HTML offer rows for delivery costs
  const root = parseHTML(html);

  // Try to find delivery info from HTML and enrich offers
  const deliveryTexts = root.querySelectorAll('.free-delivery-label, .product-delivery-info');
  const freeDeliveryShops = new Set<string>();
  for (const el of deliveryTexts) {
    const text = el.textContent.toLowerCase();
    if (text.includes('darmowa')) {
      // Find parent offer's shop name
      const parent = el.closest('.product-offer') ?? el.closest('[data-shop]');
      if (parent) {
        const shopAttr = parent.getAttribute('data-shop') ?? '';
        if (shopAttr) freeDeliveryShops.add(shopAttr);
      }
    }
  }

  // Strategy 3: Fallback — parse price elements from HTML if dataLayer was empty
  if (offers.length === 0) {
    // Try extracting from HTML price/shop elements
    const priceElements = root.querySelectorAll('.product-offer__price .price, .price-format');
    const shopElements = root.querySelectorAll('.product-offer__store-logo img, .shop-name');

    const count = Math.min(priceElements.length, shopElements.length);
    for (let i = 0; i < count; i++) {
      const priceText = priceElements[i].textContent;
      const shopName = shopElements[i].getAttribute('alt') ?? shopElements[i].textContent.trim();
      const price = parsePolishPrice(priceText);

      if (price > 0 && shopName) {
        offers.push({
          shopName,
          price,
          deliveryCost: 0,
          totalCost: price,
          inStock: true,
          url: `${BASE_URL}/${productId}`,
        });
      }
    }
  }

  // Deduplicate by shop name (keep cheapest)
  const shopMap = new Map<string, OfferSummary>();
  for (const offer of offers) {
    const existing = shopMap.get(offer.shopName);
    if (!existing || offer.price < existing.price) {
      shopMap.set(offer.shopName, offer);
    }
  }

  const dedupedOffers = [...shopMap.values()].sort((a, b) => a.totalCost - b.totalCost);
  const MAX_OFFERS = 20;
  const totalOffers = dedupedOffers.length;
  const truncated = totalOffers > MAX_OFFERS;

  return {
    offers: dedupedOffers.slice(0, MAX_OFFERS),
    totalOffers,
    truncated,
    rateLimit,
  };
}

export interface ScraperCategoriesResult {
  categories: CategorySummary[];
  rateLimit: RateLimitInfo;
}

export async function scrapeCategories(
  rateLimiter: TokenBucket,
  search?: string,
): Promise<ScraperCategoriesResult> {
  const url = `${BASE_URL}/Kategorie`;
  const { html, rateLimit } = await fetchPage(url, rateLimiter);
  const root = parseHTML(html);

  const categories: CategorySummary[] = [];

  // Parse category links from the categories page
  const links = root.querySelectorAll('a[href*="/Kategoria/"], a.cat-name, .category-item a, .cat-list a');
  for (const link of links) {
    const href = link.getAttribute('href') ?? '';
    const name = link.textContent.trim();
    const idMatch = href.match(/\/(\d+)/);

    if (name && idMatch) {
      categories.push({
        id: parseInt(idMatch[1], 10),
        name,
        parentId: null,
        subcategoriesCount: 0,
      });
    }
  }

  // Fallback: try top-level category sections
  if (categories.length === 0) {
    const sections = root.querySelectorAll('.main-categories a, .cat-tree a, [data-category-id]');
    for (const section of sections) {
      const name = section.textContent.trim();
      const href = section.getAttribute('href') ?? '';
      const catId = section.getAttribute('data-category-id') ?? '';
      const idMatch = href.match(/\/(\d+)/) ?? [null, catId];

      if (name && idMatch[1]) {
        categories.push({
          id: parseInt(idMatch[1], 10),
          name,
          parentId: null,
          subcategoriesCount: 0,
        });
      }
    }
  }

  let filtered = categories;
  if (search) {
    const lowerSearch = search.toLowerCase();
    filtered = categories.filter((c) => c.name.toLowerCase().includes(lowerSearch));
  }

  return { categories: filtered, rateLimit };
}
