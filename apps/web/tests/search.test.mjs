import assert from 'node:assert/strict';
import test from 'node:test';
import { indexSites, searchSites } from '../lib/search.ts';

const entry = (title, link, description = '') => ({ title, link, description });
const groups = indexSites({
  Tools: [
    entry('Example site', 'https://example.com/docs', '文档导航'),
    entry('Second', 'https://two.example.org'),
  ],
  ['__proto__']: [entry('Third', 'https://third.example.org', 'example')],
});
const titles = (query) =>
  searchSites(groups, query).flatMap((group) =>
    group.sites.map((site) => site.item.title),
  );

test('normalizes whitespace and case, searches metadata, categories and domains', () => {
  assert.deepEqual(titles('  EXample   '), ['Example site', 'Second', 'Third']);
  assert.deepEqual(titles('EXAMPLE.COM'), ['Example site']);
  assert.deepEqual(titles('文档'), ['Example site']);
  assert.deepEqual(titles(' tOoLS '), ['Example site', 'Second']);
  assert.deepEqual(titles('third'), ['Third']);
  assert.deepEqual(titles('__proto__'), ['Third']);
  assert.deepEqual(titles('missing'), []);
  assert.equal(searchSites(groups, '   '), groups);
});

test('only complete HTTP(S) links without credentials are actionable', () => {
  const links = [
    '',
    'no address',
    '//example.org',
    'https://',
    'mailto:user@example.org',
    'javascript:void(0)',
    'https://user@example.org',
    ' http://example.org/path ',
  ];
  const indexed = indexSites({
    Tools: links.map((link) => entry('title', link)),
  });
  const sites = indexed[0].sites;
  assert.ok(
    sites.slice(0, -1).every((site) => site.href === null && !site.host),
  );
  assert.equal(sites.at(-1).href, 'http://example.org/path');
  assert.equal(sites.at(-1).host, 'example.org');
});
