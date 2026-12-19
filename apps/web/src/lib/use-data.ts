import { useEffect, useState } from 'react';
import { useAuth } from '../app/providers/AuthProvider';
import { useSync } from '../app/providers/SyncProvider';
import { getCatalog, saveCatalog } from '../offline/operations';
import { ApiError, apiClient, errorMessage } from './api-client';

export function useData<T>(path: string | null, cache = false) {
  const { user } = useAuth();
  const { revision, online } = useSync();
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ path: string | null; data?: T; error?: string; cached?: boolean; loading: boolean }>({ path: null, loading: true });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const key = user?.id + ':' + user?.role + ':' + path;
    setResult((old) => ({ path, data: old.path === path ? old.data : undefined, loading: true }));
    const load = async () => {
      try {
        const data = await apiClient<T>(path, { signal: controller.signal });
        if (cache) void saveCatalog(key, data).catch(() => undefined);
        if (!controller.signal.aborted) setResult({ path, data, loading: false });
      } catch (error) {
        if (controller.signal.aborted) return;
        const cached = cache && error instanceof ApiError && error.status === 0
          ? await getCatalog<T>(key).catch(() => undefined)
          : undefined;
        if (!controller.signal.aborted) setResult({ path, data: cached, cached: cached !== undefined, error: cached === undefined ? errorMessage(error) : undefined, loading: false });
      }
    };
    void load();
    return () => controller.abort();
  }, [cache, online, path, refresh, revision, user?.id, user?.role]);

  const state = result.path === path ? result : { data: undefined, error: undefined, cached: undefined, loading: Boolean(path) };
  return { ...state, reload: () => setRefresh((value) => value + 1) };
}
