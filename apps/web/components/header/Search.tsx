'use client';

import { useRef } from 'react';
import { Input } from '@m-nav/ui/components/input';
import { SearchIcon, XIcon } from 'lucide-react';
import { useSearchContext } from '../search-context';

export function Search() {
  const { searchQuery, setSearchQuery } = useSearchContext();
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    setSearchQuery('');
    input.current?.focus();
  };

  return (
    <div role='search' className='relative min-w-0 flex-1'>
      <Input
        ref={input}
        type='text'
        placeholder='搜索网站或域名'
        aria-label='搜索网站或域名'
        className='w-full pr-9'
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) clear();
        }}
      />
      {searchQuery ? (
        <button
          type='button'
          aria-label='清空搜索'
          onClick={clear}
          className='absolute inset-y-0 right-0 grid size-9 place-items-center rounded-md focus-visible:ring-2'
        >
          <XIcon aria-hidden className='size-4' />
        </button>
      ) : (
        <SearchIcon
          aria-hidden
          className='pointer-events-none size-4 absolute right-2.5 top-1/2 -translate-y-1/2'
        />
      )}
    </div>
  );
}
