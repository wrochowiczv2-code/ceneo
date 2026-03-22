export interface CursorPayload {
  pageIndex: number;
  pageSize: number;
}

export const DEFAULT_PAGE_SIZE = 20;

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

export function decodeCursor(cursor: string): CursorPayload {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'));
    if (typeof parsed.pageIndex !== 'number' || typeof parsed.pageSize !== 'number') {
      throw new Error('Invalid cursor structure');
    }
    return parsed as CursorPayload;
  } catch {
    throw new Error('Invalid pagination cursor');
  }
}

export function buildNextCursor(
  currentPageIndex: number,
  pageSize: number,
  totalResults: number,
): string | null {
  const nextIndex = currentPageIndex + 1;
  if (nextIndex * pageSize >= totalResults) {
    return null;
  }
  return encodeCursor({ pageIndex: nextIndex, pageSize });
}
