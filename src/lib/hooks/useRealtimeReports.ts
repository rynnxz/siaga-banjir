"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const CHANNEL_NAME = "siaga-banjir-live";

export type RealtimeSyncState = "realtime-db" | "polling-db" | "template";

/**
 * Mengirim sinyal sinkronisasi instan ke seluruh tab browser yang terbuka
 * setelah pengguna mengirim laporan baru atau memberi suara verifikasi.
 */
export function notifyRealtimeReportChange(): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: "reports-updated", at: Date.now() });
    ch.close();
  } catch {
    // Abaikan jika browser membatasi BroadcastChannel
  }
}

function formatWibClock(isoOrDate: string | Date): string {
  const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(dt.getTime())) return "--:--";
  return dt.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

interface UseRealtimeReportsOptions {
  storageMode: "supabase" | "local-preview";
  onRefresh: () => void | Promise<void>;
  pollIntervalMs?: number;
}

/**
 * Menjaga data laporan & riwayat tetap mutakhir secara otomatis:
 * - Memakai Supabase Realtime (postgres_changes) saat tabel PostGIS aktif.
 * - Memakai BroadcastChannel lintas tab + polling ringan 30 detik saat tab aktif
 *   sebagai cadangan dan saat berjalan dalam Mode Data Template.
 */
export function useRealtimeReports({
  storageMode,
  onRefresh,
  pollIntervalMs = 30_000,
}: UseRealtimeReportsOptions): {
  syncState: RealtimeSyncState;
  lastSyncedLabel: string;
  markSynced: (iso?: string) => void;
} {
  const [wsConnected, setWsConnected] = useState(false);
  const [lastSyncedLabel, setLastSyncedLabel] = useState<string>("--:--");
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    queueMicrotask(() => {
      setLastSyncedLabel(formatWibClock(new Date()));
    });
  }, []);

  useEffect(() => {
    let active = true;
    let debounceTimer: number | null = null;

    const triggerRefresh = () => {
      if (!active) return;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (!active) return;
        Promise.resolve(onRefreshRef.current())
          .then(() => {
            if (active) setLastSyncedLabel(formatWibClock(new Date()));
          })
          .catch(() => {
            // Biarkan state terakhir saat koneksi sementara terputus
          });
      }, 250);
    };

    // 1. Supabase Realtime subscription bila tabel PostGIS sudah aktif
    let removeSupabaseChannel: (() => void) | null = null;
    if (storageMode === "supabase") {
      try {
        const supabase = getSupabaseBrowserClient();
        const channel = supabase
          .channel("flood-reports-realtime")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "flood_reports" },
            () => {
              triggerRefresh();
            }
          )
          .subscribe((status) => {
            if (!active) return;
            setWsConnected(status === "SUBSCRIBED");
          });

        removeSupabaseChannel = () => {
          setWsConnected(false);
          supabase.removeChannel(channel);
        };
      } catch {
        // Fallback ke polling otomatis bila kunci publik Supabase belum diisi
      }
    } else {
      queueMicrotask(() => {
        if (active) setWsConnected(false);
      });
    }

    // 2. Sinkronisasi instan lintas tab (mis. kirim laporan di `/` langsung muncul di `/riwayat`)
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = (event) => {
          if (event.data?.type === "reports-updated") {
            triggerRefresh();
          }
        };
      } catch {
        bc = null;
      }
    }

    // 3. Polling ringan sadar-visibilitas (berhenti saat tab disembunyikan)
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        triggerRefresh();
      }
    }, pollIntervalMs);

    const handleVisibleOrOnline = () => {
      if (document.visibilityState === "visible") {
        triggerRefresh();
      }
    };
    document.addEventListener("visibilitychange", handleVisibleOrOnline);
    window.addEventListener("online", handleVisibleOrOnline);

    return () => {
      active = false;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibleOrOnline);
      window.removeEventListener("online", handleVisibleOrOnline);
      if (bc) bc.close();
      if (removeSupabaseChannel) removeSupabaseChannel();
    };
  }, [storageMode, pollIntervalMs]);

  const syncState: RealtimeSyncState =
    storageMode === "supabase"
      ? wsConnected
        ? "realtime-db"
        : "polling-db"
      : "template";

  return {
    syncState,
    lastSyncedLabel,
    markSynced: (iso?: string) => setLastSyncedLabel(formatWibClock(iso ?? new Date())),
  };
}
