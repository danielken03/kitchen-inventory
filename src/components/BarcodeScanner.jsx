// ------------------------------------------------------------------
// Live barcode scanner: shows the back camera full screen and reads
// the barcode as soon as it's in view (about 4 tries a second).
//
//   <BarcodeScanner onFound={(digits) => …} onClose={() => …} />
//
// Works in iPhone Safari and Android Chrome. The camera only runs while
// this is open; it's switched off as soon as a barcode is found or the
// person taps Cancel. If the camera can't start (permission denied, no
// camera), it says so and the person can type the number instead.
// ------------------------------------------------------------------
import { useEffect, useRef, useState } from "react";
import { readBarcode } from "../services/barcodeService";
import Icon from "./Icon";

export default function BarcodeScanner({ onFound, onClose }) {
  const videoRef = useRef(null);
  const [error, setError] = useState("");
  // Keep the latest onFound without restarting the camera when it changes.
  const onFoundRef = useRef(onFound);
  onFoundRef.current = onFound;

  useEffect(() => {
    let stream = null;
    let timer = null;
    let stopped = false;

    function stop() {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    }

    async function lookForBarcode() {
      if (stopped) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        const digits = await readBarcode(video).catch(() => null);
        if (digits && !stopped) {
          navigator.vibrate?.(60); // a little buzz on Android; iPhones ignore it
          stop();
          onFoundRef.current(digits);
          return;
        }
      }
      timer = setTimeout(lookForBarcode, 250);
    }

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) return stop();
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        lookForBarcode();
      } catch (err) {
        console.error(err);
        setError(
          err?.name === "NotAllowedError"
            ? "Camera access is turned off for this site. Allow it in your browser settings, or type the number instead."
            : "Couldn't start the camera. You can type the number under the barcode instead."
        );
      }
    }

    start();
    return stop;
  }, []);

  return (
    <div className="scanner" role="dialog" aria-modal="true" aria-label="Scan a barcode">
      {/* playsInline + muted keep iPhones from opening the video full screen. */}
      <video ref={videoRef} className="scanner__video" playsInline muted />
      <div className="scanner__frame" aria-hidden="true" />
      <div className="scanner__bar">
        <p className="scanner__hint">
          {error || (
            <>
              <Icon name="barcode" size={18} /> Point the camera at the barcode
            </>
          )}
        </p>
        <button type="button" className="button" onClick={onClose}>
          {error ? "Type it instead" : "Cancel"}
        </button>
      </div>
    </div>
  );
}
