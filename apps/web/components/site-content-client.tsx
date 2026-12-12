'use client';

import { memo, useDeferredValue, useEffect, useMemo } from 'react';
import type { PageData } from '@/lib/notion-data';
import { indexSites, searchSites } from '@/lib/search';
import { SiteCard } from './site-card';
import { useSearchContext } from './search-context';
import { useSiteTitle } from './site-title-context';

export function SiteContentClient({ siteData }: { siteData: PageData }) {
  const { searchQuery } = useSearchContext();
  const query = useDeferredValue(searchQuery.trim());
  const { setTitle } = useSiteTitle();

  useEffect(() => {
    if (siteData.title) setTitle(siteData.title);
  }, [siteData.title, setTitle]);

  return <SiteResults items={siteData.items} query={query} />;
}

const SiteResults = memo(function SiteResults({
  items,
  query,
}: {
  items: PageData['items'];
  query: string;
}) {
  const groups = useMemo(() => indexSites(items), [items]);
  const matches = searchSites(groups, query);
  if (!matches.length) {
    return (
      <p
        role='status'
        className='text-center py-8 text-muted-foreground break-words'
      >
        {query ? `没有找到与 “${query}” 相关的结果` : '暂无导航内容'}
      </p>
    );
  }

  return matches.map(({ type, sites }) => (
    <section key={type} id={type} className='mb-8 scroll-mt-24 sm:scroll-mt-20'>
      <h2 className='text-xl font-semibold mb-4 capitalize group relative break-words'>
        <a
          href={`#${encodeURIComponent(type)}`}
          aria-label={`跳转到 ${type}`}
          className='opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity text-muted-foreground hover:text-foreground absolute -left-4'
        >
          #
        </a>
        {type}
      </h2>
      <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
        {sites.map(({ item, host, href }) => (
          <SiteCard
            key={item.id}
            title={item.title || host || '未命名网站'}
            description={item.description}
            host={host}
            href={href}
          />
        ))}
      </div>
    </section>
  ));
});
