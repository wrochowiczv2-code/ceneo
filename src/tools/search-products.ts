import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CeneoProvider } from '../ceneo/provider.js';
import { ToolError } from '../lib/errors.js';
import { decodeCursor, buildNextCursor, DEFAULT_PAGE_SIZE } from '../lib/pagination.js';

const DESCRIPTION = `Search Ceneo product database by text query. Returns product IDs, names, prices, and ratings.
Use this to find products before fetching detailed offers. Data freshness: ~20 minutes.
Do NOT use this tool to check delivery costs — use ceneo_get_product_offers for that.`;

const schema = {
  query: z.string().min(1).describe('Product search text (e.g. "iPhone 15", "laptop gamingowy")'),
  min_price: z.number().positive().optional().describe('Minimum price filter in PLN'),
  max_price: z.number().positive().optional().describe('Maximum price filter in PLN'),
  category_id: z.number().int().positive().optional().describe('Ceneo category ID to narrow search'),
  cursor: z.string().optional().describe('Pagination cursor from previous results. Do not modify this value.'),
};

export function registerSearchProducts(server: McpServer, provider: CeneoProvider): void {
  server.tool('ceneo_search_products', DESCRIPTION, schema, async (params) => {
    try {
      let pageIndex = 0;
      let pageSize = DEFAULT_PAGE_SIZE;

      if (params.cursor) {
        const decoded = decodeCursor(params.cursor);
        pageIndex = decoded.pageIndex;
        pageSize = decoded.pageSize;
      }

      const result = await provider.searchProducts({
        query: params.query,
        minPrice: params.min_price,
        maxPrice: params.max_price,
        categoryId: params.category_id,
        pageIndex,
        pageSize,
      });

      if (result.products.length === 0) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'NO_RESULTS', message: `No products found for query "${params.query}".` }) }],
          isError: true,
        };
      }

      const nextCursor = buildNextCursor(pageIndex, pageSize, result.total);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              products: result.products,
              total: result.total,
              page: pageIndex + 1,
              ...(nextCursor && { nextCursor }),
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
