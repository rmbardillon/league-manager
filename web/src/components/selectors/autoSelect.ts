/**
 * Preselection for the League → Season cascade on the management pages.
 *
 * Every management page owns its own `leagueId` / `seasonId` state starting at
 * `null`. Instead of making the user pick the same League and Season on every
 * page, the selectors fill an empty value once their options load:
 *   - the last League / Season the user chose (remembered in localStorage), if
 *     it is still in the list,
 *   - otherwise a sensible default supplied by the selector.
 *
 * Preselection runs at most once per option list (per `key`), so a user who
 * deliberately clears a selector is not overridden.
 */
import { useEffect, useRef } from 'react';

const STORAGE_PREFIX = 'league-manager:last-';

export type RememberedKind = 'league' | 'season';

/** Read the last chosen id of a kind, or `null` when unknown/unavailable. */
export function readRemembered(kind: RememberedKind): string | null {
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + kind);
  } catch {
    return null;
  }
}

/** Remember (or forget, with `null`) the last chosen id of a kind. */
export function writeRemembered(kind: RememberedKind, id: string | null): void {
  try {
    if (id === null) window.localStorage.removeItem(STORAGE_PREFIX + kind);
    else window.localStorage.setItem(STORAGE_PREFIX + kind, id);
  } catch {
    // Storage may be unavailable (private mode, tests); preselection still
    // falls back to the default pick.
  }
}

export interface AutoSelectOptions<T> {
  /** Identity of the current option list (e.g. its request path); `null` = idle. */
  key: string | null;
  items: T[];
  loading: boolean;
  value: string | null;
  onChange: (id: string | null) => void;
  getId: (item: T) => string;
  kind: RememberedKind;
  /** Default choice when nothing remembered applies. */
  pickDefault: (items: T[]) => T | undefined;
}

/**
 * Fill an empty selector once its options for `key` have loaded, preferring the
 * remembered id and falling back to `pickDefault`.
 */
export function useAutoSelect<T>({
  key,
  items,
  loading,
  value,
  onChange,
  getId,
  kind,
  pickDefault,
}: AutoSelectOptions<T>): void {
  // The key whose items this component has actually observed. On the render
  // where `key` changes, `items` still holds the previous list, so wait for
  // the next render before choosing.
  const seenKey = useRef<string | null>(null);
  const filledKey = useRef<string | null>(null);

  useEffect(() => {
    if (seenKey.current !== key) {
      seenKey.current = key;
      return;
    }
    if (key === null || loading || items.length === 0) return;
    if (filledKey.current === key) return;
    filledKey.current = key;
    if (value !== null) return;

    const remembered = readRemembered(kind);
    const match =
      remembered !== null ? items.find((item) => getId(item) === remembered) : undefined;
    const choice = match ?? pickDefault(items);
    if (choice !== undefined) onChange(getId(choice));
    // onChange/getId/pickDefault are recreated by callers each render; the
    // decision depends only on the list and current value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, loading, items, value, kind]);
}
