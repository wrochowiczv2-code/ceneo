import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

export type ErrorCategory = 'CLIENT_ERROR' | 'SERVER_ERROR' | 'EXTERNAL_ERROR';

export interface McpToolError {
  category: ErrorCategory;
  code: string;
  message: string;
  retryAfter?: number;
}

export class ToolError extends Error {
  constructor(
    public readonly category: ErrorCategory,
    public readonly code: string,
    message: string,
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ToolError';
  }

  toToolResult(): CallToolResult {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            error: this.category,
            code: this.code,
            message: this.message,
            ...(this.retryAfter !== undefined && { retry_after: this.retryAfter }),
          }),
        },
      ],
      isError: true,
    };
  }
}

export function clientError(code: string, message: string): ToolError {
  return new ToolError('CLIENT_ERROR', code, message);
}

export function serverError(code: string, message: string): ToolError {
  return new ToolError('SERVER_ERROR', code, message);
}

export function externalError(code: string, message: string, retryAfter?: number): ToolError {
  return new ToolError('EXTERNAL_ERROR', code, message, retryAfter);
}

export function noResultsError(message: string): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify({ error: 'NO_RESULTS', message }) }],
    isError: true,
  };
}
