import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import dns from 'node:dns';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import https from 'node:https';
import { Readable } from 'node:stream';
import test from 'node:test';
import { GET } from '../app/favicon/[domain]/route.ts';

const png = readFileSync(new URL('../public/logo.png', import.meta.url));
const request = new Request('https://nav.example.org/favicon/site', {
  headers: { Cookie: 'test-only', Authorization: 'test-only' },
});
const icon = (domain) => GET(request, { params: Promise.resolve({ domain }) });

function mockResponse(
  t,
  { status = 200, type = 'image/png', body = [png], headers } = {},
) {
  return t.mock.method(https, 'get', (_options, respond) => {
    const response = Readable.from(body);
    response.statusCode = status;
    response.headers = { 'content-type': type, ...headers };
    respond(response);
    return new EventEmitter();
  });
}

test('one fixed HTTPS request per host, with no visitor headers and independent response bodies', async (t) => {
  const get = mockResponse(t);
  const results = await Promise.all([
    icon('Site.example.org'),
    icon('site.example.org'),
  ]);
  results.push(await icon('site.example.org'));
  assert.equal(get.mock.callCount(), 1);
  const [options] = get.mock.calls[0].arguments;
  assert.equal(options.hostname, 'site.example.org');
  assert.equal(options.path, '/favicon.ico');
  assert.deepEqual(Object.keys(options.headers), ['Accept']);
  for (const result of results) {
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), png);
  }
});

test('malformed or local hostnames never open a connection', async (t) => {
  const get = mockResponse(t);
  for (const host of [
    'localhost',
    'printer.local',
    '127.0.0.1',
    'https://example.org',
    'example.org:8080',
    '<invalid>',
  ]) {
    const result = await icon(host);
    assert.equal(result.headers.get('content-type'), 'image/svg+xml');
    assert.doesNotMatch(await result.text(), /<invalid>/);
  }
  assert.equal(get.mock.callCount(), 0);
});

test('socket lookup accepts only public results and rejects mixed addresses', async (t) => {
  const get = mockResponse(t);
  await icon('lookup.example.org');
  const { lookup } = get.mock.calls[0].arguments[0];
  const records = [{ address: '1.1.1.1', family: 4 }];
  t.mock.method(dns, 'lookup', (_host, _options, done) => done(null, records));
  const resolve = (all) =>
    new Promise((ok, fail) => {
      lookup('lookup.example.org', { all }, (error, addresses) =>
        error ? fail(error) : ok(addresses),
      );
    });
  assert.equal(await resolve(false), '1.1.1.1');
  assert.deepEqual(await resolve(true), records);
  for (const address of ['::1', '192.168.1.1', 'fe80::1', '::ffff:127.0.0.1']) {
    records[1] = { address, family: address.includes(':') ? 6 : 4 };
    await assert.rejects(resolve(true), /public/);
  }
});

for (const [name, options] of Object.entries({
  redirect: {
    status: 302,
    headers: { location: 'https://other.example.org/' },
  },
  invalid: { body: [Buffer.from('not an image')] },
  html: { type: 'text/html' },
  declared: { headers: { 'content-length': '150000' } },
  streamed: { body: [png, Buffer.alloc(128 * 1024)] },
})) {
  test(`${name} response yields a short-lived local placeholder`, async (t) => {
    const get = mockResponse(t, options);
    const response = await icon(`${name}.example.org`);
    assert.equal(get.mock.callCount(), 1);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=60');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(
      await response.text(),
      new RegExp(`>${name[0].toUpperCase()}</text>`),
    );
  });
}

test('a stalled request is aborted and the placeholder is reusable', async (t) => {
  const timer = new globalThis.AbortController();
  const timeout = t.mock.method(
    globalThis.AbortSignal,
    'timeout',
    () => timer.signal,
  );
  const get = t.mock.method(https, 'get', ({ signal }) => {
    const pending = new EventEmitter();
    signal.addEventListener('abort', () =>
      pending.emit('error', signal.reason),
    );
    return pending;
  });
  const pending = icon('timeout.example.org');
  await Promise.resolve();
  timer.abort();
  assert.match(await (await pending).text(), />T<\/text>/);
  assert.equal(timeout.mock.calls[0].arguments[0], 3000);
  await icon('timeout.example.org');
  assert.equal(get.mock.callCount(), 1);
});
