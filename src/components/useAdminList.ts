import { useEffect, useMemo, useState } from 'react';
import type { Key } from 'react';
import { usePagination } from 'ahooks';

export default function useAdminList<T>(
  filters: unknown,
  fetchPage: (page: number, pageSize: number) => Promise<{ data: T[]; total?: number }>,
) {
  const { data, error, loading, pagination, refresh } = usePagination(
    async ({ current, pageSize }: { current: number; pageSize: number }) => {
      const result = await fetchPage(current, pageSize);
      return { list: result.data, total: result.total ?? 0, filters, current, pageSize };
    },
    {
      refreshDeps: [filters],
      // The API client reports the server error and the table offers a retry.
      onError: () => {},
    },
  );
  const { current, pageSize, totalPage, changeCurrent } = pagination;
  const matchesPage = data && data.filters === filters && data.current === current && data.pageSize === pageSize;

  useEffect(() => {
    const lastPage = Math.max(1, totalPage);
    if (matchesPage && !loading && !error && current > lastPage) changeCurrent(lastPage);
  }, [changeCurrent, current, error, loading, matchesPage, totalPage]);

  return {
    rows: matchesPage && !error ? data.list : [],
    pagination: { current, pageSize, total: pagination.total, onChange: pagination.onChange },
    loading: loading || (!error && !matchesPage), error, refresh,
  };
}

export function usePageSelection(rows: { id: number; status: number }[], loading: boolean, error: unknown) {
  const [keys, setKeys] = useState<Key[]>([]);
  const [verify, setVerify] = useState<{ ids: number[]; status?: number }>();
  const selectedIds = useMemo(() => rows
    .filter(row => keys.includes(row.id) && !(verify?.ids.includes(row.id) && row.status === verify.status))
    .map(row => row.id), [rows, keys, verify]);

  useEffect(() => {
    if (verify && !loading && !error) {
      setKeys(selectedIds);
      setVerify(undefined);
    }
  }, [error, loading, selectedIds, verify]);

  return {
    selectedIds,
    select: (next: Key[]) => { setKeys(next); setVerify(undefined); },
    remove: (ids: number[]) => setKeys(previous => previous.filter(key => !ids.includes(Number(key)))),
    reconcile: (ids: number[], status?: number) => setVerify({ ids, status }),
  };
}
