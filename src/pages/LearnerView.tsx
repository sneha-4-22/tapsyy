import { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Share2, Mail, ArrowRight, BookOpen, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Rows3, GalleryHorizontal, Star, Menu, X, Check, History, Layout, ListFilter } from "lucide-react";
import { getCourseByShareId, getCourseCards } from "@/services/courseService";
import { Client, Databases, ID, Account, Query } from "appwrite";
import type { Course, CourseCard } from "@/types";
import PodcastCard from "@/components/PodcastCard";
import renderMarkdownText from "@/components/renderMarkdown";

// ─── Appwrite client ──────────────────────────────────────────
const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);

const db = new Databases(client);
const account = new Account(client);
const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;

interface CardActivity {
  cardIndex: number;
  cardId: string;
  type: string;
  reached: boolean;
  timeSpent: number;
  quizAnswer?: number;
  quizCorrect?: boolean;
  pollVote?: number;
}
const ensureAnonSession = async (): Promise<void> => {
  try {
    await account.get();
  } catch {
    try {
      await account.createAnonymousSession();
    } catch (e: any) {
      if (e?.code !== 409) console.warn("Anon session:", e?.message);
    }
  }
};

// ─── Extract YouTube ID ───────────────────────────────────────
const getYouTubeId = (url: string): string | null => {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\s]+)/,
    /youtube\.com\/embed\/([^&\s]+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
};


const trackByEmail = async (
  email: string,
  courseId: string,
  shareId: string,
  currentCard: number,
  completed: boolean,
  cardActivity: CardActivity[]
): Promise<void> => {
  try {
    const compositeKey = `${email.toLowerCase().trim()}_${courseId}`;

    // ✅ sessionId bhi compositeKey jaisa — har course ke liye alag
    const sessionId = compositeKey;

    const existing = await db.listDocuments(DB_ID, "learner_sessions", [
      Query.equal("compositeKey", compositeKey),
      Query.limit(1),
    ]);
    const data: Record<string, unknown> = {
      courseId, shareId,
      sessionId,           // ✅ ab email_courseId hai, sirf email nahi
      compositeKey,
      learnerEmail: email.toLowerCase().trim(),
      currentCard, completed,
      lastViewedAt: new Date().toISOString(),
      cardActivity: cardActivity.map(act => JSON.stringify(act)),
    };
    if (completed) data.completedAt = new Date().toISOString();
    if (existing.documents.length > 0) {
      await db.updateDocument(DB_ID, "learner_sessions", existing.documents[0].$id, data);
    } else {
      await db.createDocument(DB_ID, "learner_sessions", ID.unique(), data);
    }
  } catch (e) {
    console.warn("Tracking failed (non-fatal):", e);
  }
};
// ═══════════════════════════════════════════════════════════
// EMAIL GATE COMPONENT
// ═══════════════════════════════════════════════════════════
const EmailGate = ({
  course,
  onEnter,
}: {
  course: Course;
  onEnter: (email: string) => void;
}) => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem(`tapsy_email_${course.id}`);
    if (saved) setEmail(saved);
  }, [course.id]);

  const handleSubmit = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) { setError("Please enter your email"); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) { setError("Please enter a valid email"); return; }
    setLoading(true);
    setError("");
    localStorage.setItem(`tapsy_email_${course.id}`, trimmed);
    onEnter(trimmed);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden bg-black text-white">
      {/* Immersive Background */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] bg-primary/10 rounded-full blur-[140px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-secondary/10 rounded-full blur-[120px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-10 w-full max-w-md relative z-10 rounded-[32px] border-white/10 shadow-2xl"
      >
        <div className="flex items-center justify-center mb-8">
          <div className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Tapsy Microlearning</span>
          </div>
        </div>

        <h1 className="font-heading text-3xl md:text-4xl font-bold text-center mb-4 leading-tight tracking-tight">
          {course.title}
        </h1>

        <div className="flex items-center justify-center gap-6 mb-12">
          <div className="text-center">
            <p className="text-xl font-bold font-heading text-primary">{course.cardCount}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Cards</p>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className="text-center">
            <p className="text-xl font-bold font-heading text-secondary">~{course.cardCount * 2}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Mins</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="relative">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-3 ml-1">Learning Session Access</p>
            <div className="relative group/input">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-focus-within/input:text-primary transition-colors" />
              <input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(""); }}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                placeholder="your.email@example.com"
                className="glass-input w-full pl-12 pr-6 py-4 rounded-2xl text-base transition-all focus:ring-2 ring-primary/20"
                autoFocus
              />
            </div>
          </div>

          {error && (
            <motion.p initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="text-xs text-red-400 font-bold ml-1">
              {error}
            </motion.p>
          )}

          <motion.button
            whileHover={{ scale: 1.02, boxShadow: "0 0 20px rgba(var(--primary-glow), 0.3)" }}
            whileTap={{ scale: 0.98 }}
            onClick={handleSubmit}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 py-4 rounded-2xl bg-primary text-black font-heading font-bold text-base shadow-xl transition-all disabled:opacity-50"
          >
            {loading ? (
              <div className="w-6 h-6 border-3 border-black/30 border-t-black rounded-full animate-spin" />
            ) : (
              <>Enter Course <ArrowRight className="w-5 h-5" /></>
            )}
          </motion.button>
        </div>

        <p className="text-[10px] text-muted-foreground text-center mt-8 uppercase tracking-widest font-bold opacity-40">
          Secure Anonymous Session
        </p>
      </motion.div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// TIKTOK-STYLE CARD WRAPPER
// ═══════════════════════════════════════════════════════════
const ReelCard = ({ children, cardNumber, totalCards }: {
  children: React.ReactNode;
  cardNumber: number;
  totalCards: number;
}) => (
  <div className="relative w-full h-full flex flex-col">
    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex flex-col gap-1 z-10">
      {Array.from({ length: totalCards }).map((_, i) => (
        <div
          key={i}
          className={`rounded-full transition-all duration-300 ${i === cardNumber - 1
            ? "w-1.5 h-5 bg-primary"
            : i < cardNumber - 1
              ? "w-1 h-1.5 bg-primary/40"
              : "w-1 h-1.5 bg-white/20"
            }`}
        />
      ))}
    </div>
    {children}
  </div>
);

// ═══════════════════════════════════════════════════════════
// MAIN LEARNER VIEW
// ═══════════════════════════════════════════════════════════
const LearnerView = () => {
  const { shareId } = useParams<{ shareId: string }>();
  const [course, setCourse] = useState<Course | null>(null);
  const [cards, setCards] = useState<CourseCard[]>([]);
  const [current, setCurrent] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [learnerEmail, setLearnerEmail] = useState<string | null>(null);
  const [pollVotes, setPollVotes] = useState<Record<string, number>>({});
  const [votingCardId, setVotingCardId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"vertical" | "horizontal">("vertical");
  const [starred, setStarred] = useState<Set<string>>(new Set());
  const [showNav, setShowNav] = useState(false);
  const [filterStarred, setFilterStarred] = useState(false);

  // ── Per-card activity tracking ──────────────────────────
  const [cardActivity, setCardActivity] = useState<CardActivity[]>([]);
  const cardEnteredAt = useRef<number>(Date.now()); // when current card was entered

  // Swipe tracking
  const touchStartY = useRef<number>(0);
  const touchStartX = useRef<number>(0);

  // ── Initialize cardActivity array once cards load ───────
  useEffect(() => {
    if (cards.length === 0) return;
    setCardActivity(
      cards.map((card, i) => ({
        cardIndex: i,
        cardId: card.id,   // ← ADD THIS LINE
        type: card.type,
        reached: i === 0,
        timeSpent: 0,
      }))
    );
    cardEnteredAt.current = Date.now();
  }, [cards.length]);

  // ── Mark card as reached + record time on prev card ─────
  const markCardReached = (newIdx: number) => {
    const timeOnPrev = Math.round((Date.now() - cardEnteredAt.current) / 1000);
    cardEnteredAt.current = Date.now();

    setCardActivity(prev => {
      const updated = [...prev];
      // Save time spent on card we're leaving
      if (updated[current]) {
        updated[current] = {
          ...updated[current],
          timeSpent: (updated[current].timeSpent || 0) + timeOnPrev,
        };
      }
      // Mark new card as reached
      if (updated[newIdx]) {
        updated[newIdx] = { ...updated[newIdx], reached: true };
      }
      return updated;
    });
  };

  // ── Save quiz answer into activity ───────────────────────
  const recordQuizAnswer = (cardIndex: number, answerIdx: number, isCorrect: boolean) => {
    setCardActivity(prev => {
      const updated = [...prev];
      if (updated[cardIndex]) {
        updated[cardIndex] = {
          ...updated[cardIndex],
          quizAnswer: answerIdx,
          quizCorrect: isCorrect,
        };
      }
      return updated;
    });
  };

  // ── Save poll vote into activity ─────────────────────────
  const recordPollVote = (cardIndex: number, voteIdx: number) => {
    setCardActivity(prev => {
      const updated = [...prev];
      if (updated[cardIndex]) {
        updated[cardIndex] = {
          ...updated[cardIndex],
          pollVote: voteIdx,
        };
      }
      return updated;
    });
  };

  useEffect(() => {
    if (!shareId) return;
    ensureAnonSession().then(() => {
      setSessionReady(true);
      getCourseByShareId(shareId).then((c) => {
        if (c) {
          setCourse(c);
          getCourseCards(c.id).then(setCards);
          const saved = localStorage.getItem(`tapsy_email_${c.id}`);
          if (saved) setLearnerEmail(saved);
          const savedStarred = localStorage.getItem(`tapsy_starred_${c.id}`);
          if (savedStarred) setStarred(new Set(JSON.parse(savedStarred)));
        }
      });
    });
  }, [shareId]);

  const toggleStar = (e: React.MouseEvent, cardId: string) => {
    e.stopPropagation();
    setStarred(prev => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      if (course) localStorage.setItem(`tapsy_starred_${course.id}`, JSON.stringify([...next]));
      return next;
    });
  };

  // ── Track to DB whenever current card or activity changes ─
  useEffect(() => {
    if (!sessionReady || !course || !learnerEmail || cards.length === 0 || cardActivity.length === 0) return;
    const completed = current >= cards.length;
    trackByEmail(learnerEmail, course.id, shareId!, current, completed, cardActivity);
  }, [current, cardActivity, course, cards.length, learnerEmail, shareId, sessionReady]);

  const isCompleted = current >= cards.length;

  const handleEmailEnter = (email: string) => {
    setLearnerEmail(email);
    if (course) trackByEmail(email, course.id, shareId!, 0, false, cardActivity);
  };

  const goNext = () => {
    setSelectedAnswer(null);
    const nextIdx = current + 1;
    markCardReached(nextIdx);
    setCurrent(nextIdx);
    if (nextIdx >= cards.length) setShowConfetti(true);
  };

  const goPrev = () => {
    setSelectedAnswer(null);
    const prevIdx = Math.max(0, current - 1);
    markCardReached(prevIdx);
    setCurrent(prevIdx);
    setShowConfetti(false);
  };

  // Touch/swipe handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const deltaY = touchStartY.current - e.changedTouches[0].clientY;
    const deltaX = touchStartX.current - e.changedTouches[0].clientX;
    if (viewMode === "horizontal") {
      if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
        if (deltaX > 0 && !isCompleted) goNext();
        else if (deltaX < 0 && current > 0) goPrev();
      }
    } else {
      if (Math.abs(deltaY) > 60 && Math.abs(deltaY) > Math.abs(deltaX) * 1.5) {
        if (deltaY > 0 && !isCompleted) goNext();
        else if (deltaY < 0 && current > 0) goPrev();
      }
    }
  };

  const handleShare = () => navigator.clipboard.writeText(window.location.href);

  // ── Poll vote ─────────────────────────────────────────────
  const handlePollVote = async (card: CourseCard, optionIndex: number) => {
    if (pollVotes[card.id] !== undefined || votingCardId === card.id) return;
    setPollVotes((prev) => ({ ...prev, [card.id]: optionIndex }));
    recordPollVote(current, optionIndex); // ← save to activity
    setCards((prev) =>
      prev.map((c) => {
        if (c.id !== card.id || c.type !== "poll") return c;
        return {
          ...c,
          options: c.options.map((opt, i) =>
            i === optionIndex ? { ...opt, votes: (opt.votes || 0) + 1 } : opt
          ),
        };
      })
    );
    setVotingCardId(card.id);
    try {
      if (card.type === "poll") {
        const updated = card.options.map((opt, i) =>
          i === optionIndex ? { ...opt, votes: (opt.votes || 0) + 1 } : opt
        );
        await db.updateDocument(DB_ID, "cards", card.id, { options: JSON.stringify(updated) });
      }
    } catch (e) {
      console.error("Vote failed:", e);
      setPollVotes((prev) => { const n = { ...prev }; delete n[card.id]; return n; });
    } finally {
      setVotingCardId(null);
    }
  };

  const getPollPct = (votes: number, options: { votes: number }[]) => {
    const total = options.reduce((s, o) => s + (o.votes || 0), 0);
    return total === 0 ? 0 : Math.round((votes / total) * 100);
  };

  // ── Render card content ───────────────────────────────────
  const renderCardContent = (card: CourseCard) => {
    if (card.type === "podcast") {
      const c = card as any;
      return (
        <div className="flex-1 flex flex-col px-8 py-10">
          <div className="flex-1 flex items-center justify-center">
            <PodcastCard topic={c.title ?? "Podcast Discussion"} audioFileId={c.audioFileId ?? null} linkUrl={c.linkUrl ?? (c as any).videoUrl ?? null} />
          </div>
        </div>
      );
    }

    if (card.type === "video") {
      const c = card as any;
      const videoId = c.videoUrl ? getYouTubeId(c.videoUrl) : null;
      return (
        <div className="flex-1 flex flex-col p-8 justify-center">
          <h2 className="font-heading text-2xl md:text-3xl font-bold mb-6 text-center leading-tight tracking-tight">
            {renderMarkdownText(c.title)}
          </h2>
          <div className="relative w-full aspect-video rounded-3xl overflow-hidden bg-white/5 border border-white/10 shadow-2xl mb-8 group/video">
            {c.imageUrl ? (
              <img src={c.imageUrl} alt={c.title} className="w-full h-full object-cover transition-transform group-hover/video:scale-105" />
            ) : videoId ? (
              <iframe src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`} className="absolute inset-0 w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/20">
                <Layout className="w-10 h-10" />
                <p className="text-xs font-bold uppercase tracking-widest">Video Experience</p>
              </div>
            )}
          </div>
          {c.body && (
            <div className="bg-white/5 border border-white/5 rounded-2xl p-4 text-muted-foreground leading-relaxed text-center text-sm italic">
              {renderMarkdownText(c.body)}
            </div>
          )}
        </div>
      );
    }

    if (card.type === "info") {
      return (
        <div className="flex-1 flex flex-col justify-center p-10">
          {(card as any).imageUrl ? (
            <div className="relative mb-8">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                className="w-full rounded-3xl overflow-hidden aspect-square shadow-2xl border border-white/10"
              >
                <img src={(card as any).imageUrl} alt={card.title} className="w-full h-full object-cover" />
              </motion.div>
              <div className="absolute -inset-4 bg-primary/20 blur-3xl -z-10 rounded-full opacity-30" />
            </div>
          ) : card.emoji ? (
            <motion.div
              initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}
              className="w-24 h-24 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center text-5xl mb-8 mx-auto shadow-xl"
            >
              {card.emoji}
            </motion.div>
          ) : null}
          <h2 className="font-heading text-3xl md:text-4xl font-bold mb-4 text-center leading-tight tracking-tight">
            {renderMarkdownText(card.title)}
          </h2>
          <div className="text-muted-foreground font-medium leading-relaxed text-center text-sm md:text-base space-y-4">
            {renderMarkdownText(card.body)}
          </div>
        </div>
      );
    }

    if (card.type === "quiz") {
      return (
        <div className="flex-1 flex flex-col justify-center p-8">
          <div className="w-12 h-12 rounded-2xl bg-secondary/10 border border-secondary/20 flex items-center justify-center mb-6 mx-auto">
            <Check className="w-6 h-6 text-secondary" />
          </div>
          <h2 className="font-heading text-2xl font-bold mb-8 text-center leading-snug tracking-tight">
            {renderMarkdownText(card.question)}
          </h2>
          <div className="space-y-3">
            {card.options.map((opt, i) => {
              const isSelected = selectedAnswer === i;
              const showResult = selectedAnswer !== null;
              return (
                <motion.button
                  key={i}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    if (selectedAnswer === null) {
                      setSelectedAnswer(i);
                      recordQuizAnswer(current, i, opt.isCorrect);
                    }
                  }}
                  className={`w-full text-left px-5 py-4 rounded-2xl border transition-all text-sm font-bold flex items-center gap-4 ${showResult
                    ? opt.isCorrect
                      ? "border-primary bg-primary/10 text-primary shadow-[0_0_20px_rgba(var(--primary-glow),0.1)]"
                      : isSelected
                        ? "border-red-500/40 bg-red-500/10 text-red-400"
                        : "border-white/[0.04] text-muted-foreground opacity-50"
                    : "border-white/10 bg-white/[0.03] text-white/90 hover:border-primary/40 hover:bg-primary/5 shadow-sm"
                    }`}
                >
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs border ${showResult && opt.isCorrect ? "bg-primary text-black border-transparent" : "bg-white/5 border-white/10 text-muted-foreground"}`}>
                    {String.fromCharCode(65 + i)}
                  </span>
                  {renderMarkdownText(opt.text)}
                </motion.button>
              );
            })}
          </div>
          {selectedAnswer !== null && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mt-8 p-5 rounded-2xl text-sm leading-relaxed border ${card.options[selectedAnswer]?.isCorrect
                ? "bg-primary/5 text-primary/90 border-primary/20"
                : "bg-red-500/5 text-red-400/90 border-red-500/20"
                }`}
            >
              <div className="font-bold uppercase tracking-widest text-[10px] mb-1 opacity-60">Result Insight</div>
              {renderMarkdownText(card.explanation)}
            </motion.div>
          )}
        </div>
      );
    }

    if (card.type === "poll") {
      const hasVoted = pollVotes[card.id] !== undefined;
      const votedIndex = pollVotes[card.id];
      const isSubmitting = votingCardId === card.id;
      return (
        <div className="flex-1 flex flex-col justify-center p-8">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-6 mx-auto">
            <ListFilter className="w-6 h-6 text-primary" />
          </div>
          <h2 className="font-heading text-2xl font-bold mb-8 text-center leading-snug tracking-tight">
            {renderMarkdownText(card.question)}
          </h2>
          <div className="space-y-3">
            {card.options.map((opt, i) => {
              const pct = getPollPct(opt.votes || 0, card.options);
              const isVotedOption = votedIndex === i;
              return (
                <motion.button
                  key={i}
                  whileTap={!hasVoted ? { scale: 0.98 } : {}}
                  onClick={() => !hasVoted && !isSubmitting && handlePollVote(card, i)}
                  disabled={isSubmitting}
                  className={`relative w-full text-left px-5 py-4 rounded-2xl border overflow-hidden transition-all text-sm font-bold ${hasVoted
                    ? isVotedOption ? "border-primary bg-primary/5" : "border-white/[0.04] opacity-50"
                    : "border-white/10 bg-white/[0.03] text-white/90 hover:border-primary/40 hover:bg-primary/5 cursor-pointer shadow-sm"
                    }`}
                >
                  {hasVoted && (
                    <motion.div
                      className={`absolute inset-0 ${isVotedOption ? "bg-primary/10" : "bg-white/[0.02]"}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                    />
                  )}
                  <div className="relative flex items-center justify-between gap-4">
                    <span className={hasVoted && isVotedOption ? "text-primary" : ""}>
                      {renderMarkdownText(opt.text)}
                    </span>
                    {hasVoted && (
                      <span className={`shrink-0 font-heading font-bold ${isVotedOption ? "text-primary" : "text-muted-foreground"}`}>
                        {pct}%
                      </span>
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[10px] text-muted-foreground text-center mt-6 uppercase tracking-widest font-bold">
            {isSubmitting ? "Syncing..." : hasVoted ? "Vote Casted" : "Choose to participate"}
          </motion.p>
        </div>
      );
    }
    return null;
  };

  // ── Loading state ─────────────────────────────────────────
  if (!course) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // ── EMAIL GATE ────────────────────────────────────────────
  if (!learnerEmail) {
    return <EmailGate course={course} onEnter={handleEmailEnter} />;
  }

  // ── MAIN COURSE VIEW ──────────────────────────────────────
  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden text-white"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Dynamic Backgrounds */}
      <div className="absolute inset-0 pointer-events-none opacity-20">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-primary/20 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-secondary/20 rounded-full blur-[100px]" />
      </div>

      {/* Confetti */}
      {showConfetti && (
        <div className="fixed inset-0 pointer-events-none z-50">
          {Array.from({ length: 50 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 rounded-full"
              initial={{ top: "-5%", left: `${Math.random() * 100}%`, opacity: 1 }}
              animate={{ top: "110%", opacity: 0, rotate: Math.random() * 360 }}
              transition={{ duration: 2 + Math.random() * 1.5, delay: Math.random() * 0.5 }}
              style={{ backgroundColor: ["#C6FF00", "#A78BFA", "#FF6B6B", "#4ADE80", "#FBBF24"][i % 5] }}
            />
          ))}
        </div>
      )}

      {/* Top bar */}
      <header className="flex items-center justify-between px-6 pt-safe pt-6 pb-4 z-40 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowNav(true)}
            className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center hover:bg-white/[0.08] transition-all"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-sm font-bold truncate max-w-[120px] sm:max-w-[200px]">{course.title}</h1>
            <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">
              Card {Math.min(current + 1, cards.length)} of {cards.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-white/[0.04] border border-white/[0.08] rounded-xl p-1">
            <button
              onClick={() => setViewMode("vertical")}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${viewMode === "vertical" ? "bg-primary text-primary-foreground shadow-lg" : "text-muted-foreground hover:text-white"}`}
              title="Vertical Flow"
            >
              <Rows3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("horizontal")}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${viewMode === "horizontal" ? "bg-primary text-primary-foreground shadow-lg" : "text-muted-foreground hover:text-white"}`}
              title="Horizontal Deck"
            >
              <GalleryHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Drawer */}
      <AnimatePresence>
        {showNav && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowNav(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-md z-[60]"
            />
            <motion.aside
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 left-0 w-full max-w-[320px] bg-[#0a0a0a] border-r border-white/10 z-[70] flex flex-col p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="font-heading font-bold text-xl">Deck Explorer</h2>
                  <p className="text-xs text-muted-foreground mt-1">Navigate through cards</p>
                </div>
                <button onClick={() => setShowNav(false)} className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center"><X className="w-5 h-5" /></button>
              </div>

              <div className="flex items-center gap-2 mb-6">
                <button
                  onClick={() => setFilterStarred(!filterStarred)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold transition-all ${filterStarred ? "bg-yellow-400/10 border-yellow-400/30 text-yellow-400" : "bg-white/5 border-white/10 text-muted-foreground"}`}
                >
                  <Star className={`w-3.5 h-3.5 ${filterStarred ? "fill-yellow-400" : ""}`} />
                  {filterStarred ? "Showing Starred" : "Filter Starred"}
                </button>
                <button
                  onClick={() => { setShowNav(false); setCurrent(cards.length); }}
                  className="w-11 h-11 flex items-center justify-center bg-white/5 border border-white/10 rounded-xl text-muted-foreground hover:text-white"
                  title="Go to Completion"
                >
                  <Check className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-2">
                {cards.map((card, i) => {
                  const isStarred = starred.has(card.id);
                  if (filterStarred && !isStarred) return null;
                  const isCurrent = current === i;
                  return (
                    <button
                      key={card.id}
                      onClick={() => { setCurrent(i); setShowNav(false); markCardReached(i); }}
                      className={`w-full flex items-center gap-4 p-3 rounded-2xl border transition-all text-left group ${isCurrent ? "bg-primary/10 border-primary/30 ring-1 ring-primary/20" : "bg-white/[0.03] border-white/5 hover:border-white/10"}`}
                    >
                      <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center text-xs font-bold border transition-colors ${isCurrent ? "bg-primary text-primary-foreground border-primary/20" : "bg-white/5 border-white/10 text-muted-foreground group-hover:text-white"}`}>
                        {i + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold truncate ${isCurrent ? "text-primary" : "text-white/80"}`}>
                          {card.type === 'quiz' || card.type === 'poll' ? card.question : card.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-bold">{card.type}</span>
                          {isStarred && <Star className="w-2.5 h-2.5 fill-yellow-400 text-yellow-400" />}
                        </div>
                      </div>
                      {i < current && !isCurrent && <Check className="w-4 h-4 text-primary opacity-50" />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-6 mt-6 border-t border-white/5">
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${(Math.min(current + 1, cards.length) / cards.length) * 100}%` }} />
                  </div>
                  <span className="shrink-0 font-bold font-mono">{Math.round((Math.min(current + 1, cards.length) / cards.length) * 100)}%</span>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Card area */}
      <div className="flex-1 relative overflow-hidden flex flex-col items-center justify-center">
        <AnimatePresence mode="wait">
          {isCompleted ? (
            <motion.div
              key="complete"
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="absolute inset-0 flex flex-col items-center justify-center text-center px-8"
            >
              <div className="relative mb-8">
                <motion.div
                  initial={{ scale: 0 }} animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
                  className="w-24 h-24 rounded-full bg-primary/20 flex items-center justify-center text-5xl relative z-10"
                >
                  🏆
                </motion.div>
                <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-full" />
              </div>

              <h2 className="font-heading text-4xl font-bold mb-3 tracking-tight">Magnificent!</h2>
              <p className="text-muted-foreground mb-8 text-sm leading-relaxed max-w-[280px]">
                You've mastered "<span className="text-white font-bold">{course.title}</span>" in one sitting.
              </p>

              <div className="grid grid-cols-2 gap-3 w-full max-w-sm mb-8">
                <div className="glass-card p-4 rounded-3xl bg-white/[0.04]">
                  <p className="text-2xl font-bold font-heading text-primary">{cards.length}</p>
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Concepts</p>
                </div>
                <div className="glass-card p-4 rounded-3xl bg-white/[0.04]">
                  <p className="text-2xl font-bold font-heading text-secondary">{starred.size}</p>
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Stars</p>
                </div>
              </div>

              <div className="flex flex-col gap-3 w-full max-w-sm">
                <button
                  onClick={handleShare}
                  className="flex items-center justify-center gap-3 px-8 py-4 rounded-2xl bg-primary text-black font-heading font-bold text-sm shadow-[0_8px_30px_rgba(var(--primary-glow),0.4)] transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Share2 className="w-5 h-5" /> Share Achievement
                </button>
                <button
                  onClick={() => { setCurrent(0); setFilterStarred(false); }}
                  className="px-8 py-3 rounded-2xl border border-white/10 text-muted-foreground hover:text-white hover:bg-white/5 transition-all text-sm font-bold"
                >
                  Review from beginning
                </button>
              </div>
            </motion.div>
          ) : viewMode === "vertical" ? (
            <motion.div
              key={`v-${current}`}
              initial={{ opacity: 0, scale: 0.9, y: 100 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -100 }}
              transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center p-4"
            >
              <div
                className="glass-card relative w-full overflow-hidden flex flex-col shadow-2xl rounded-[32px] border-white/20"
                style={{
                  maxWidth: "420px",
                  aspectRatio: "9/16",
                  maxHeight: "calc(100vh - 180px)",
                  boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)"
                }}
              >
                {/* Header info in card */}
                <div className="absolute top-5 inset-x-5 z-20 flex justify-between items-center bg-black/20 backdrop-blur-md rounded-2xl p-2 pl-3 border border-white/10">
                  <div className="flex items-center gap-2">
                    <Star
                      onClick={(e) => toggleStar(e, cards[current].id)}
                      className={`w-4 h-4 cursor-pointer transition-all ${starred.has(cards[current].id) ? "fill-yellow-400 text-yellow-400 scale-110" : "text-white/20 hover:text-white/40"}`}
                    />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">Card {current + 1}</span>
                  </div>
                  <div className="flex gap-1">
                    {Array.from({ length: Math.min(cards.length, 5) }).map((_, i) => (
                      <div key={i} className={`w-1 h-1 rounded-full ${i === (current % 5) ? "bg-primary" : "bg-white/20"}`} />
                    ))}
                  </div>
                </div>

                {renderCardContent(cards[current])}

                {/* Vertical Swipe Hint */}
                <div className="absolute bottom-6 inset-x-0 flex flex-col items-center gap-1 opacity-20 pointer-events-none">
                  <ChevronUp className="w-4 h-4 animate-bounce" />
                  <span className="text-[10px] font-bold uppercase tracking-widest">Swipe Up</span>
                </div>
              </div>
            </motion.div>
          ) : (
            /* ── Horizontal / slide mode ── */
            <motion.div
              key={`h-${current}`}
              initial={{ opacity: 0, scale: 0.9, x: 200 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.9, x: -200 }}
              transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center"
            >
              <div
                className="glass-card relative w-full overflow-hidden flex flex-col shadow-2xl rounded-[32px] border-white/20"
                style={{
                  maxWidth: "420px",
                  aspectRatio: "9/16",
                  maxHeight: "calc(100vh - 180px)",
                  boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)"
                }}
              >
                <div className="absolute top-5 inset-x-5 z-20 flex justify-between items-center bg-black/20 backdrop-blur-md rounded-2xl p-2 pl-3 border border-white/10">
                  <div className="flex items-center gap-2">
                    <Star
                      onClick={(e) => toggleStar(e, cards[current].id)}
                      className={`w-4 h-4 cursor-pointer transition-all ${starred.has(cards[current].id) ? "fill-yellow-400 text-yellow-400 scale-110" : "text-white/20 hover:text-white/40"}`}
                    />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">Slide {current + 1}</span>
                  </div>
                  <div className="flex gap-1">
                    {Array.from({ length: Math.min(cards.length, 5) }).map((_, i) => (
                      <div key={i} className={`w-1 h-1 rounded-full ${i === (current % 5) ? "bg-primary" : "bg-white/20"}`} />
                    ))}
                  </div>
                </div>

                {renderCardContent(cards[current])}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* tapsy watermark */}
      <div className="fixed bottom-4 right-5 z-40 pointer-events-none">
        <span className="font-heading font-bold text-lg text-white/20 tracking-widest">tapsy</span>
      </div>

      {/* Floating Controls */}
      {!isCompleted && (
        <nav className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 flex items-center gap-6 p-2 rounded-[24px] bg-black/40 backdrop-blur-xl border border-white/10 shadow-2xl">
          <button
            onClick={goPrev}
            disabled={current === 0}
            className="w-14 h-14 rounded-2xl flex items-center justify-center text-white/40 hover:text-white hover:bg-white/5 disabled:opacity-0 transition-all active:scale-90"
          >
            {viewMode === "vertical" ? <ChevronUp className="w-7 h-7" /> : <ChevronLeft className="w-7 h-7" />}
          </button>

          <div className="flex items-center gap-1.5 px-2">
            {Array.from({ length: Math.min(cards.length, 3) }).map((_, i) => (
              <div key={i} className={`w-1.5 h-1.5 rounded-full transition-all ${i === (current % 3) ? "bg-primary w-4" : "bg-white/20"}`} />
            ))}
          </div>

          <button
            onClick={goNext}
            className="w-14 h-14 rounded-2xl bg-primary text-black flex items-center justify-center shadow-lg active:scale-90 transition-all"
          >
            {viewMode === "vertical" ? <ChevronDown className="w-7 h-7" /> : <ChevronRight className="w-7 h-7" />}
          </button>
        </nav>
      )}
    </div>
  );
};

export default LearnerView;