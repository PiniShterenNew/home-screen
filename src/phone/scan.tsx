import { useEffect, useRef, useState } from "react";
import { Sheet } from "./parts";

/** Reads the television's QR code with the camera, inside the app: a scan by the phone's own camera would open the browser instead. */
export function Scan({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null), [refused, setRefused] = useState(false);
  useEffect(() => {
    let stream: MediaStream | undefined, over = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
      } catch { setRefused(true); return; }
      const v = video.current;
      if (over || !v) return stream.getTracks().forEach((t) => t.stop());
      v.srcObject = stream;
      await v.play().catch(() => {});
      const { default: decode } = await import("qr/decode.js"), canvas = document.createElement("canvas"), g = canvas.getContext("2d", { willReadFrequently: true })!;
      canvas.width = canvas.height = 520;
      while (!over) {
        const side = Math.min(v.videoWidth, v.videoHeight);
        if (side) {
          g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, 520, 520);
          let text = "";
          try { text = decode(g.getImageData(0, 0, 520, 520)); } catch { /* no code in this frame */ }
          const code = text.match(/#(\d{6})$/)?.[1];
          if (code && !over) { over = true; navigator.vibrate?.(30); onCode(code); }
        }
        await new Promise((next) => setTimeout(next, 120));
      }
    })();
    return () => { over = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (
    <Sheet title="סריקת הקוד" onClose={onClose}>
      {refused ? <p>אין לאפליקציה גישה למצלמה. אפשר לאשר אותה בהגדרות הטלפון, או לסגור ולהקליד את הקוד.</p>
        : <><div className="camera"><video ref={video} playsInline muted /><i /></div><p>מכוונים את הטלפון לריבוע שעל הטלוויזיה.</p></>}
    </Sheet>
  );
}
