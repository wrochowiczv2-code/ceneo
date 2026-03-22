import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createProvider } from './ceneo/provider.js';
import { registerAllTools } from './tools/register.js';
import { config } from './config.js';

const server = new McpServer({
  name: 'ceneo-mcp',
  version: '0.1.0',
});

const provider = createProvider();
registerAllTools(server, provider);

const transport = new StdioServerTransport();
await server.connect(transport);

console.error(`[ceneo-mcp] Started in ${config.mode} mode`);
