// Raw Ceneo API response types

export interface CeneoTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface CeneoProductRaw {
  Id: number;
  Name: string;
  CategoryId: number;
  LowestPrice: number;
  HighestPrice: number;
  NumberOfOffers: number;
  NumberOfShops: number;
  Rating: number;
  ProductReviews: number;
  ManufacturerName: string;
  Popularity: number;
  Url: string;
  ThumbnailUrl: string;
  CeneoProdID: number;
}

export interface CeneoOfferRaw {
  ShopId: number;
  ShopName: string;
  ShopUrl: string;
  Price: number;
  MinimalDeliveryCost: number;
  OnStock: boolean;
  OfferUrl: string;
  ShopRating: number;
  ShopReviews: number;
  FreeDelivery: boolean;
  [key: string]: unknown;
}

export interface CeneoCategoryRaw {
  Id: number;
  Name: string;
  ParentCategoryId: number | null;
  Subcategories?: CeneoCategoryRaw[];
  ProductCount?: number;
}

export interface CeneoODataResponse<T> {
  odata_metadata?: string;
  value: T[];
  'odata.count'?: number;
}

// Reduced types returned to the LLM

export interface ProductSummary {
  id: number;
  name: string;
  lowestPrice: number;
  highestPrice: number;
  shopCount: number;
  rating: number;
  reviewCount: number;
  manufacturer: string;
  url: string;
}

export interface OfferSummary {
  shopName: string;
  price: number;
  deliveryCost: number;
  totalCost: number;
  inStock: boolean;
  url: string;
}

export interface CategorySummary {
  id: number;
  name: string;
  parentId: number | null;
  subcategoriesCount: number;
}

export function mapProduct(raw: CeneoProductRaw): ProductSummary {
  return {
    id: raw.Id ?? raw.CeneoProdID,
    name: raw.Name,
    lowestPrice: raw.LowestPrice,
    highestPrice: raw.HighestPrice,
    shopCount: raw.NumberOfShops ?? raw.NumberOfOffers,
    rating: raw.Rating,
    reviewCount: raw.ProductReviews,
    manufacturer: raw.ManufacturerName,
    url: raw.Url,
  };
}

export function mapOffer(raw: CeneoOfferRaw): OfferSummary {
  const price = raw.Price ?? 0;
  const deliveryCost = raw.FreeDelivery ? 0 : (raw.MinimalDeliveryCost ?? 0);
  return {
    shopName: raw.ShopName,
    price,
    deliveryCost,
    totalCost: price + deliveryCost,
    inStock: raw.OnStock ?? false,
    url: raw.OfferUrl ?? raw.ShopUrl,
  };
}

export function mapCategory(raw: CeneoCategoryRaw): CategorySummary {
  return {
    id: raw.Id,
    name: raw.Name,
    parentId: raw.ParentCategoryId,
    subcategoriesCount: raw.Subcategories?.length ?? 0,
  };
}
