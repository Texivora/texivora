import { isTokenRef, type TokenRef } from '@texivora/kernel';
import type { ReactNode } from 'react';
import {
  BoundToken,
  BoundTokenName,
  TokenInput,
  TokenMenu,
  TokenMenuContent,
  TokenMenuItem,
  TokenMenuLabel,
  TokenMenuSeparator,
  TokenMenuTrigger,
} from './token-menu';

/**
 * A field that holds its own value or a theme token. Unbound, it shows the
 * field's editor (`children`); bound, the token's name and a way to detach.
 * `preview` draws a token, such as its swatch or its value. `actions` are more
 * menu items for the field, such as removing it.
 */
export function TokenField<Token extends { id: string; name: string }>({
  label,
  value,
  tokens,
  preview,
  onBind,
  onDetach,
  actions,
  children,
}: {
  label: string;
  value: unknown;
  tokens: Token[];
  preview: (token: Token) => ReactNode;
  onBind: (token: TokenRef) => void;
  /** Turns the field back into the token's current value. */
  onDetach: () => void;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const bound = isTokenRef(value) ? value : undefined;
  const token = bound && tokens.find((item) => item.id === bound.token);

  return (
    <TokenInput>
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
          className={bound ? 'text-foreground' : undefined}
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
          {(bound || actions) && <TokenMenuSeparator />}
          {bound && (
            <TokenMenuItem onSelect={onDetach}>
              Detach {label.toLowerCase()}
            </TokenMenuItem>
          )}
          {actions}
        </TokenMenuContent>
      </TokenMenu>
    </TokenInput>
  );
}
