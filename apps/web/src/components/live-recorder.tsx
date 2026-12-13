"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Segment, download, errorMessage, time } from "@/lib/models";
type Props = {
  consent: boolean;
  onRecording: (file: File, started: string) => void;
  onActive: (active: boolean) => void;
};
export default function LiveRecorder({
  consent,
  onRecording,
  onActive,
}: Props) {
  const [recording, setRecording] = useState(false),
    [starting, setStarting] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("Ready when you are"),
    [seconds, setSeconds] = useState(0),
    [segments, setSegments] = useState<Segment[]>([]),
    [saved, setSaved] = useState<File | null>(null);
  const recorder = useRef<MediaRecorder | null>(null),
    socket = useRef<WebSocket | null>(null),
    stream = useRef<MediaStream | null>(null),
    timer = useRef<ReturnType<typeof setInterval> | null>(null),
    mounted = useRef(true),
    chunks = useRef<Blob[]>([]),
    pending = useRef(false),
    startedAt = useRef("");
  function cleanup() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    socket.current?.close();
    socket.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }
  useEffect(() => {
    mounted.current = true;
    const before = (e: BeforeUnloadEvent) => {
      if (recorder.current?.state === "recording") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => {
      mounted.current = false;
      window.removeEventListener("beforeunload", before);
      if (recorder.current?.state === "recording") recorder.current.stop();
      cleanup();
    };
  }, []);
  async function start() {
    if (!consent || starting || recording) return;
    setStarting(true);
    setError("");
    setSegments([]);
    setSaved(null);
    chunks.current = [];
    pending.current = false;
    onActive(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw new Error(
          "Microphone recording requires a supported browser on HTTPS or localhost.",
        );
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
        (t) => MediaRecorder.isTypeSupported(t),
      );
      if (!mime)
        throw new Error(
          "This browser cannot record a supported format. Please upload a recording instead.",
        );
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Please sign in again.");
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const base = process.env.NEXT_PUBLIC_API_URL;
      if (!base) throw new Error("API URL is not configured.");
      const ws = new WebSocket(
        base.replace(/^http/, "ws").replace(/\/$/, "") + "/live",
      );
      socket.current = ws;
      const extension = mime.includes("mp4") ? "mp4" : "webm";
      ws.onopen = () =>
        ws.send(
          JSON.stringify({
            token: data.session!.access_token,
            consent: true,
            format: extension,
          }),
        );
      ws.onmessage = (e) => {
        try {
        const message = JSON.parse(e.data);
        if (!message || typeof message !== "object") throw new Error("Invalid preview");
        pending.current = false;
        if (message.type === "ready") setStatus("Live transcription connected");
        if (message.type === "error") {
          if (typeof message.message !== "string") throw new Error("Invalid preview error");
          setError(message.message);
          setStatus("Recording continues; preview unavailable");
        }
        if (message.type === "transcript") {
          if (!Array.isArray(message.segments) || !Number.isFinite(message.window_start_ms) || message.segments.some((s: Segment) => typeof s.text !== "string" || !Number.isFinite(s.start_ms) || !Number.isFinite(s.end_ms))) throw new Error("Invalid transcript");
          setError("");
          setStatus("Live preview · final transcript follows after saving");
          setSegments((old) => [
            ...old.filter((s) => s.end_ms <= message.window_start_ms),
            ...message.segments,
          ]);
        }
        } catch {
          pending.current = false;
          setError("Preview message unavailable. Recording continues; stop and save normally.");
        }
      };
      ws.onerror = () => {
        pending.current = false;
        setError(
          "Live connection unavailable. Recording continues locally; stop and save to transcribe it.",
        );
      };
      ws.onclose = () => {
        pending.current = false;
        if (mounted.current && recorder.current?.state === "recording")
          setStatus(
            "Live connection closed. You can still save the recording.",
          );
      };
      const rec = new MediaRecorder(media, {
        mimeType: mime,
        audioBitsPerSecond: 64000,
      });
      recorder.current = rec;
      startedAt.current = new Date().toISOString();
      let ticks = 0,
        total = 0;
      rec.ondataavailable = (e) => {
        if (e.data.size) {
          chunks.current.push(e.data);
          total += e.data.size;
        }
        if (total >= 24 * 1024 * 1024 && rec.state === "recording") {
          setError("Recording reached the file limit and has been stopped.");
          rec.stop();
        }
      };
      rec.onerror = () => {
        setError(
          "The microphone stopped unexpectedly. Save the captured audio if available.",
        );
        if (rec.state !== "inactive") rec.stop();
      };
      media.getAudioTracks()[0].onended = () => {
        if (rec.state !== "inactive") rec.stop();
      };
      rec.onstop = () => {
        const file = new File(
          chunks.current,
          "meeting-recording." + extension,
          { type: mime },
        );
        cleanup();
        if (mounted.current) {
          setRecording(false);
          onActive(false);
          setStatus("Recording stopped. Save it to create your meeting.");
          if (file.size) {
            setSaved(file);
            onRecording(file, startedAt.current);
          }
        }
      };
      rec.start(1000);
      setRecording(true);
      setSeconds(0);
      setStatus("Recording your microphone…");
      timer.current = setInterval(() => {
        ticks++;
        setSeconds(ticks);
        if (ticks >= 1800) {
          rec.stop();
          return;
        }
        if (
          ticks % 12 === 0 &&
          ws.readyState === WebSocket.OPEN &&
          !pending.current &&
          chunks.current.length
        ) {
          pending.current = true;
          ws.send(new Blob(chunks.current, { type: mime }));
        }
      }, 1000);
    } catch (e) {
      cleanup();
      onActive(false);
      setError(errorMessage(e));
    } finally {
      if (mounted.current) setStarting(false);
    }
  }
  return (
    <section className="page-stack">
      <div className="record-stage">
        <span className={recording ? "record-dot active" : "record-dot"} />
        <h2>
          {recording
            ? "Listening to your microphone"
            : saved
              ? "Recording ready"
              : "Make room for the conversation"}
        </h2>
        <p className="record-clock">{time(seconds * 1000)}</p>
        <p className="muted">{status}</p>
        <div className="actions">
          {recording ? (
            <button
              type="button"
              className="danger"
              onClick={() => recorder.current?.stop()}
            >
              Stop recording
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={start}
              disabled={!consent || starting}
            >
              {starting
                ? "Opening microphone…"
                : saved
                  ? "Record again"
                  : "Start recording"}
            </button>
          )}
          {saved && (
            <button type="button" onClick={() => download(saved.name, saved)}>
              Download recording
            </button>
          )}
        </div>
      </div>
      <p className="muted">
        Captures your microphone only, not remote meeting audio. Preview
        refreshes about every 12 seconds plus processing time. Maximum 30
        minutes / 24 MB. Keep this page open until you save.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {segments.length > 0 && (
        <div className="live-transcript" aria-live="polite">
          <h3>Live transcript · provisional</h3>
          {segments.map((s, i) => (
            <p key={i}>
              <span className="muted">{time(s.start_ms)} </span>
              {s.text}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
