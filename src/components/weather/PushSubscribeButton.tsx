"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Check } from "lucide-react";

interface PushSubscribeButtonProps {
  kelurahanCode: string;
  kelurahanName: string;
}

const FAV_KEL_KEY = "peta_banjir_fav_kelurahan_v1";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function PushSubscribeButton({
  kelurahanCode,
  kelurahanName,
}: PushSubscribeButtonProps) {
  const [savedCode, setSavedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    try {
      const existing = window.localStorage.getItem(FAV_KEL_KEY);
      if (existing) {
        queueMicrotask(() => setSavedCode(existing));
      }
    } catch {
      // Abaikan jika localStorage dibatasi
    }
  }, []);

  const isSubscribedHere = savedCode === kelurahanCode;

  const handleToggle = async () => {
    setBusy(true);
    setStatusNote(null);
    try {
      if (isSubscribedHere) {
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.ready.catch(() => null);
          const sub = await reg?.pushManager?.getSubscription().catch(() => null);
          if (sub) {
            await fetch("/api/push-subscribe", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ endpoint: sub.endpoint }),
            }).catch(() => null);
            await sub.unsubscribe().catch(() => null);
          }
        }
        window.localStorage.removeItem(FAV_KEL_KEY);
        setSavedCode(null);
        setStatusNote("Pengingat kelurahan favorit dinonaktifkan.");
        return;
      }

      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (
        vapidKey &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
      ) {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setStatusNote("Izin notifikasi ditolak browser. Kelurahan tetap disimpan sebagai favorit lokal.");
          window.localStorage.setItem(FAV_KEL_KEY, kelurahanCode);
          setSavedCode(kelurahanCode);
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey),
        });
        const json = sub.toJSON();
        const res = await fetch("/api/push-subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: sub.endpoint,
            p256dh: json.keys?.p256dh ?? "",
            auth: json.keys?.auth ?? "",
            kelurahanCode,
          }),
        });
        if (!res.ok) throw new Error("Gagal mendaftarkan endpoint Web Push.");
        window.localStorage.setItem(FAV_KEL_KEY, kelurahanCode);
        setSavedCode(kelurahanCode);
        setStatusNote(`Web Push aktif untuk Kel. ${kelurahanName} (tanpa data pribadi).`);
      } else {
        // Mode favorit lokal ketika kunci VAPID belum diset di server
        window.localStorage.setItem(FAV_KEL_KEY, kelurahanCode);
        setSavedCode(kelurahanCode);
        setStatusNote(
          `Kel. ${kelurahanName} disimpan sebagai pantauan favorit lokal (siap Web Push saat VAPID aktif).`,
        );
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Gagal mengatur notifikasi kelurahan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1.5">
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={busy}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
          isSubscribedHere
            ? "bg-[#0F5257] text-white hover:bg-[#093621]"
            : "bg-[#F26B1D] text-[#0B2328] hover:bg-[#dfa014]"
        }`}
      >
        {isSubscribedHere ? (
          <>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Pantauan Aktif: {kelurahanName}</span>
            <BellOff className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          </>
        ) : (
          <>
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>Pantau Notifikasi Kel. {kelurahanName}</span>
          </>
        )}
      </button>
      {statusNote ? (
        <p role="status" className="text-[11px] font-medium text-slate-600">
          {statusNote}
        </p>
      ) : null}
    </div>
  );
}
