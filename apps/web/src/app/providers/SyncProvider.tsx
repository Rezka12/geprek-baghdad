import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiClient, errorMessage, json } from '../../lib/api-client';
import type { TransactionInput } from '../../lib/domain';
import { batchesFor, putBatch, removeBatch, type Batch } from '../../offline/operations';
import { useAuth } from './AuthProvider';

type Sync = {
  online: boolean; batches: Batch[]; lastSync: Date | null; revision: number; busy: boolean; issue: string;
  submit: (items: Omit<TransactionInput, 'id'>[]) => Promise<string>;
  run: () => Promise<void>; discard: (batch: Batch) => Promise<void>; retry: (batch: Batch) => Promise<void>;
};
const SyncContext = createContext<Sync | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <ActorSync key={user?.id ?? 'guest'} actor={user?.id} role={user?.role}>{children}</ActorSync>;
}

function ActorSync({ actor, role, children }: { actor?: number; role?: string; children: ReactNode }) {
  const [online, setOnline] = useState(navigator.onLine);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const working = useRef<Promise<void> | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      active.current = false;
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const run = useCallback(() => {
    if (!actor || working.current) return working.current ?? Promise.resolve();
    const send = async () => {
      setBusy(true);
      setIssue('');
      try {
        const queue = await batchesFor(actor);
        setBatches(queue);
        if (!navigator.onLine) return;
        for (const batch of queue) {
          if (!active.current) return;
          if (batch.error) continue;
          try {
            const result = await apiClient<{ items: { id: string }[] }>('/transactions', json('POST', { actor_id: actor, items: batch.items }));
            const acknowledged = new Set(result.items.map((item) => item.id));
            if (batch.items.some((item) => !acknowledged.has(item.id))) throw new Error('Server belum mengonfirmasi seluruh transaksi.');
            await removeBatch(batch.id);
            if (active.current) {
              setLastSync(new Date());
              setRevision((count) => count + 1);
            }
          } catch (error) {
            if (!(error instanceof ApiError) || ![403, 409, 422].includes(error.status)) {
              setIssue(errorMessage(error));
              break;
            }
            await putBatch({ ...batch, error: errorMessage(error) });
          }
        }
        if (active.current) {
          const remaining = await batchesFor(actor);
          setBatches(remaining);
          // Tidak ada antrean yang tertahan: perangkat tersinkron dengan server.
          if (navigator.onLine && !remaining.some((batch) => !batch.error)) setLastSync(new Date());
        }
      } catch {
        if (active.current) setIssue('Penyimpanan lokal tidak tersedia di browser ini.');
      } finally {
        if (active.current) setBusy(false);
      }
    };
    working.current = send().finally(() => { working.current = null; });
    return working.current;
  }, [actor]);

  useEffect(() => {
    if (!actor) return;
    void run();
    if (!online) return;
    const interval = window.setInterval(() => void run(), 20_000);
    return () => window.clearInterval(interval);
  }, [actor, online, run]);

  const submit: Sync['submit'] = async (items) => {
    if (!actor) throw new Error('Masuk kembali untuk mencatat transaksi.');
    const payload = items.map((item) => ({ ...item, id: crypto.randomUUID() }));
    const sendOnline = async () => {
      await apiClient('/transactions', json('POST', { actor_id: actor, items: payload }));
      setLastSync(new Date());
      setRevision((count) => count + 1);
      return 'Transaksi tersimpan.';
    };
    if (!['dapur', 'pemilik', 'kasir'].includes(role ?? '')) return sendOnline();
    const batch = { id: crypto.randomUUID(), actor, created: Date.now(), items: payload };
    try { await putBatch(batch); }
    catch (error) {
      if (!navigator.onLine) throw new Error('Penyimpanan lokal tidak tersedia. Transaksi belum tersimpan.');
      return sendOnline();
    }
    // If a sync was already running, pick up transactions added after its snapshot.
    await run();
    let remaining = (await batchesFor(actor)).find((row) => row.id === batch.id);
    if (remaining && !remaining.error && navigator.onLine) {
      await run();
      remaining = (await batchesFor(actor)).find((row) => row.id === batch.id);
    }
    if (!remaining) return 'Transaksi tersimpan.';
    return remaining.error ? 'Server menolak transaksi. Buka Sinkronisasi untuk melihat alasannya.' : 'Tersimpan di perangkat. Akan dikirim otomatis saat online.';
  };
  const discard: Sync['discard'] = async (batch) => {
    if (actor !== batch.actor || !batch.error) return;
    await removeBatch(batch.id);
    setBatches(await batchesFor(actor));
  };

  const retry: Sync['retry'] = async (batch) => {
    if (actor !== batch.actor) return;
    await putBatch({ ...batch, error: undefined });
    await run();
  };

  return <SyncContext.Provider value={{ online, batches, lastSync, revision, busy, issue, submit, run, discard, retry }}>{children}</SyncContext.Provider>;
}

export function useSync() {
  const context = useContext(SyncContext);
  if (!context) throw new Error('SyncProvider diperlukan.');
  return context;
}
