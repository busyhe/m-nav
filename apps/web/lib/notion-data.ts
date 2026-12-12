import type { Collection, ExtendedRecordMap, PropertyMap } from 'notion-types';
import {
  getBlockCollectionId,
  getBlockTitle,
  getBlockValue,
  getTextContent,
} from 'notion-utils';

export interface DatabaseItem {
  id: string;
  title: string;
  description: string;
  link: string;
  type: string;
}

export interface PageData {
  title: string;
  description: string;
  items: Record<string, DatabaseItem[]>;
}

// Only use page_sort when a view has no query result, even an empty one.
export function getAllPageIds(
  collectionQuery: ExtendedRecordMap['collection_query'] | undefined,
  collectionId: string | undefined,
  collectionView: ExtendedRecordMap['collection_view'] | undefined,
  viewIds: string[] | undefined,
): string[] {
  const queries = collectionId ? collectionQuery?.[collectionId] : undefined;
  const selected = viewIds?.length
    ? viewIds.slice(0, 1)
    : Object.keys(queries ?? {});
  const ids = new Set<string>();
  let hasResults = false;
  const addIds = (values: unknown) => {
    if (!Array.isArray(values)) return;
    hasResults = true;
    for (const id of values) {
      if (typeof id === 'string') ids.add(id);
    }
  };

  for (const viewId of selected) {
    const query = queries?.[viewId];
    addIds(query?.blockIds);
    const reducers: unknown[] = Object.values(query ?? {});
    for (const reducer of reducers) {
      if (reducer && typeof reducer === 'object' && 'blockIds' in reducer) {
        addIds(reducer.blockIds);
      }
    }
  }

  if (!hasResults) {
    for (const viewId of selected) {
      const view = getBlockValue(collectionView?.[viewId]);
      if (view && 'page_sort' in view) addIds(view.page_sort);
    }
  }
  return [...ids];
}

// Resolve aliases once per database. Skip unrelated columns on each row.
function createItemReader(schema: Collection['schema']) {
  const columns = new Map(
    Object.entries(schema).map(([key, field]) => [
      field.name?.toLowerCase(),
      key,
    ]),
  );
  return (id: string, properties?: PropertyMap): DatabaseItem => {
    const read = (name: string) => {
      const key = columns.get(name);
      return key ? getTextContent(properties?.[key]) : '';
    };
    return {
      id,
      title: read('title') || read('name'),
      description: read('description') || read('desc'),
      link: read('link') || read('url'),
      type: read('type') || read('category') || 'other',
    };
  };
}

export function parsePageData(
  recordMap: ExtendedRecordMap,
  pageId: string,
): PageData {
  // getBlockValue unwraps both legacy and nested records without mutating the input.
  const root = getBlockValue(recordMap.block[pageId]);
  if (!root) throw new Error('The configured Notion page is unavailable');
  const collectionId =
    getBlockCollectionId(root, recordMap) ||
    Object.keys(recordMap.collection)[0];
  const collection = collectionId
    ? getBlockValue(recordMap.collection[collectionId])
    : undefined;
  if (!collection) throw new Error('No accessible Notion database was found');

  const pageIds = getAllPageIds(
    recordMap.collection_query,
    collectionId,
    recordMap.collection_view,
    'view_ids' in root ? root.view_ids : undefined,
  );
  const readItem = createItemReader(collection.schema);
  const items = new Map<string, DatabaseItem[]>();
  for (const id of pageIds) {
    const row = getBlockValue(recordMap.block[id]);
    if (!row) throw new Error(`Missing Notion database item: ${id}`);
    if (row.alive === false) continue;
    const item = readItem(id, row.properties as PropertyMap | undefined);
    const group = items.get(item.type) ?? [];
    group.push(item);
    items.set(item.type, group);
  }

  const format = root.format as { seo_description?: unknown } | undefined;
  return {
    title:
      getBlockTitle(root, recordMap) ||
      getTextContent(collection.name) ||
      'Navigation',
    description:
      typeof format?.seo_description === 'string' ? format.seo_description : '',
    items: Object.fromEntries(items),
  };
}
