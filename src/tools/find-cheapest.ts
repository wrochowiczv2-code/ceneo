import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CeneoProvider } from '../ceneo/provider.js';
import { ToolError } from '../lib/errors.js';
import type { OfferSummary } from '../ceneo/types.js';

const DESCRIPTION = `Find the absolute cheapest offer for a product query, including delivery costs.
Searches Ceneo, fetches offers for top 5 results, and returns the single cheapest option.
Use this when the user wants to find the best deal. Data freshness: ~20 minutes.`;

const schema = {
  query: z.string().min(1).describe('Product search text (e.g. "AirPods Pro", "Samsung Galaxy S24")'),
  include_delivery: z.boolean().default(true).describe('Include delivery cost in total price calculation (default: true)'),
};

interface CheapestResult {
  productId: number;
  productName: string;
  offer: OfferSummary;
  comparedProducts: number;
  comparedOffers: number;
}

export function registerFindCheapest(server: McpServer, provider: CeneoProvider): void {
  server.tool('ceneo_find_cheapest', DESCRIPTION, schema, async (params) => {
    try {
      const searchResult = await provider.searchProducts({
        query: params.query,
        pageSize: 5,
      });

      if (searchResult.products.length === 0) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'NO_RESULTS', message: `No products found for "${params.query}".` }) }],
          isError: true,
        };
      }

      const allOffers: Array<{ productId: number; productName: string; offer: OfferSummary }> = [];
      let totalOffers = 0;

      const offerResults = await Promise.all(
        searchResult.products.map(async (product) => {
          try {
            const result = await provider.getProductOffers(product.id);
            return { product, offers: result.offers, total: result.totalOffers };
          } catch {
            return { product, offers: [], total: 0 };
          }
        }),
      );

      for (const { product, offers, total } of offerResults) {
        totalOffers += total;
        for (const offer of offers) {
          if (offer.inStock) {
            allOffers.push({
              productId: product.id,
              productName: product.name,
              offer,
            });
          }
        }
      }

      if (allOffers.length === 0) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'NO_RESULTS', message: `No in-stock offers found for "${params.query}".` }) }],
          isError: true,
        };
      }

      allOffers.sort((a, b) => {
        const costA = params.include_delivery ? a.offer.totalCost : a.offer.price;
        const costB = params.include_delivery ? b.offer.totalCost : b.offer.price;
        return costA - costB;
      });

      const cheapest = allOffers[0];

      const result: CheapestResult = {
        productId: cheapest.productId,
        productName: cheapest.productName,
        offer: cheapest.offer,
        comparedProducts: searchResult.products.length,
        comparedOffers: totalOffers,
      };

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              cheapest: result,
              includesDelivery: params.include_delivery,
              note: 'Prices may vary. Data freshness: ~20 minutes.',
            }),
          },
        ],
      };
    } catch (err) {
      if (err instanceof ToolError) return err.toToolResult();
      throw err;
    }
  });
}
