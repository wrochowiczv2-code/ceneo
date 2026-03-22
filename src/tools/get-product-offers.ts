import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CeneoProvider } from '../ceneo/provider.js';
import { ToolError } from '../lib/errors.js';

const DESCRIPTION = `Get detailed shop offers for a specific Ceneo product. Returns price, delivery cost, total cost, stock status, and shop URL.
Use product IDs from ceneo_search_products. Data freshness: ~20 minutes.
Returns up to 20 cheapest offers sorted by price ascending.`;

const schema = {
  product_id: z.number().int().positive().describe('Ceneo product ID from search results'),
};

export function registerGetProductOffers(server: McpServer, provider: CeneoProvider): void {
  server.tool('ceneo_get_product_offers', DESCRIPTION, schema, async (params) => {
    try {
      const result = await provider.getProductOffers(params.product_id);

      if (result.offers.length === 0) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'NO_RESULTS', message: `No offers found for product ID ${params.product_id}.` }) }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              offers: result.offers,
              totalOffers: result.totalOffers,
              truncated: result.truncated,
              rateLimit: result.rateLimit,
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
