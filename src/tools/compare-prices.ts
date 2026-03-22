import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CeneoProvider } from '../ceneo/provider.js';
import { ToolError } from '../lib/errors.js';

const DESCRIPTION = `Compare prices across multiple Ceneo products side-by-side.
Returns the cheapest offer (price + delivery) for each product. Max 5 products per call.
Use product IDs from ceneo_search_products.`;

const schema = {
  product_ids: z
    .array(z.number().int().positive())
    .min(1)
    .max(5)
    .describe('Array of Ceneo product IDs to compare (1-5)'),
};

interface ProductComparison {
  productId: number;
  cheapestPrice: number | null;
  cheapestDelivery: number | null;
  cheapestTotal: number | null;
  cheapestShop: string | null;
  offerCount: number;
}

export function registerComparePrices(server: McpServer, provider: CeneoProvider): void {
  server.tool('ceneo_compare_prices', DESCRIPTION, schema, async (params) => {
    try {
      const results = await Promise.all(
        params.product_ids.map(async (productId): Promise<ProductComparison> => {
          try {
            const offersResult = await provider.getProductOffers(productId);
            const offers = offersResult.offers;

            if (offers.length === 0) {
              return {
                productId,
                cheapestPrice: null,
                cheapestDelivery: null,
                cheapestTotal: null,
                cheapestShop: null,
                offerCount: 0,
              };
            }

            const cheapest = offers.reduce((min, o) => (o.totalCost < min.totalCost ? o : min), offers[0]);

            return {
              productId,
              cheapestPrice: cheapest.price,
              cheapestDelivery: cheapest.deliveryCost,
              cheapestTotal: cheapest.totalCost,
              cheapestShop: cheapest.shopName,
              offerCount: offersResult.totalOffers,
            };
          } catch {
            return {
              productId,
              cheapestPrice: null,
              cheapestDelivery: null,
              cheapestTotal: null,
              cheapestShop: null,
              offerCount: 0,
            };
          }
        }),
      );

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ comparison: results }),
          },
        ],
      };
    } catch (err) {
      if (err instanceof ToolError) return err.toToolResult();
      throw err;
    }
  });
}
