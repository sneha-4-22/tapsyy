import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Play, Pause, Volume2, ExternalLink, Mic2, User } from "lucide-react";
import { Client, Storage } from "appwrite";

// ─── Platform detection ───────────────────────────────────────
export type Platform = "Spotify" | "Apple Podcasts" | "YouTube" | "Google Podcasts" | "Amazon Music" | "Podcast";

export const detectPlatform = (url: string | null | undefined): Platform => {
  if (!url) return "Podcast";
  const u = url.toLowerCase();
  if (u.includes("open.spotify.com") || u.includes("spotify.com")) return "Spotify";
  if (u.includes("podcasts.apple.com") || u.includes("apple.co")) return "Apple Podcasts";
  if (u.includes("youtube.com") || u.includes("youtu.be")) return "YouTube";
  if (u.includes("podcasts.google.com")) return "Google Podcasts";
  if (u.includes("music.amazon.com") || u.includes("amazon.com/music")) return "Amazon Music";
  return "Podcast";
};

// ─── Appwrite ─────────────────────────────────────────────────
const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);
const storage = new Storage(client);
const BUCKET_ID = import.meta.env.VITE_APPWRITE_AUDIO_BUCKET_ID;

// ─── Get audio download URL from Storage ─────────────────────
const getAudioUrl = (audioFileId: string): string =>
  storage.getFileDownload(BUCKET_ID, audioFileId).toString();

// ─── Props ────────────────────────────────────────────────────
interface PodcastCardProps {
  topic: string;
  audioFileId: string | null;
  linkUrl?: string | null;
}

type Status = "ready" | "playing" | "paused" | "error";

const PodcastCard = ({ topic, audioFileId, linkUrl }: PodcastCardProps) => {
  const [status, setStatus] = useState<Status>(audioFileId ? "ready" : "error");
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number>(0);

  const audioUrl = audioFileId ? getAudioUrl(audioFileId) : null;

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      audioRef.current?.pause();
    };
  }, []);

  // ── Progress ticker ─────────────────────────────────────────
  const startTicker = () => {
    const tick = () => {
      const a = audioRef.current;
      if (!a) return;
      setElapsed(a.currentTime);
      if (a.duration) setProgress((a.currentTime / a.duration) * 100);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  // ── Play / Pause ────────────────────────────────────────────
  const handlePlayPause = () => {
    if (!audioUrl) return;

    if (!audioRef.current) {
      const a = new Audio(audioUrl);
      audioRef.current = a;

      a.onloadedmetadata = () => setDuration(a.duration);

      a.onended = () => {
        cancelAnimationFrame(rafRef.current);
        setStatus("ready");
        setProgress(0);
        setElapsed(0);
        audioRef.current = null;
      };

      a.onerror = () => {
        cancelAnimationFrame(rafRef.current);
        setStatus("error");
      };
    }

    if (status === "playing") {
      audioRef.current.pause();
      cancelAnimationFrame(rafRef.current);
      setStatus("paused");
    } else {
      audioRef.current.play().catch(() => setStatus("error"));
      startTicker();
      setStatus("playing");
    }
  };

  // ── Seek ─────────────────────────────────────────────────────
  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current;
    if (!a || !a.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    a.currentTime = pct * a.duration;
    setProgress(pct * 100);
    setElapsed(a.currentTime);
  };

  const fmt = (s: number) =>
    `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`;

  return (
    <div className="flex flex-col items-center px-6 py-8 max-w-md mx-auto w-full">
      {/* Label */}
      <div className="flex items-center gap-2 mb-2">
        <Volume2 className="w-4 h-4 text-secondary" />
        <span className="text-[11px] uppercase tracking-widest text-secondary font-medium">
          Podcast
        </span>
      </div>

      {/* Title */}
      <h2 className="font-heading text-xl md:text-2xl font-bold mb-8 text-center leading-snug">
        {topic}
      </h2>

      {/* Avatars + waveform */}
      <div className="relative w-full flex justify-center items-center mb-8 h-28">
        {/* Host */}
        <motion.div
          animate={status === "playing" ? { scale: [1, 1.08, 1] } : { scale: 1 }}
          transition={{ repeat: Infinity, duration: 1.6, ease: "easeInOut" }}
          className={`absolute left-[12%] w-20 h-20 rounded-full flex items-center justify-center border-2 transition-all ${status === "playing"
            ? "border-primary bg-primary/15 shadow-[0_0_24px_rgba(198,255,0,0.15)]"
            : "border-white/10 bg-white/[0.04]"
            }`}
        >
          <Mic2 className="w-4 h-4 text-primary" />
        </motion.div>

        {/* Waveform */}
        <div className="flex items-center gap-[3px]">
          {Array.from({ length: 14 }).map((_, i) => (
            <motion.div
              key={i}
              className={`w-[3px] rounded-full ${status === "playing" ? "bg-primary" : "bg-white/[0.12]"
                }`}
              animate={
                status === "playing"
                  ? { height: [5, 10 + ((i * 7) % 22), 5] }
                  : { height: 5 }
              }
              transition={{
                repeat: Infinity,
                duration: 0.45 + (i % 4) * 0.12,
                delay: i * 0.055,
                ease: "easeInOut",
              }}
            />
          ))}
        </div>

        {/* Guest */}
        <motion.div
          animate={status === "playing" ? { scale: [1, 1.08, 1] } : { scale: 1 }}
          transition={{ repeat: Infinity, duration: 1.6, ease: "easeInOut", delay: 0.8 }}
          className={`absolute right-[12%] w-20 h-20 rounded-full flex items-center justify-center border-2 transition-all ${status === "playing"
            ? "border-secondary bg-secondary/15"
            : "border-white/10 bg-white/[0.04]"
            }`}
        >
          <User className="w-4 h-4 text-secondary" />
        </motion.div>
      </div>

      {/* Error state — audio not generated */}
      {status === "error" && (
        <div className="w-full mb-6">
          {linkUrl ? (
            <motion.a
              href={linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              whileTap={{ scale: 0.97 }}
              whileHover={{ scale: 1.02 }}
              style={{
                background: `linear-gradient(to right, var(--primary), var(--secondary))`,
                color: "var(--primary-fg)",
                boxShadow: `0 8px 24px var(--primary-glow)`,
              }}
              className="w-full py-4 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-3 shadow-lg"
            >
              <ExternalLink className="w-5 h-5" />
              Discover on {detectPlatform(linkUrl)}
            </motion.a>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-2">
              Audio not generated yet. Add a link to redirect learners.
            </p>
          )}
        </div>
      )}

      {/* Seekbar */}
      {status !== "error" && (
        <div className="w-full mb-5">
          <div
            className="w-full h-2 bg-white/[0.07] rounded-full cursor-pointer group"
            onClick={handleSeek}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-secondary relative"
              style={{ width: `${progress}%` }}
            >
              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white opacity-0 group-hover:opacity-100 transition-opacity shadow-md" />
            </div>
          </div>
          <div className="flex justify-between mt-1 text-[10px] text-muted-foreground">
            <span>{fmt(elapsed)}</span>
            <span>{duration ? fmt(duration) : "~90s"}</span>
          </div>
        </div>
      )}

      {/* Play button */}
      {status !== "error" && (
        <motion.button
          whileTap={{ scale: 0.96 }}
          whileHover={{ scale: 1.03 }}
          onClick={handlePlayPause}
          style={
            status !== "playing"
              ? {
                background: `linear-gradient(to right, var(--primary), var(--secondary))`,
                color: "var(--primary-fg)",
                boxShadow: `0 8px 24px var(--primary-glow)`,
              }
              : undefined
          }
          className={`w-full py-4 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-3 transition-all ${status === "playing"
            ? "bg-white/[0.07] text-foreground border border-white/[0.1] hover:bg-white/[0.1]"
            : "shadow-lg"
            }`}
        >
          {status === "playing" ? (
            <>
              <Pause className="w-5 h-5" />
              Pause
            </>
          ) : status === "paused" ? (
            <>
              <Play className="w-5 h-5 ml-0.5" />
              Resume
            </>
          ) : (
            <>
              <Play className="w-5 h-5 ml-0.5" />
              Play Podcast
            </>
          )}
        </motion.button>
      )}

      {/* Speaker labels */}
      <div className="flex justify-between w-full mt-5 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-primary" />
          Host
        </div>
        <div className="flex items-center gap-1.5">
          Guest
          <div className="w-1.5 h-1.5 rounded-full bg-secondary" />
        </div>
      </div>

      {/* Optional link */}
      {linkUrl && (
        <motion.a
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-medium transition-all hover:opacity-80"
          style={{ borderColor: "var(--border)", color: "var(--fg-muted)" }}
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Show notes &amp; resources
        </motion.a>
      )}
    </div>
  );
};

export default PodcastCard;