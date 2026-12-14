import { isTokenRef, type TokenRef } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Unlink } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  BoundToken,
  BoundTokenName,
  TokenMenu,
  TokenMenuContent,
  TokenMenuItem,
  TokenMenuLabel,
  TokenMenuTrigger,
} from './token-menu';

/**
 * A field that holds its own value or a theme token. Unbound, it shows the
 * field's editor (`children`); bound, the token's name and a way to detach.
 * `preview` draws a token, such as its swatch or its value.
 */
export function TokenField<Token extends { id: string; name: string }>({
  label,
  value,
  tokens,
  preview,
  onBind,
  onDetach,
  children,
}: {
  label: string;
  value: unknown;
  tokens: Token[];
  preview: (token: Token) => ReactNode;
  onBind: (token: TokenRef) => void;
  /** Turns the field back into the token's current value. */
  onDetach: () => void;
  children: ReactNode;
}) {
  const bound = isTokenRef(value) ? value : undefined;
  const token = bound && tokens.find((item) => item.id === bound.token);

  return (
    <>
      {bound ? (
        <BoundToken
          role='status'
          aria-label={`${label}: ${token ? token.name : 'missing token'}`}
          data-missing={token ? undefined : ''}
        >
          {token && preview(token)}
          <BoundTokenName>{token?.name ?? 'Missing token'}</BoundTokenName>
        </BoundToken>
      ) : (
        children
      )}
      <TokenMenu>
        <TokenMenuTrigger
          aria-label={`${label} token`}
          title={`${label} token`}
          variant={bound ? 'secondary' : 'ghost'}
        />
        <TokenMenuContent>
          <TokenMenuLabel className='text-xs'>{label}</TokenMenuLabel>
          {tokens.map((item) => (
            <TokenMenuItem
              key={item.id}
              aria-current={item.id === bound?.token ? 'true' : undefined}
              onSelect={() => onBind({ token: item.id })}
            >
              {preview(item)}
              <span className='truncate'>{item.name}</span>
            </TokenMenuItem>
          ))}
          {tokens.length === 0 && (
            <TokenMenuItem disabled>The theme has none yet.</TokenMenuItem>
          )}
        </TokenMenuContent>
      </TokenMenu>
      {bound && (
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label={`Detach ${label.toLowerCase()}`}
          title='Detach'
          className='shrink-0 cursor-pointer'
          onClick={onDetach}
        >
          <Unlink className='size-3.5' />
        </Button>
      )}
    </>
  );
}
