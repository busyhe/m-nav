import { LRUCache } from 'lru-cache';
import { NotionAPI } from 'notion-client';
import { parsePageId } from 'notion-utils';
import { cache } from 'react';
import { parsePageData, type PageData } from './notion-data.ts';

export function createPageReader(
  client: Pick<NotionAPI, 'getPage'>,
  {
    token,
    ttlSeconds = '60',
    clock = performance,
  }: {
    token?: string;
    ttlSeconds?: string;
    clock?: Pick<Performance, 'now'>;
  } = {},
) {
  async function read(pageId: string) {
    const recordMap = await client.getPage(pageId, {
      fetchCollections: true,
      fetchMissingBlocks: true,
      throwOnCollectionErrors: true,
      signFileUrls: false,
    });
    return parsePageData(recordMap, pageId);
  }

  const ttl = Number(ttlSeconds) * 1000;
  if (token || !Number.isSafeInteger(ttl) || ttl <= 0) return read;

  // Coalesce concurrent public reads. Rejections are never stored as page data.
  const pages = new LRUCache<string, PageData>({
    max: 4,
    ttl,
    ttlResolution: 0,
    perf: clock,
    fetchMethod: read,
  });
  return (pageId: string) => pages.forceFetch(pageId);
}

const token = process.env.NOTION_TOKEN;
const readPage = createPageReader(
  new NotionAPI({
    authToken: token,
    userTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }),
  { token, ttlSeconds: process.env.NOTION_CACHE_TTL_SECONDS },
);

// Metadata and content always share the current render's read, including private pages.
export const getPageData = cache(async () => {
  const configured = process.env.NOTION_PAGE_ID;
  if (!configured)
    throw new Error('NOTION_PAGE_ID is not defined in environment variables');
  const pageId = parsePageId(configured);
  if (!pageId)
    throw new Error('NOTION_PAGE_ID must be a valid Notion page ID or URL');
  return readPage(pageId);
});
