import { memo, useState } from 'react';
import Image from 'next/image';
import { ArrowUpRightIcon } from 'lucide-react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@m-nav/ui/components/card';

function SiteIcon({ host, title }: { host: string; title: string }) {
  const [failed, setFailed] = useState(false);
  if (!host || failed) {
    return (
      <span
        aria-hidden
        className='grid size-5 shrink-0 place-items-center rounded-sm bg-muted text-xs'
      >
        {Array.from(title)[0]?.toUpperCase()}
      </span>
    );
  }
  return (
    <Image
      src={`/favicon/${encodeURIComponent(host)}`}
      alt=''
      width={20}
      height={20}
      className='size-5 shrink-0 rounded-sm object-contain'
      unoptimized
      onError={() => setFailed(true)}
    />
  );
}

export const SiteCard = memo(function SiteCard({
  title,
  description,
  host,
  href,
}: {
  title: string;
  description: string;
  host: string;
  href: string | null;
}) {
  const card = (
    <Card className='h-full min-w-0 rounded-sm shadow-none transition-shadow group-hover:shadow-md'>
      <CardHeader className='[overflow-wrap:anywhere]'>
        <CardTitle className='flex min-h-8 items-center gap-2'>
          <SiteIcon key={host} host={host} title={title} />
          <span title={title} className='min-w-0 line-clamp-2 leading-snug'>
            {title}
          </span>
          {href && (
            <ArrowUpRightIcon
              aria-hidden
              className='ml-auto size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground group-focus-visible:text-foreground'
            />
          )}
        </CardTitle>
        {description && (
          <CardDescription title={description} className='line-clamp-3'>
            {description}
          </CardDescription>
        )}
        {!href && <CardDescription>链接不可用</CardDescription>}
      </CardHeader>
    </Card>
  );

  if (!href) return card;
  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className='group block min-w-0 rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring'
    >
      {card}
      <span className='sr-only'>在新标签页打开</span>
    </a>
  );
});
