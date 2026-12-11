import type { QueryClient } from '@tanstack/react-query';

// Everything Studio keeps in the browser for an account starts with this.
const PREFIX = 'texivora-';
const OWNER_KEY = `${PREFIX}account`;

// The account each open page belongs to.
const accounts = new WeakMap<QueryClient, string>();
// Stores that keep account data in memory as well as in browser storage.
const clearListeners = new Set<() => void>();

function attempt(change: () => void) {
  try {
    change();
  } catch (error) {
    // Browsers can block storage or run out of room.
    console.error('Account storage could not be changed', error);
  }
}

function clearStorage() {
  for (const listener of clearListeners) {
    listener();
  }

  attempt(() => {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (const key of Object.keys(storage)) {
        if (key.startsWith(PREFIX)) {
          storage.removeItem(key);
        }
      }
    }
  });
}

/**
 * Runs when the account's browser data is cleared, so in-memory copies of
 * it can be forgotten too.
 */
export function onAccountCleared(listener: () => void) {
  clearListeners.add(listener);

  return () => clearListeners.delete(listener);
}

/** Remembers the page's account, and clears what another one left in storage. */
export function claimAccount(queryClient: QueryClient, userId: string) {
  accounts.set(queryClient, userId);
  attempt(() => {
    const owner = window.localStorage.getItem(OWNER_KEY);

    if (owner && owner !== userId) {
      clearStorage();
    }

    window.localStorage.setItem(OWNER_KEY, userId);
  });
}

/** Whether the page holds another account's data, such as after a sign-in in another tab. */
export function isOtherAccount(queryClient: QueryClient, userId: string) {
  return (accounts.get(queryClient) ?? userId) !== userId;
}

/** Call after leaving the account's pages, which could otherwise save their data again. */
export function clearAccount(queryClient: QueryClient) {
  accounts.delete(queryClient);
  queryClient.clear();
  clearStorage();
}
