import type { DatabaseItem, PageData } from './notion-data';

function parseLink(link: string) {
  const raw = link.trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    const url = new URL(raw);
    return url.username || url.password ? null : url;
  } catch {
    return null;
  }
}

function indexSite(item: DatabaseItem) {
  const url = parseLink(item.link);
  const host = url?.hostname ?? '';
  return {
    item,
    host,
    href: url?.href ?? null,
    keywords: `${item.title}\n${item.description}\n${host}`.toLowerCase(),
  };
}

export function indexSites(items: PageData['items']) {
  return Object.entries(items).map(([type, entries]) => ({
    type,
    category: type.toLowerCase(),
    sites: entries.map(indexSite),
  }));
}

export function searchSites(
  groups: ReturnType<typeof indexSites>,
  input: string,
) {
  const query = input.trim().toLowerCase();
  if (!query) return groups;
  const matches: typeof groups = [];
  for (const group of groups) {
    if (group.category.includes(query)) {
      matches.push(group);
      continue;
    }
    const sites = group.sites.filter((site) => site.keywords.includes(query));
    if (sites.length) matches.push({ ...group, sites });
  }
  return matches;
}
