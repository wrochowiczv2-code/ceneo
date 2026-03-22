import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

const DESCRIPTION = `Check price history for a Ceneo product.
Note: The Ceneo Partner API does not provide historical price data.
This tool will suggest alternative ways to view price history.`;

const schema = {
  product_id: z.number().int().positive().describe('Ceneo product ID'),
};

export function registerPriceHistory(server: McpServer): void {
  server.tool('ceneo_price_history', DESCRIPTION, schema, async (params) => {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            available: false,
            productId: params.product_id,
            message:
              'Price history is not available through the Ceneo Partner API. To view price history charts, visit the product page directly on ceneo.pl.',
            suggestion: `Visit https://www.ceneo.pl/product/${params.product_id} to see the price history chart on the product page.`,
          }),
        },
      ],
    };
  });
}
