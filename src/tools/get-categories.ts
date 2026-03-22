import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CeneoProvider } from '../ceneo/provider.js';
import { ToolError } from '../lib/errors.js';

const DESCRIPTION = `Browse Ceneo category tree. Use without parameters to get top-level categories.
Provide parent_id to drill into subcategories. Use search to filter categories by name.`;

const schema = {
  parent_id: z.number().int().positive().optional().describe('Parent category ID to get subcategories'),
  search: z.string().optional().describe('Filter categories by name (case-insensitive)'),
};

export function registerGetCategories(server: McpServer, provider: CeneoProvider): void {
  server.tool('ceneo_get_categories', DESCRIPTION, schema, async (params) => {
    try {
      const result = await provider.getCategories(params.parent_id, params.search);

      if (result.categories.length === 0) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'NO_RESULTS', message: 'No categories found.' }) }],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              categories: result.categories,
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
