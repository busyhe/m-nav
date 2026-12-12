import Link from 'next/link';

import { siteConfig } from '@/config/site';
import { MainNav } from '@/components/header/main-nav';
import { ModeSwitcher } from '@/components/header/mode-switcher';
import { Button } from '@m-nav/ui/components/button';
import { Github } from 'lucide-react';
import { Search } from './header/Search';

export function SiteHeader({ title }: { title?: string }) {
  return (
    <header className='border-grid sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60'>
      <div className='container-wrapper'>
        <div className='container flex min-h-14 flex-wrap items-center gap-2 py-2 md:gap-4'>
          <MainNav title={title} />
          <div className='ml-auto flex min-w-0 flex-[1_0_100%] justify-end sm:flex-[1_0_16rem]'>
            <nav className='flex w-full items-center gap-1 sm:max-w-sm'>
              <Search />
              <Button
                asChild
                variant='ghost'
                size='icon'
                className='h-8 w-8 px-0'
              >
                <Link href={siteConfig.url} target='_blank' rel='noreferrer'>
                  <Github className='size-4' />
                  <span className='sr-only'>GitHub</span>
                </Link>
              </Button>
              <ModeSwitcher />
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}
