"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { checkInByQr } from "@/lib/actions/attendance";
import type { ScanOutcome } from "@/lib/qr";
import { cameraErrorMessage, createQrDetector } from "@/lib/qr-detect";
import { cn } from "@/lib/utils";

// Jeda antarpembacaan gambar, dan berapa lama sebuah QR harus hilang dari
// kamera sebelum boleh diproses lagi.
const SCAN_INTERVAL_MS = 250;
const SAME_CODE_COOLDOWN_MS = 3000;

const OUTCOME_STYLES: Record<ScanOutcome["tone"], string> = {
  success: "bg-bs-green text-white",
  warning: "bg-bs-yellow text-bs-ink",
  error: "bg-bs-red text-white",
};

/**
 * Scan QR anak untuk satu sesi. Kamera tetap menyala setelah satu anak
 * terbaca, supaya antrean anak bisa di-scan berturut-turut.
 */
export function QrScanner({ sessionId }: { sessionId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);

  const lastScan = useRef({ code: "", seenAt: 0 });
  const inFlight = useRef(false);

  const handleCode = useCallback(
    async (code: string) => {
      const now = Date.now();
      const last = lastScan.current;

      // QR yang sama dan masih terus terlihat hanya diproses sekali. Tanpa ini,
      // hasil "hadir" berubah jadi "sudah tercatat" selama kartu belum ditarik.
      if (code === last.code && now - last.seenAt < SAME_CODE_COOLDOWN_MS) {
        last.seenAt = now;
        return;
      }
      if (inFlight.current) return;

      inFlight.current = true;
      lastScan.current = { code, seenAt: now };
      setChecking(true);
      try {
        const result = await checkInByQr(sessionId, code);
        setOutcome(result);
        if (result.tone === "success") navigator.vibrate?.(80);
      } catch {
        setOutcome({ tone: "error", title: "Tidak bisa mencatat. Coba lagi." });
      } finally {
        inFlight.current = false;
        setChecking(false);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!active || !video) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;

    const stop = () => {
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new DOMException("Kamera tidak didukung", "NotSupportedError");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) return stop();

        video.srcObject = stream;
        await video.play();
        const detect = await createQrDetector();
        if (cancelled) return stop();
        setReady(true);

        const tick = async () => {
          if (cancelled) return;
          const code = await detect(video).catch(() => null);
          if (code && !cancelled) void handleCode(code);
          timer = window.setTimeout(tick, SCAN_INTERVAL_MS);
        };
        void tick();
      } catch (error) {
        if (cancelled) return;
        stop();
        setCameraError(cameraErrorMessage(error));
        setReady(false);
        setActive(false);
      }
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [active, handleCode]);

  function start() {
    setCameraError(null);
    setOutcome(null);
    setActive(true);
  }

  function close() {
    setReady(false);
    setActive(false);
  }

  return (
    <section aria-label="Scan QR" className="space-y-3">
      {active ? (
        <div className="space-y-3">
          <video
            ref={videoRef}
            playsInline
            muted
            className="mx-auto aspect-square w-full max-w-sm rounded-2xl bg-black object-cover"
          />
          <p className="text-center text-sm text-muted-foreground">
            {!ready
              ? "Menyalakan kamera…"
              : checking
                ? "Mengecek…"
                : "Arahkan kamera ke QR anak."}
          </p>
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full"
            onClick={close}
          >
            Tutup kamera
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          size="lg"
          className="h-12 w-full text-base"
          onClick={start}
        >
          Scan QR
        </Button>
      )}

      {cameraError ? (
        <p
          role="alert"
          className="rounded-lg bg-bs-red/10 px-3 py-2.5 text-sm font-medium text-bs-red-ink"
        >
          {cameraError}
        </p>
      ) : null}

      <div aria-live="assertive" aria-atomic="true">
        {outcome ? (
          <div
            className={cn(
              "rounded-2xl px-4 py-4 text-center",
              OUTCOME_STYLES[outcome.tone],
            )}
          >
            <p className="font-heading text-xl font-semibold">{outcome.title}</p>
            {outcome.detail ? (
              <p className="mt-1 text-sm">{outcome.detail}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
