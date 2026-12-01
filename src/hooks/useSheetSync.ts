import { useEffect, useRef, useState } from 'react';
import { SEED_WORKBOOK } from '../data/seedWorkbook';
import type { SheetSyncPayload } from '../types/workbook';
import { mergeWorkbooks } from '../utils/collectorEngine';
import { normalizeSheetSyncPayload, parseSyncIntervalMs } from '../utils/sheetParser';

declare const __SYNC_INTERVAL_MS__: number | undefined;

export interface SheetSyncState {
  data: SheetSyncPayload;
  isInitialLoading: boolean;
  isConnected: boolean;
  lastSyncedAt: string;
  syncError: string | null;
  intervalMs: number;
}

export function getSheetSyncUrl(): string {
  const configured = import.meta.env.VITE_SHEET_SYNC_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim();
  }
  return '/api/sheet/sync';
}

export function getConfiguredSyncIntervalMs(): number {
  const viteOverride = import.meta.env.VITE_SYNC_INTERVAL_MS;
  if (viteOverride !== undefined && viteOverride !== '') {
    return parseSyncIntervalMs(viteOverride);
  }
  if (typeof __SYNC_INTERVAL_MS__ !== 'undefined') {
    return parseSyncIntervalMs(__SYNC_INTERVAL_MS__);
  }
  return 30_000;
}

export function useSheetSync(): SheetSyncState {
  const [data, setData] = useState<SheetSyncPayload>(SEED_WORKBOOK);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(SEED_WORKBOOK.updatedAt);
  const [syncError, setSyncError] = useState<string | null>(null);
  const inFlightRef = useRef<AbortController | null>(null);
  const intervalMs = getConfiguredSyncIntervalMs();

  useEffect(() => {
    let active = true;
    const endpoint = getSheetSyncUrl();

    const runSilentSync = async () => {
      if (inFlightRef.current) {
        inFlightRef.current.abort();
      }
      const controller = new AbortController();
      inFlightRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 25_000);

      try {
        // Simple GET with redirect: 'follow' and no custom preflight headers so
        // Google Apps Script Web App URLs (/exec) work cleanly across origins.
        const response = await fetch(endpoint, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const rawJson = await response.json();
        if (!active) return;

        let normalized = normalizeSheetSyncPayload(rawJson);

        // When connected to an external Google Apps Script URL, also silently merge
        // any newly collected backend records pending write-back.
        if (endpoint !== '/api/sheet/sync') {
          try {
            const deltaResp = await fetch('/api/collector/latest', {
              method: 'GET',
              signal: controller.signal,
            });
            if (deltaResp.ok) {
              const deltaJson = (await deltaResp.json()) as Partial<SheetSyncPayload>;
              normalized = mergeWorkbooks(normalized, deltaJson);
            }
          } catch {
            // Static deployments without backend server continue cleanly with sheet data alone
          }
        }

        if (!active) return;
        setData(normalized);
        setLastSyncedAt(normalized.updatedAt || new Date().toISOString());
        setIsConnected(true);
        setSyncError(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsConnected(false);
        setSyncError(`Awaiting next ${Math.round(intervalMs / 1000)}s sync cycle`);
      } finally {
        if (active) {
          setIsInitialLoading(false);
        }
      }
    };

    runSilentSync();
    const intervalId = window.setInterval(runSilentSync, intervalMs);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      if (inFlightRef.current) {
        inFlightRef.current.abort();
      }
    };
  }, [intervalMs]);

  return {
    data,
    isInitialLoading,
    isConnected,
    lastSyncedAt,
    syncError,
    intervalMs,
  };
}
