import dns from 'node:dns';
import type { IncomingMessage } from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import ipaddr from 'ipaddr.js';
import { LRUCache } from 'lru-cache';

const MAX_BYTES = 128 * 1024;
const DAY = 86_400;
const RETRY_AFTER = 60;

type Icon = { bytes: Buffer; contentType: string; maxAge: number };

function isHostname(host: string) {
  return (
    host.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
      host,
    ) &&
    !/\.(?:localhost|local|internal|home\.arpa|invalid|test|onion)$/.test(host)
  );
}

function isPublic(address: string) {
  if (!ipaddr.isValid(address)) return false;
  const ip = ipaddr.parse(address);
  return (
    ip.range() === 'unicast' &&
    (ip.kind() === 'ipv4' || /^[23][0-9a-f]{3}:/i.test(address))
  );
}

// Check the addresses in the socket's own lookup. Never resolve the host again
// between validation and connecting, including when Node selects a family.
const publicLookup: LookupFunction = (host, options, callback) => {
  dns.lookup(host, { all: true }, (error, addresses) => {
    if (error) return callback(error, '');
    const first = addresses[0];
    if (!first || addresses.some(({ address }) => !isPublic(address))) {
      return callback(new Error('No public icon address'), '');
    }
    if (options.all) callback(null, addresses);
    else callback(null, first.address, first.family);
  });
};

const formats = new Map([
  ['image/x-icon', [0, 0, 1, 0]],
  ['image/vnd.microsoft.icon', [0, 0, 1, 0]],
  ['image/png', [137, 80, 78, 71, 13, 10, 26, 10]],
  ['image/jpeg', [255, 216, 255]],
  ['image/gif', [71, 73, 70, 56]],
]);

async function readImage(response: IncomingMessage): Promise<Icon> {
  const contentType =
    response.headers['content-type']?.split(';')[0]?.trim().toLowerCase() ?? '';
  const signature = formats.get(contentType);
  if (
    response.statusCode !== 200 ||
    !signature ||
    Number(response.headers['content-length']) > MAX_BYTES
  ) {
    response.destroy();
    throw new Error('Unexpected icon response');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Icon too large');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  if (!signature.every((byte, index) => bytes[index] === byte)) {
    throw new Error('Invalid icon type');
  }
  return { bytes, contentType, maxAge: DAY };
}

function requestIcon(host: string, signal: AbortSignal) {
  return new Promise<Icon>((resolve, reject) => {
    // Use a fixed HTTPS path. No forwarded headers, HTML scraping or redirects.
    const request = https.get(
      {
        hostname: host,
        path: '/favicon.ico',
        agent: false,
        lookup: publicLookup,
        headers: { Accept: [...formats.keys()].join(', ') },
        signal,
      },
      (response) => resolve(readImage(response)),
    );
    request.on('error', reject);
  });
}

function placeholder(host: string): Icon {
  const letter = /^[a-z0-9]/.test(host) ? host.charAt(0).toUpperCase() : '?';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <rect width="32" height="32" rx="6" fill="#e4e4e7"/>
    <text x="16" y="23" font-size="20" text-anchor="middle" font-family="sans-serif" fill="#3f3f46">${letter}</text>
  </svg>`;
  return {
    bytes: Buffer.from(svg),
    contentType: 'image/svg+xml',
    maxAge: RETRY_AFTER,
  };
}

let active = 0;
const icons = new LRUCache<string, Icon>({
  max: 256,
  ttl: DAY * 1000,
  async fetchMethod(host, _previous, { signal, options }) {
    if (active >= 32) return undefined;
    active++;
    try {
      return await requestIcon(
        host,
        AbortSignal.any([signal, AbortSignal.timeout(3000)]),
      );
    } catch {
      options.ttl = RETRY_AFTER * 1000;
      return placeholder(host);
    } finally {
      active--;
    }
  },
});

export async function faviconResponse(domain: string) {
  const host = domain.toLowerCase();
  const cached = isHostname(host) ? await icons.fetch(host) : undefined;
  const icon = cached ?? placeholder(host);
  return new Response(new Uint8Array(icon.bytes), {
    headers: {
      'Cache-Control': `public, max-age=${icon.maxAge}`,
      'Content-Type': icon.contentType,
      'Content-Length': String(icon.bytes.length),
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
