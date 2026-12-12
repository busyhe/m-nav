import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllPageIds, parsePageData } from '../lib/notion-data.ts';
import { createPageReader } from '../lib/notion.ts';

const rootId = '192bba2b-2ae7-806b-b290-c70c06dc0447';
const box = (value, nested) =>
  nested
    ? { spaceId: 'space', value: { value, role: 'reader' } }
    : { value, role: 'reader' };

function fixture(nested) {
  return {
    block: {
      [rootId]: box(
        {
          id: rootId,
          type: 'collection_view_page',
          view_ids: ['view'],
          format: {
            collection_pointer: { id: 'collection' },
            seo_description: 'Description',
          },
        },
        nested,
      ),
      item: box(
        {
          id: 'item',
          type: 'page',
          alive: true,
          properties: {
            title: [['Example'], [' site']],
            url: [['https://example.com']],
            category: [['Tools']],
          },
        },
        nested,
      ),
    },
    collection: {
      unrelated: box(
        { id: 'unrelated', name: [['Wrong database']], schema: {} },
        nested,
      ),
      collection: box(
        {
          id: 'collection',
          name: [['Navigation']],
          schema: {
            title: { name: 'Name', type: 'title' },
            url: { name: 'URL', type: 'url' },
            category: { name: 'Category', type: 'text' },
          },
        },
        nested,
      ),
    },
    collection_view: {
      view: box({ id: 'view', type: 'table', page_sort: ['stale'] }, nested),
    },
    collection_query: {
      collection: {
        view: { collection_group_results: { blockIds: ['item'] } },
      },
    },
  };
}

for (const nested of [false, true]) {
  test(`parses ${nested ? 'nested' : 'legacy'} records and uses the root database`, () => {
    const data = parsePageData(fixture(nested), rootId);
    assert.equal(data.title, 'Navigation');
    assert.equal(data.description, 'Description');
    assert.deepEqual(data.items.Tools, [
      {
        id: 'item',
        title: 'Example site',
        description: '',
        link: 'https://example.com',
        type: 'Tools',
      },
    ]);
  });
}

test('empty query results do not resurrect stale page_sort entries', () => {
  const map = fixture(true);
  map.collection_query.collection.view.collection_group_results.blockIds = [];
  assert.deepEqual(parsePageData(map, rootId).items, {});
});

test('grouped results are deduplicated without mixing other views', () => {
  assert.deepEqual(
    getAllPageIds(
      {
        collection: {
          view: {
            'results:text:Tools': { blockIds: ['one', 'two'] },
            'results:text:Docs': { blockIds: ['two', 'three'] },
          },
          other: { collection_group_results: { blockIds: ['hidden'] } },
        },
      },
      'collection',
      {},
      ['view', 'other'],
    ),
    ['one', 'two', 'three'],
  );
});

test('page_sort fallback supports both record formats and stays within the selected view', () => {
  for (const nested of [false, true]) {
    assert.deepEqual(
      getAllPageIds(
        {},
        'collection',
        {
          view: box({ id: 'view', page_sort: ['one', 'one', 'two'] }, nested),
          other: box({ id: 'other', page_sort: ['hidden'] }, nested),
        },
        ['view'],
      ),
      ['one', 'two'],
    );
  }
});

test('missing rows fail visibly instead of silently rendering an incomplete database', () => {
  const map = fixture(true);
  delete map.block.item;
  assert.throws(
    () => parsePageData(map, rootId),
    /Missing Notion database item/,
  );
});

test('category names that match Object prototype keys remain serializable', () => {
  const map = fixture(false);
  map.block.item.value.properties.category = [['__proto__']];
  const data = parsePageData(map, rootId);
  assert.equal(data.items.__proto__[0].title, 'Example site');
  assert.equal(Object.getPrototypeOf(data.items), Object.prototype);
});

test('reads the configured root, preserves the source and skips deleted items', () => {
  const map = fixture(true);
  map.block = {
    other: box({ id: 'other', properties: { title: [['Wrong title']] } }, true),
    ...map.block,
  };
  map.block.item.value.value.alive = false;
  const before = globalThis.structuredClone(map);
  const page = parsePageData(map, rootId);
  assert.equal(page.title, 'Navigation');
  assert.deepEqual(page.items, {});
  assert.deepEqual(map, before);
});

test('public reads share one in-flight request and expire after 60 seconds', async () => {
  let now = 100;
  let calls = 0;
  const read = createPageReader(
    {
      async getPage(id) {
        calls++;
        const map = fixture(true);
        map.block[id] = map.block[rootId];
        return map;
      },
    },
    { clock: { now: () => now } },
  );
  const pages = await Promise.all(
    Array.from({ length: 10 }, () => read(rootId)),
  );
  assert.equal(calls, 1);
  now += 59_999;
  assert.equal(await read(rootId), pages[0]);
  await read('other');
  assert.equal(calls, 2);
  now += 2;
  assert.notEqual(await read(rootId), pages[0]);
  assert.equal(calls, 3);
});

test('an upstream failure or an incomplete response does not poison the cache', async () => {
  let calls = 0;
  const read = createPageReader({
    async getPage() {
      calls++;
      if (calls === 1) throw new Error('temporary failure');
      const map = fixture(false);
      if (calls === 2) delete map.block.item;
      return map;
    },
  });
  await assert.rejects(read(rootId), /temporary failure/);
  await assert.rejects(read(rootId), /Missing Notion database item/);
  assert.equal((await read(rootId)).title, 'Navigation');
  await read(rootId);
  assert.equal(calls, 3);
});

test('private, disabled and invalid TTL configurations bypass shared reads', async () => {
  for (const options of [
    { token: 'test' },
    { ttlSeconds: '0' },
    { ttlSeconds: '-1' },
    { ttlSeconds: 'invalid' },
  ]) {
    let calls = 0;
    const read = createPageReader(
      {
        async getPage() {
          calls++;
          return fixture(false);
        },
      },
      options,
    );
    await Promise.all([read(rootId), read(rootId)]);
    await read(rootId);
    assert.equal(calls, 3);
  }
});
