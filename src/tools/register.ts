import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CeneoProvider } from '../ceneo/provider.js';
import { registerSearchProducts } from './search-products.js';
import { registerGetProductOffers } from './get-product-offers.js';
import { registerGetCategories } from './get-categories.js';
import { registerComparePrices } from './compare-prices.js';
import { registerPriceHistory } from './price-history.js';
import { registerFindCheapest } from './find-cheapest.js';

export function registerAllTools(server: McpServer, provider: CeneoProvider): void {
  registerSearchProducts(server, provider);
  registerGetProductOffers(server, provider);
  registerGetCategories(server, provider);
  registerComparePrices(server, provider);
  registerPriceHistory(server);
  registerFindCheapest(server, provider);
}
