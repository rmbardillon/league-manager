/**
 * Public Season selector for the unauthenticated browsing views.
 *
 * The public schedule/results/standings/awards views are keyed by a Season (or
 * scope) id. Rather than ask a viewer to read, remember, or type a raw id, this
 * control presents the Seasons available for public browsing by name and
 * resolves the chosen option back to the Season id (Req 7.1, 7.2).
 *
 * When no Season is selected yet, the control selects the payload's
 * `defaultSeasonId` (the Season an Administrator set as the public default, or
 * else the current one) once the list loads, calling `onChange` with
 * `{ auto: true }` so pages can record it without adding a history entry.
 *
 * When no Seasons are available the control shows an accessible empty-state
 * message with no free-text id fallback (Req 7.3), handled by EntitySelect.
 */
import { useEffect, useRef, useState } from 'react';
import { publicApi } from '../api/index.js';
import type { PublicSeasonsPayload } from '../api/index.js';
import { getCached, invalidate } from '../api/resourceCache.js';
import { useAsync } from '../hooks/useAsync.js';
import { EntitySelect } from './selectors/EntitySelect.js';

export interface PublicSeasonChangeMeta {
  /** True when the default Season was applied automatically. */
  auto: boolean;
}

export interface PublicSeasonSelectProps {
  /** The currently selected Season id, or `null` when nothing is selected. */
  value: string | null;
  /** Called with the selected Season id (or `null` when cleared). */
  onChange: (id: string | null, meta?: PublicSeasonChangeMeta) => void;
  /** Programmatic label for the combobox; defaults to "Season". */
  label?: string;
  /** Explicit element id for the underlying input, so callers can wire descriptions. */
  id?: string;
}

const loadSeasons = (signal: AbortSignal): Promise<PublicSeasonsPayload> =>
  getCached<PublicSeasonsPayload>('/public/seasons', (s) => publicApi.seasons(s), signal);

export function PublicSeasonSelect({
  value,
  onChange,
  label = 'Season',
  id,
}: PublicSeasonSelectProps): JSX.Element {
  const [nonce, setNonce] = useState(0);
  const { data, loading, error } = useAsync<PublicSeasonsPayload>(
    loadSeasons,
    `/public/seasons#${nonce}`,
  );
  const items = data?.seasons ?? [];

  // Apply the default once per mount, and only if nothing is selected.
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current || loading || !data) return;
    applied.current = true;
    const defaultId = data.defaultSeasonId;
    if (value === null && defaultId && data.seasons.some((s) => s.id === defaultId)) {
      onChange(defaultId, { auto: true });
    }
    // onChange is recreated by callers each render; run only when data arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, loading]);

  return (
    <EntitySelect
      label={label}
      items={items}
      getId={(season) => season.id}
      getLabel={(season) => season.name}
      value={value}
      onChange={(next) => onChange(next)}
      loading={loading}
      error={error}
      onRetry={() => {
        invalidate('/public/seasons');
        setNonce((n) => n + 1);
      }}
      emptyMessage="No seasons are available for browsing yet."
      id={id}
    />
  );
}
