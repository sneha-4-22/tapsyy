import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence, Reorder } from "framer-motion";
import {
  Eye, Share2, Pencil, Trash2, GripVertical, Plus,
  FileText, HelpCircle, BarChart3, Mic, Video,
  ChevronLeft, ChevronRight, X, BarChart2,
  Users, TrendingUp, CheckCircle2, Filter,
  Brain, Award, Zap, Layers,
} from "lucide-react";
import { Client, Databases, ID, Query } from "appwrite";
import { getCourseCards, getCourse, updateCard, deleteCard, reorderCards, updateCourseAdaptiveMode, loadAdaptiveCards, getAssessmentCache, saveAssessmentCache, saveModules, getModules, createModule, updateModule, deleteModule } from "@/services/courseService";
import { generateAssessmentFromContent, type AssessmentQuestion } from "@/components/Assessment";
import type { Course, CourseCard } from "@/types";
import { toast } from "@/hooks/use-toast";
import EditCardModal from "@/components/EditCardModal";
import LearnerDropdown from "@/components/LearnerDropdown";
import PodcastCard from "@/components/PodcastCard";

const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);

const db = new Databases(client);
const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;

// ─── Types ────────────────────────────────────────────────────────────────────
interface CardActivity {
  cardIndex: number;
  type: string;
  reached: boolean;
  timeSpent: number;
  quizAnswer?: number;
  quizCorrect?: boolean;
  pollVote?: number;
}

interface LearnerSession {
  $id: string;
  courseId: string;
  shareId: string;
  sessionId: string;
  learnerEmail: string;
  compositeKey: string;
  currentCard: number;
  completed: boolean;
  lastViewedAt: string;
  completedAt?: string;
  $createdAt: string;
  $updatedAt: string;
  cardActivity: CardActivity[];
  preAssessmentScore?: number;
  postAssessmentScore?: number;
  simulationCompleted?: boolean;
  simulationResponses?: string[];
}

const getKey = (s: LearnerSession): string =>
  s.learnerEmail?.includes("@") ? s.learnerEmail : s.sessionId;

const isEmail = (v: string | null | undefined) => !!(v && v.trim().length > 0 && v.includes("@"));

const getPollPct = (votes: number, options: { votes: number }[]) => {
  const total = options.reduce((s, o) => s + (o.votes || 0), 0);
  return total === 0 ? 0 : Math.round((votes / total) * 100);
};

const getYouTubeId = (url: string): string | null => {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\s]+)/,
    /youtube\.com\/embed\/([^&\s]+)/,
  ];
  for (const p of patterns) { const m = url.match(p); if (m) return m[1]; }
  return null;
};

const fmtSec = (s: number) => s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;

const fetchAllSessions = async (courseId: string): Promise<LearnerSession[]> => {
  try {
    const res = await db.listDocuments(DB_ID, "learner_sessions", [
      Query.equal("courseId", courseId),
      Query.orderDesc("$createdAt"),
      Query.limit(5000),
    ]);
    return res.documents.map((doc: any) => ({
      ...doc,
      preAssessmentScore: doc.preAssessmentScore ?? undefined,
      postAssessmentScore: doc.postAssessmentScore ?? undefined,
      simulationCompleted: doc.simulationCompleted ?? undefined,
      simulationResponses: doc.simulationResponses ?? undefined,
      cardActivity: (() => {
        try {
          if (!doc.cardActivity || !Array.isArray(doc.cardActivity)) return [];
          return doc.cardActivity.map((s: string) => {
            try { return JSON.parse(s); } catch { return null; }
          }).filter(Boolean);
        } catch { return []; }
      })(),
    })) as LearnerSession[];
  } catch (e) {
    console.error("fetchAllSessions:", e);
    return [];
  }
};

// ═══════════════════════════════════════════════════════════
// PER-CARD INLINE ANALYTICS PANEL
// ═══════════════════════════════════════════════════════════
const CardAnalyticsPanel = ({
  card, cardIdx, sessions, selectedFilter,
}: {
  card: CourseCard; cardIdx: number; sessions: LearnerSession[]; selectedFilter: string;
}) => {
  const getActivity = (session: LearnerSession) => {
    const byId = session.cardActivity.find((a: any) => a.cardId === card.id);
    if (byId) return byId;
    return session.cardActivity[cardIdx] ?? null;
  };

  let totalPool: number;
  let reachedCount: number;
  let filteredSessions: LearnerSession[];

  if (selectedFilter === "all") {
    const allKeys = new Set(sessions.map(getKey));
    totalPool = allKeys.size;
    const reachedSessions = sessions.filter(s => {
      if (s.cardActivity.length > 0) return getActivity(s)?.reached;
      return (s.currentCard ?? 0) >= cardIdx;
    });
    reachedCount = new Set(reachedSessions.map(getKey)).size;
    filteredSessions = sessions;
  } else {
    filteredSessions = sessions.filter(s => s.learnerEmail === selectedFilter);
    totalPool = 1;
    const userSession = filteredSessions[0];
    if (userSession) {
      reachedCount = userSession.cardActivity.length > 0
        ? (userSession.cardActivity[cardIdx]?.reached ? 1 : 0)
        : (userSession.currentCard >= cardIdx ? 1 : 0);
    } else {
      reachedCount = 0;
    }
  }

  const pct = totalPool > 0 ? Math.round((reachedCount / totalPool) * 100) : 0;
  const pctColor = pct >= 80 ? "text-emerald-400" : pct >= 50 ? "text-amber-400" : "text-red-400";
  const barGradient = pct >= 80 ? "from-emerald-600 to-emerald-400" : pct >= 50 ? "from-amber-600 to-amber-400" : "from-red-600 to-red-400";

  const quizStats = card.type === "quiz" ? (() => {
    const answered = filteredSessions.filter(s => getActivity(s)?.quizAnswer != null);
    const correct = answered.filter(s => getActivity(s)?.quizCorrect);
    const dist = card.options.map((opt, i) => ({
      text: opt.text, isCorrect: opt.isCorrect,
      count: answered.filter(s => getActivity(s)?.quizAnswer === i).length,
    }));
    return { answered: answered.length, correct: correct.length, dist, total: answered.length || 1 };
  })() : null;

  const pollStats = card.type === "poll" ? (() => {
    const voted = filteredSessions.filter(s => getActivity(s)?.pollVote != null);
    const dist = card.options.map((opt, i) => ({
      text: opt.text,
      votes: voted.filter(s => getActivity(s)?.pollVote === i).length,
    }));
    return { voted: voted.length, dist };
  })() : null;

  const avgTime = (() => {
    if (selectedFilter !== "all") {
      const act = getActivity(filteredSessions[0]);
      if (!act?.reached || !act?.timeSpent) return null;
      return fmtSec(act.timeSpent);
    }
    const withTime = filteredSessions.filter(s => getActivity(s)?.reached && getActivity(s)?.timeSpent > 0);
    if (withTime.length === 0) return null;
    const avg = Math.round(withTime.reduce((sum, s) => sum + (getActivity(s)?.timeSpent || 0), 0) / withTime.length);
    return fmtSec(avg);
  })();

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      style={{ overflow: "hidden", width: "100%" }}
    >
      <div className="flex justify-center">
        <div className="w-px h-2 bg-white/[0.12]" />
      </div>
      <div className="glass-card p-5 shadow-2xl">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center">
            <BarChart3 className="w-4 h-4 text-blue-400" />
          </div>
          <h4 className="text-xs font-bold uppercase tracking-widest text-white/50">Performance Insights</h4>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="glass-card bg-white/5 border-white/5 p-3 rounded-xl">
            <span className="text-[10px] text-muted-foreground uppercase block mb-1">Engagement</span>
            <div className="flex items-baseline gap-1">
              <span className={`text-xl font-bold font-heading ${pctColor}`}>{pct}%</span>
              <span className="text-[10px] text-muted-foreground">reach</span>
            </div>
            <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden mt-2">
              <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} className={`h-full bg-gradient-to-r ${barGradient}`} />
            </div>
          </div>
          <div className="glass-card bg-white/5 border-white/5 p-3 rounded-xl">
            <span className="text-[10px] text-muted-foreground uppercase block mb-1">
              {selectedFilter !== "all" ? "Time Spent" : "Avg Time"}
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-bold font-heading text-blue-400">{avgTime || "—"}</span>
            </div>
            <p className="text-[10px] text-muted-foreground mt-2">Time on card</p>
          </div>
        </div>

        {quizStats && quizStats.answered > 0 && (
          <div className="space-y-3 mb-6">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">Quiz Results</span>
              <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20">
                {quizStats.correct}/{quizStats.answered} CORRECT
              </span>
            </div>
            <div className="space-y-2">
              {quizStats.dist.map((opt, oi) => {
                const p = quizStats.total > 0 ? Math.round((opt.count / quizStats.total) * 100) : 0;
                return (
                  <div key={oi} className="relative rounded-xl border border-white/5 bg-white/[0.02] overflow-hidden hover:bg-white/[0.04] transition-colors">
                    <div className={`absolute inset-y-0 left-0 ${opt.isCorrect ? "bg-emerald-500/10" : "bg-white/5"}`} style={{ width: `${p}%` }} />
                    <div className="relative flex items-center justify-between px-3 py-2 text-xs">
                      <span className="text-white/70 truncate flex-1 pr-4">
                        <span className="font-bold text-[10px] opacity-40 mr-2">{String.fromCharCode(65 + oi)}</span>{opt.text}
                      </span>
                      <span className={`font-mono font-bold ${opt.isCorrect ? "text-emerald-400" : p > 0 ? "text-white" : "text-white/20"}`}>{p}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {pollStats && pollStats.voted > 0 && (
          <div className="space-y-3 mb-6">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">Vote Distribution</span>
              <span className="text-[10px] font-mono bg-primary/10 text-primary px-2 py-0.5 rounded border border-primary/20">
                {pollStats.voted} TOTAL VOTES
              </span>
            </div>
            <div className="space-y-2">
              {pollStats.dist.map((opt, oi) => {
                const p = pollStats.voted > 0 ? Math.round((opt.votes / pollStats.voted) * 100) : 0;
                return (
                  <div key={oi} className="relative rounded-xl border border-white/5 bg-white/[0.02] overflow-hidden hover:bg-white/[0.04] transition-colors">
                    <div className="absolute inset-y-0 left-0 bg-primary/10" style={{ width: `${p}%` }} />
                    <div className="relative flex items-center justify-between px-3 py-2 text-xs">
                      <span className="text-white/70 truncate flex-1 pr-4">{opt.text}</span>
                      <span className={`font-mono font-bold ${p > 0 ? "text-primary" : "text-white/20"}`}>{p}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {selectedFilter !== "all" && getActivity(filteredSessions[0])?.reached && (
          <div className="bg-primary/5 border border-primary/10 rounded-xl p-3 mb-4">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-[10px] text-primary uppercase font-bold tracking-widest">User Action</span>
            </div>
            {(() => {
              const act = getActivity(filteredSessions[0]);
              if (act.quizAnswer != null) return (
                <div className="text-xs">
                  Chose <span className="text-white font-bold">Option {String.fromCharCode(65 + act.quizAnswer)}</span>
                  {" — "}{act.quizCorrect ? <span className="text-emerald-400 font-bold">Correct</span> : <span className="text-red-400 font-bold">Incorrect</span>}
                </div>
              );
              if (act.pollVote != null) return (
                <div className="text-xs">
                  Voted for <span className="text-white font-bold">"{(card as any).options?.[act.pollVote]?.text}"</span>
                </div>
              );
              return <p className="text-xs text-muted-foreground italic">Viewed card for {act.timeSpent}s</p>;
            })()}
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-white/5">
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2">
              {[...Array(Math.min(3, reachedCount))].map((_, i) => (
                <div key={i} className="w-5 h-5 rounded-full border border-black bg-white/10 flex items-center justify-center overflow-hidden">
                  <Users className="w-2.5 h-2.5 text-white/40" />
                </div>
              ))}
            </div>
            <span className="text-[10px] text-muted-foreground">{reachedCount} of {totalPool} learners engaged</span>
          </div>
          {selectedFilter !== "all" && (
            <div className="flex items-center gap-1.5 bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20 max-w-[120px]">
              <div className="w-1 h-1 rounded-full bg-primary" />
              <span className="text-[10px] text-primary font-bold truncate">{selectedFilter}</span>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};


// ═══════════════════════════════════════════════════════════
// SIMULATION ANALYTICS PANEL — free-response Q+A thread
// ═══════════════════════════════════════════════════════════
const SimulationAnalyticsPanel = ({
  sessions,
  selectedFilter,
}: {
  sessions: LearnerSession[];
  selectedFilter: string;
}) => {
  const parseResponses = (session: LearnerSession) => {
    if (!session.simulationResponses?.length) return [];
    return session.simulationResponses
      .map((r: string) => { try { return JSON.parse(r); } catch { return null; } })
      .filter(Boolean);
  };

  const completedSessions =
    selectedFilter === "all"
      ? sessions.filter((s) => s.simulationResponses && s.simulationResponses.length > 0)
      : sessions.filter(
          (s) => s.learnerEmail === selectedFilter && s.simulationResponses && s.simulationResponses.length > 0
        );

  if (completedSessions.length === 0) return null;

  const isIndividual = selectedFilter !== "all";
  const individualResponses = isIndividual ? parseResponses(completedSessions[0]) : [];

  const avgLength = !isIndividual
    ? Math.round(
        completedSessions.reduce((sum, s) => {
          const rs = parseResponses(s);
          const avg = rs.length
            ? rs.reduce((t: number, r: any) => t + (r.learnerResponse?.length || 0), 0) / rs.length
            : 0;
          return sum + avg;
        }, 0) / completedSessions.length
      )
    : Math.round(
        individualResponses.reduce((t: number, r: any) => t + (r.learnerResponse?.length || 0), 0) /
          Math.max(individualResponses.length, 1)
      );

  return (
    <div
      className="w-full rounded-2xl overflow-hidden shadow-2xl"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-strong)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
      }}
    >
      {/* Header */}
      <div className="flex items-center gap-4 px-5 py-4" style={{ borderBottom: "1px solid var(--border)" }}>
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: "rgba(167,139,250,0.12)" }}>
          <Zap className="w-5 h-5 text-secondary" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground block mb-0.5">
            Simulation
          </span>
          {isIndividual ? (
            <p className="text-sm font-bold" style={{ color: "var(--fg)" }}>
              {individualResponses.length} responses · avg {Math.round(avgLength)} chars each
            </p>
          ) : (
            <p className="text-sm font-bold" style={{ color: "var(--fg)" }}>
              {completedSessions.length} learner{completedSessions.length !== 1 ? "s" : ""} completed
              {" · "}avg {Math.round(avgLength)} chars per response
            </p>
          )}
        </div>
        {!isIndividual && (
          <div className="flex items-center gap-4 shrink-0">
            <div>
              <p className="text-[10px] uppercase tracking-wider mb-0.5 text-muted-foreground">Completed</p>
              <p className="text-lg font-bold font-heading" style={{ color: "var(--fg)" }}>{completedSessions.length}</p>
            </div>
            <div className="w-px h-8 shrink-0" style={{ background: "var(--border)" }} />
            <div>
              <p className="text-[10px] uppercase tracking-wider mb-0.5 text-muted-foreground">Avg depth</p>
              <p className="text-lg font-bold font-heading text-secondary">
                {Math.round(avgLength)}<span className="text-xs font-normal text-muted-foreground ml-1">chars</span>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Individual: full Q+A thread */}
   
{isIndividual && individualResponses.length > 0 && (
  <div className="px-5 py-4">
    <p className="text-[10px] font-bold uppercase tracking-widest mb-3 text-muted-foreground">Response thread</p>
    
    {/* Horizontal scrolling container */}
    <div className="flex gap-3 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      {individualResponses.map((ex: any, i: number) => (
        <div
          key={i}
          className="rounded-2xl overflow-hidden shrink-0 flex flex-col"
          style={{
            border: "1px solid var(--border)",
            width: "260px",
            minWidth: "260px",
          }}
        >
          {/* Question block */}
          <div
            className="px-4 py-2.5 flex-1"
            style={{ background: "var(--muted)", borderBottom: "1px solid var(--border)" }}
          >
            <span className="block text-[9px] font-bold uppercase tracking-widest mb-1 text-secondary">
              {ex.questionType === "opening" ? "Opening" : `Follow-up ${i}`}
            </span>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{ex.questionText}</p>
          </div>

          {/* Answer block */}
          <div className="px-4 py-3">
            <span className="block text-[9px] font-bold uppercase tracking-widest mb-1.5 text-muted-foreground opacity-50">
              Learner
            </span>
            <p className="text-[12px] leading-relaxed" style={{ color: "var(--fg)" }}>
              {ex.learnerResponse}
            </p>
          </div>
        </div>
      ))}
    </div>
  </div>
)}

      {/* All view: nudge to select learner */}
      {!isIndividual && (
        <div className="px-5 py-4 flex items-center gap-2.5" style={{ borderTop: "1px solid var(--border)" }}>
          <Users className="w-4 h-4 text-muted-foreground shrink-0" style={{ opacity: 0.4 }} />
          <p className="text-xs text-muted-foreground" style={{ opacity: 0.7 }}>
            Select an individual learner from the filter above to read their full response thread.
          </p>
        </div>
      )}
    </div>
  );
};

const AnalyticsSummaryBar = ({
  sessions, selectedFilter, onFilterChange, emailOptions,
}: {
  sessions: LearnerSession[]; selectedFilter: string; onFilterChange: (v: string) => void; emailOptions: string[];
}) => {
  const uniqueKeys = new Set(sessions.map(getKey));
  const totalLearners = uniqueKeys.size;
  const completedKeys = new Set(sessions.filter(s => s.completed).map(getKey));
  const completedCount = completedKeys.size;
  const completionRate = totalLearners > 0 ? Math.round((completedCount / totalLearners) * 100) : 0;

  const isIndividual = selectedFilter !== "all";
  const learnerSession = isIndividual ? sessions.find(s => s.learnerEmail === selectedFilter) : null;

  // Simulation stats for "all" view — inline in bar
  const simSessions = sessions.filter(s => s.simulationResponses && s.simulationResponses.length > 0);
  const hasSimData = simSessions.length > 0;

  const Divider = () => (
    <div className="w-px h-4 shrink-0" style={{ background: "var(--border)" }} />
  );

  return (
    <div
       className="my-3 flex items-center gap-2 px-3 py-2 rounded-2xl backdrop-blur-md shadow-2xl [&::-webkit-scrollbar]:hidden"
      style={{
        position: "relative",
        zIndex: 50,
        border: "1px solid var(--border-strong)",
        background: "var(--glass-bg)",
        width: "100%",
       // overflowX: "auto",
      }}
    >
      {/* ── Core stats ── */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <Users className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-bold" style={{ color: "var(--fg)" }}>{totalLearners}</span>
          <span className="text-[10px] text-muted-foreground">learners</span>
        </div>
        <Divider />
        <div className="flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-xs font-bold text-emerald-400">{completionRate}%</span>
          <span className="text-[10px] text-muted-foreground">completion</span>
        </div>
        <Divider />
        <div className="flex items-center gap-1">
          <TrendingUp className="w-3.5 h-3.5 text-secondary" />
          <span className="text-xs font-bold text-secondary">{completedCount}</span>
          <span className="text-[10px] text-muted-foreground">finished</span>
        </div>
      </div>

      {/* ── "All learners" simulation stats inline ── */}
      {!isIndividual && hasSimData && (
        <>
          <div className="w-px h-6 shrink-0 mx-1" style={{ background: "var(--border-strong)" }} />
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-secondary" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Sim</span>
            </div>
            <Divider />
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-muted-foreground">completed</span>
              <span className="text-sm font-bold font-heading text-secondary">{simSessions.length}</span>
            </div>
          </div>
        </>
      )}

      {/* ── Individual learner scores ── */}
      {isIndividual && learnerSession && (
        <>
          {learnerSession.preAssessmentScore !== undefined && (
            <>
              <Divider />
              <div className="flex items-center gap-1 shrink-0">
                <Brain className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[10px] text-muted-foreground">Pre:</span>
                <span className="text-xs font-bold text-amber-400">{learnerSession.preAssessmentScore}%</span>
              </div>
            </>
          )}
          {learnerSession.postAssessmentScore !== undefined && (
            <>
              <Divider />
              <div className="flex items-center gap-1 shrink-0">
                <Award className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[10px] text-muted-foreground">Post:</span>
                <span className="text-xs font-bold text-emerald-400">{learnerSession.postAssessmentScore}%</span>
                {learnerSession.preAssessmentScore !== undefined && (() => {
                  const diff = learnerSession.postAssessmentScore! - learnerSession.preAssessmentScore!;
                  return (
                    <span className={`text-xs font-bold ${diff >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {diff >= 0 ? `▲${diff}%` : `▼${Math.abs(diff)}%`}
                    </span>
                  );
                })()}
              </div>
            </>
          )}
          {learnerSession.simulationCompleted && (
            <>
              <Divider />
              <div className="flex items-center gap-1 shrink-0">
                <Zap className="w-3.5 h-3.5 text-secondary" />
                <span className="text-[10px] text-muted-foreground">Sim:</span>
                <span className="text-xs font-bold text-secondary">Done ✓</span>
              </div>
            </>
          )}
        </>
      )}

      {/* ── Filter dropdown ── */}
      <div
 className="flex items-center gap-2 shrink-0 ml-auto pl-3"
  style={{ borderLeft: "1px solid var(--border)", position: "relative", zIndex: 9999, isolation: "isolate" }}
>
        <Filter className="w-3.5 h-3.5 text-muted-foreground" />
        <div style={{ position: "relative", zIndex: 9999 }}>
          <LearnerDropdown value={selectedFilter} onChange={onFilterChange} emailOptions={emailOptions} totalLearners={totalLearners} />
        </div>
      </div>
    </div>
  );
};

// ─── Add Card Type Modal ──────────────────────────────────────
const AddCardTypeModal = ({ onSelect, onClose }: { onSelect: (t: string) => void; onClose: () => void }) => {
  const types = [
    { type: "info", icon: FileText, label: "Info Card", desc: "Text content with emoji" },
    { type: "quiz", icon: HelpCircle, label: "Quiz", desc: "Multiple choice question" },
    { type: "poll", icon: BarChart3, label: "Poll", desc: "Quick feedback poll" },
    { type: "video", icon: Video, label: "Video", desc: "YouTube embedded video" },
    { type: "podcast", icon: Mic, label: "Podcast", desc: "AI-powered discussion" },
  ];
  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="glass-card p-6 w-full max-w-md">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-heading font-bold text-xl">Add New Card</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {types.map(ct => (
            <motion.button key={ct.type} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={() => onSelect(ct.type)} className="glass-card p-4 text-left hover:bg-white/[0.04] transition-colors group">
              <ct.icon className="w-6 h-6 text-primary mb-2 group-hover:scale-110 transition-transform" />
              <h3 className="font-heading font-bold text-sm mb-1">{ct.label}</h3>
              <p className="text-xs text-muted-foreground">{ct.desc}</p>
            </motion.button>
          ))}
        </div>
      </motion.div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
// MAIN COURSE EDITOR
// ═══════════════════════════════════════════════════════════
const CourseEditor = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [course, setCourse] = useState<Course | null>(null);
  const [cards, setCards] = useState<CourseCard[]>([]);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editingCard, setEditingCard] = useState<CourseCard | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [showAddCardModal, setShowAddCardModal] = useState(false);
  const [insertAtIndex, setInsertAtIndex] = useState<number | null>(null);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [sessions, setSessions] = useState<LearnerSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState("all");
  const [adaptiveMode, setAdaptiveMode] = useState<boolean>(true);
  const [adaptiveToggling, setAdaptiveToggling] = useState(false);
  const [learnerAdaptiveCards, setLearnerAdaptiveCards] = useState<CourseCard[] | null>(null);
  const [learnerAdaptiveLoading, setLearnerAdaptiveLoading] = useState(false);
  const [editorTab, setEditorTab] = useState<"cards" | "assessment">("cards");
  const [assessmentQuestions, setAssessmentQuestions] = useState<AssessmentQuestion[]>([]);
  const [assessmentLoading, setAssessmentLoading] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<AssessmentQuestion | null>(null);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);
  const [selectedModule, setSelectedModule] = useState<string>("all");
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [editingModuleTitle, setEditingModuleTitle] = useState<string>("");
  const [addingModule, setAddingModule] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState("");
const [confirmDeleteModuleId, setConfirmDeleteModuleId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  const handleModuleRename = async (moduleId: string, newTitle: string) => {
    if (!newTitle.trim()) { setEditingModuleId(null); return; }
    await updateModule(moduleId, newTitle.trim());
    setCourse(prev => prev ? {
      ...prev,
      modules: prev.modules?.map(m => m.id === moduleId ? { ...m, title: newTitle.trim() } : m),
    } : prev);
    setEditingModuleId(null);
    toast({ title: "Module renamed ✅" });
  };

  const handleModuleDelete = async (moduleId: string) => {
    if (!id) return;
    const mod = course?.modules?.find(m => m.id === moduleId);
    const cardCount = cards.filter(c => (c as any).moduleId === moduleId).length;
    await deleteModule(id, moduleId);
    setCards(prev => prev.map(c => (c as any).moduleId === moduleId ? { ...c, moduleId: undefined } : c));
    setCourse(prev => prev ? {
      ...prev,
      modules: prev.modules?.filter(m => m.id !== moduleId),
    } : prev);
    if (selectedModule === moduleId) setSelectedModule("all");
    toast({ title: "Module deleted" });
  };

  const handleModuleCreate = async () => {
    if (!id || !newModuleTitle.trim()) return;
    const order = (course?.modules?.length ?? 0) + 1;
    const newMod = await createModule(id, newModuleTitle.trim(), order);
    setCourse(prev => prev ? {
      ...prev,
      modules: [...(prev.modules ?? []), newMod],
    } : prev);
    setNewModuleTitle("");
    setAddingModule(false);
    setSelectedModule(newMod.id);
    toast({ title: `Module "${newMod.title}" created ✅` });
  };

  useEffect(() => {
    if (id) {
      Promise.all([getCourse(id), getModules(id)]).then(([c, mods]) => {
        if (c) {
          setCourse({ ...c, modules: mods });
          setAdaptiveMode(c.adaptiveMode !== undefined ? c.adaptiveMode : true);
        }
      });
      getCourseCards(id).then(async (loadedCards) => {
        setCards(loadedCards);
        const cached = await getAssessmentCache(id, loadedCards.length);
        if (cached) setAssessmentQuestions(cached);
      });
    }
  }, [id]);

  useEffect(() => {
    if (!analyticsOpen || !id) return;
    setSessionsLoading(true);
    fetchAllSessions(id).then(s => { setSessions(s); setSessionsLoading(false); });
  }, [analyticsOpen, id]);

  const emailOptions = Array.from(new Set(sessions.map(s => s.learnerEmail).filter(isEmail))).sort();

  useEffect(() => {
    if (selectedFilter === "all") { setLearnerAdaptiveCards(null); return; }
    if (!id) return;
    const compositeKey = `${selectedFilter.toLowerCase().trim()}_${id}`;
    setLearnerAdaptiveLoading(true);
    loadAdaptiveCards(compositeKey).then((loaded) => {
      setLearnerAdaptiveCards(loaded);
      setLearnerAdaptiveLoading(false);
    });
  }, [selectedFilter, id]);

  useEffect(() => {
    if (selectedFilter !== "all" && !emailOptions.includes(selectedFilter)) setSelectedFilter("all");
  }, [emailOptions]);

  const scrollToCard = useCallback((idx: number) => {
    if (!scrollRef.current) return;
    const els = scrollRef.current.querySelectorAll("[data-card-index]");
    (els[idx] as HTMLElement)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    setActiveIdx(idx);
  }, []);

  const handleAdaptiveToggle = async () => {
    if (!id || adaptiveToggling) return;
    const newVal = !adaptiveMode;
    setAdaptiveToggling(true);
    setAdaptiveMode(newVal);
    try {
      await updateCourseAdaptiveMode(id, newVal);
      setCourse(prev => prev ? { ...prev, adaptiveMode: newVal } : prev);
      toast({
        title: newVal ? "Adaptive Learning ON 🧠" : "Adaptive Learning OFF",
        description: newVal
          ? "Course will adapt based on pre-assessment results."
          : "Learners will see the full course as-is.",
      });
    } catch {
      setAdaptiveMode(!newVal);
      toast({ title: "Failed to update", variant: "destructive" });
    } finally {
      setAdaptiveToggling(false);
    }
  };

  const shareUrl = `${window.location.origin}/learn/${course?.shareId || ""}`;
  const handleCopyLink = () => { navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); toast({ title: "Link copied! 🎉" }); };
  const handlePreview = () => { if (course?.shareId) window.open(`/learn/${course.shareId}`, "_blank"); };

  const handleDeleteCard = async (cardId: string) => {
    if (!confirm("Delete this card?")) return;
    try { await deleteCard(cardId); setCards(p => p.filter(c => c.id !== cardId)); toast({ title: "Card deleted" }); }
    catch { toast({ title: "Delete failed" }); }
  };
  const handleSaveCard = async (updated: Partial<CourseCard>, cardId: string) => {
    await updateCard(cardId, updated);
    const u = updated as any;
    if (u.imageFileId && !u.imageUrl) {
      u.imageUrl = `${import.meta.env.VITE_APPWRITE_ENDPOINT}/storage/buckets/${import.meta.env.VITE_APPWRITE_AUDIO_BUCKET_ID}/files/${u.imageFileId}/view?project=${import.meta.env.VITE_APPWRITE_PROJECT_ID}`;
    }
    setCards(p => p.map(c => c.id === cardId ? ({ ...c, ...u } as CourseCard) : c));
  };
  const handleReorder = async (newCards: CourseCard[]) => {
    setCards(newCards);
    try { await reorderCards(newCards.map((c, i) => ({ id: c.id, order: i + 1 }))); toast({ title: "Order saved! ✅" }); }
    catch { toast({ title: "Save failed" }); }
  };
  const handleAddCard = async (type: string) => {
    if (!id) return;
    setShowAddCardModal(false);
    const order = insertAtIndex !== null ? insertAtIndex + 1 : cards.length + 1;
    let newCard: Partial<CourseCard>;
    if (type === "info") newCard = { type: "info", title: "Key Concept", body: "One clear, punchy idea.\n\nKeep it short.", emoji: "💡", order };
    else if (type === "video") newCard = { type: "video", title: "Video Tutorial", body: "Brief description.", videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", order } as any;
    else if (type === "quiz") newCard = { type: "quiz", question: "What is the most important aspect of effective communication?", options: [{ text: "Active listening", isCorrect: true }, { text: "Speaking loudly", isCorrect: false }, { text: "Complex vocabulary", isCorrect: false }, { text: "Talking more", isCorrect: false }], explanation: "Active listening builds trust.", order };
    else if (type === "poll") newCard = { type: "poll", question: "Which learning method works best for you?", options: [{ text: "Visual (videos, diagrams)", votes: 0 }, { text: "Hands-on practice", votes: 0 }, { text: "Reading", votes: 0 }, { text: "Listening", votes: 0 }], order };
    else if (type === "podcast") newCard = { type: "podcast", title: "Deep Dive: Real-world Applications", order } as any;
    else return;
    try {
      const data: Record<string, unknown> = { courseId: id, type: newCard.type, order, ...(selectedModule !== "all" ? { moduleId: selectedModule } : {}) };
      if (type === "info") { data.title = (newCard as any).title; data.body = (newCard as any).body; data.emoji = (newCard as any).emoji; }
      if (type === "video") { data.title = (newCard as any).title; data.body = (newCard as any).body; data.videoUrl = (newCard as any).videoUrl; }
      if (type === "quiz") { data.question = (newCard as any).question; data.options = JSON.stringify((newCard as any).options); data.explanation = (newCard as any).explanation; }
      if (type === "poll") { data.question = (newCard as any).question; data.options = JSON.stringify((newCard as any).options); }
      if (type === "podcast") { data.title = (newCard as any).title; }
      const created = await db.createDocument(DB_ID, "cards", ID.unique(), data);
      const parsed = { id: created.$id, courseId: id, ...newCard, ...(selectedModule !== "all" ? { moduleId: selectedModule } : {}) } as CourseCard;
      if (insertAtIndex !== null) {
        const nc = [...cards]; nc.splice(insertAtIndex + 1, 0, parsed); setCards(nc);
        await reorderCards(nc.map((c, i) => ({ id: c.id, order: i + 1 })));
      } else { setCards([...cards, parsed]); }
      setInsertAtIndex(null);
      toast({ title: "Card added! ✅", description: "Click the pencil to edit." });
    } catch (e) {
      toast({ title: "Failed to add card", description: e instanceof Error ? e.message : "Try again", variant: "destructive" });
    }
  };

  const modules = course?.modules ?? [];

  const displayCards = (() => {
    const base = learnerAdaptiveCards ?? cards;
    if (selectedModule === "all") return base;
    return base.filter(c => (c as any).moduleId === selectedModule);
  })();

  const renderCard = (card: CourseCard, idx: number) => (
    <div className={`flex flex-col items-center shrink-0 transition-all duration-500 ease-out ${activeIdx === idx ? "scale-[1.08] opacity-100 z-20" : "scale-[0.9] opacity-40 hover:opacity-60 z-10"}`} style={{ width: "420px" }}>
      <div
        data-card-index={idx}
        className={`glass-card w-full min-h-[560px] flex flex-col relative group/card transition-all cursor-grab active:cursor-grabbing overflow-hidden ${activeIdx === idx
          ? "ring-4 ring-primary ring-offset-4 border-primary/50 shadow-[0_0_50px_-12px_rgba(var(--primary-glow),1)]"
          : "hover:border-white/20 border-white/[0.08]"}`}
        onClick={() => { setActiveIdx(idx); scrollToCard(idx); }}
      >
        {activeIdx === idx && (
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-primary to-transparent animate-pulse z-30" />
        )}
        <div className="px-5 pt-5 pb-2 shrink-0 flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-widest text-primary font-bold bg-primary/10 px-2 py-0.5 rounded-md border border-primary/10">{card.type}</span>
          <div className="flex items-center gap-1.5">
            {(() => {
              const mod = modules.find(m => m.id === (card as any).moduleId);
              return mod ? (
                <span className="text-[9px] font-bold uppercase tracking-widest text-secondary bg-secondary/10 px-2 py-0.5 rounded-md border border-secondary/20 truncate max-w-[100px]">
                  {mod.title}
                </span>
              ) : null;
            })()}
            <span className="text-[10px] font-mono text-muted-foreground bg-white/5 px-2 py-0.5 rounded-md">CARD {idx + 1}</span>
          </div>
        </div>
        <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover/card:opacity-100 transition-all z-20 translate-y-[-4px] group-hover/card:translate-y-0">
          <button onClick={e => { e.stopPropagation(); setEditingCard(card); }} className="p-2 rounded-xl glass-card hover:bg-primary/20 hover:text-primary transition-all" title="Edit Card">
            <Pencil className="w-4 h-4" />
          </button>
          <button onClick={e => { e.stopPropagation(); handleDeleteCard(card.id); }} className="p-2 rounded-xl glass-card hover:bg-destructive/20 hover:text-destructive transition-all" title="Delete Card">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
        <div className="absolute top-4 left-4 opacity-0 group-hover/card:opacity-100 transition-all z-20 cursor-grab translate-y-[-4px] group-hover/card:translate-y-0">
          <div className="w-10 h-10 rounded-xl glass-card flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
            <GripVertical className="w-5 h-5" />
          </div>
        </div>

        <div className="px-6 pb-6 pt-2 flex-1 overflow-hidden flex flex-col justify-center text-center">
          {card.type === "info" && (
            <div className="flex flex-col items-center">
              {(card as any).imageUrl ? (
                <div className="w-full aspect-video rounded-2xl overflow-hidden mb-6 border border-white/10 shadow-lg">
                  <img src={(card as any).imageUrl} alt={card.title} className="w-full h-full object-cover" />
                </div>
              ) : card.emoji ? (
                <div className="w-20 h-20 rounded-3xl bg-primary/10 flex items-center justify-center text-4xl mb-6 border border-primary/20 shadow-inner">{card.emoji}</div>
              ) : null}
              <h3 className="font-heading font-bold text-2xl mb-3 leading-tight text-white tracking-tight">{card.title}</h3>
              <p className="text-base text-muted-foreground leading-relaxed line-clamp-8 px-2">{card.body}</p>
            </div>
          )}
          {card.type === "podcast" && (
            <div className="flex-1 flex items-center justify-center">
              <PodcastCard topic={(card as any).title ?? "Podcast Discussion"} audioFileId={(card as any).audioFileId ?? null} linkUrl={(card as any).linkUrl ?? (card as any).videoUrl ?? null} />
            </div>
          )}
          {card.type === "video" && (() => {
            const videoId = (card as any).videoUrl ? getYouTubeId((card as any).videoUrl) : null;
            return (
              <div className="flex flex-col items-center">
                <div className="w-full aspect-video rounded-2xl overflow-hidden mb-4 border border-white/10 shadow-2xl bg-black">
                  {(card as any).imageUrl ? (
                    <img src={(card as any).imageUrl} alt={(card as any).title} className="w-full h-full object-cover" />
                  ) : videoId ? (
                    <iframe src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`} className="w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center border border-red-500/20">
                        <Video className="w-8 h-8 text-red-500" />
                      </div>
                    </div>
                  )}
                </div>
                <h3 className="font-heading font-bold text-xl mb-2 line-clamp-2">{(card as any).title}</h3>
                <p className="text-sm text-muted-foreground line-clamp-2">{(card as any).body || ""}</p>
              </div>
            );
          })()}
          {card.type === "quiz" && (
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center mb-6 border border-amber-500/20">
                <HelpCircle className="w-6 h-6 text-amber-500" />
              </div>
              <h3 className="font-heading font-bold text-xl mb-6 leading-snug line-clamp-4">{card.question}</h3>
              <div className="space-y-3 w-full">
                {card.options.map((opt, oi) => (
                  <div key={oi} className={`text-sm px-4 py-3 rounded-2xl border text-left flex justify-between items-center transition-all ${opt.isCorrect ? "border-primary/40 bg-primary/10 text-primary font-medium" : "border-white/10 bg-white/5 text-muted-foreground"}`}>
                    <span>{opt.text}</span>
                    {opt.isCorrect && <CheckCircle2 className="w-4 h-4" />}
                  </div>
                ))}
              </div>
            </div>
          )}
          {card.type === "poll" && (
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mb-6 border border-primary/20">
                <BarChart2 className="w-6 h-6 text-primary" />
              </div>
              <h3 className="font-heading font-bold text-xl mb-6 leading-snug line-clamp-4">{card.question}</h3>
              <div className="space-y-3 w-full">
                {card.options.map((opt, oi) => {
                  const pct = getPollPct(opt.votes || 0, card.options);
                  return (
                    <div key={oi} className="relative rounded-2xl overflow-hidden border border-white/10 h-12">
                      <div className="absolute inset-y-0 left-0 bg-primary/10 transition-all duration-1000 ease-out" style={{ width: `${pct > 0 ? pct : 5}%` }} />
                      <div className="relative h-full px-4 flex items-center justify-between text-sm">
                        <span className="text-white/80 font-medium truncate pr-4">{opt.text}</span>
                        <span className="text-primary font-bold">{pct > 0 ? `${pct}%` : "0%"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {analyticsOpen && !sessionsLoading && (
          <div className="w-full mt-6">
            <CardAnalyticsPanel key={`panel-${card.id}-${selectedFilter}`} card={card} cardIdx={idx} sessions={sessions} selectedFilter={selectedFilter} />
          </div>
        )}
        {analyticsOpen && sessionsLoading && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex justify-center py-4" style={{ width: "100%" }}>
            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3.5 border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/dashboard")} className="w-8 h-8 rounded-xl border border-white/[0.08] flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/[0.06] transition-all shrink-0">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h1 className="font-heading font-bold text-base truncate max-w-xs">{course?.title || "Loading..."}</h1>
          <span className="text-xs text-muted-foreground bg-white/[0.04] px-2 py-0.5 rounded-md">
            {editorTab === "cards" ? `${cards.length} cards` : `${assessmentQuestions.length} questions`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleAdaptiveToggle}
            disabled={adaptiveToggling}
            title={adaptiveMode ? "Adaptive ON: course adapts based on pre-assessment" : "Adaptive OFF: full course shown as-is"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm transition-all border ${
              adaptiveMode
                ? "bg-secondary/15 text-secondary border-secondary/30 hover:bg-secondary/20"
                : "text-muted-foreground border-white/[0.08] hover:text-foreground hover:bg-white/[0.04]"
            } ${adaptiveToggling ? "opacity-50 cursor-not-allowed" : ""}`}
          >
            <Zap className={`w-4 h-4 ${adaptiveMode ? "fill-secondary" : ""}`} />
            <span className="hidden sm:inline font-medium">Adaptive</span>
            <div className={`relative w-7 h-3.5 rounded-full transition-colors ${adaptiveMode ? "bg-secondary" : "bg-white/[0.15]"}`}>
              <div className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white transition-transform ${adaptiveMode ? "translate-x-3.5" : "translate-x-0.5"}`} />
            </div>
          </button>

          <button
            onClick={() => setAnalyticsOpen(v => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm transition-all ${analyticsOpen ? "bg-primary/15 text-primary border border-primary/30" : "text-muted-foreground hover:text-foreground hover:bg-white/[0.04]"}`}
          >
            <BarChart2 className="w-4 h-4" />
            <span className="hidden sm:inline">Analytics</span>
            <div className={`relative w-7 h-3.5 rounded-full transition-colors ${analyticsOpen ? "bg-primary" : "bg-white/[0.15]"}`}>
              <div className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white transition-transform ${analyticsOpen ? "translate-x-3.5" : "translate-x-0.5"}`} />
            </div>
          </button>
          <button onClick={handlePreview} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-white/[0.04] transition-colors">
            <Eye className="w-4 h-4" /> Preview
          </button>
          <button onClick={() => setShowShareModal(true)} className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-primary text-primary-foreground text-sm font-heading font-bold hover:scale-105 active:scale-95 transition-transform">
            <Share2 className="w-4 h-4" /> Share
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden" style={{ background: "var(--bg)" }}>
        <div className="h-full flex flex-col">
          <div className="sticky top-0 z-30 border-b border-white/[0.04]" style={{ background: "color-mix(in srgb, var(--bg) 95%, transparent)", overflow: "visible" }}>
            <div className="max-w-7xl mx-auto flex items-center justify-between px-6 py-2.5">
              <div className="flex items-center gap-2 flex-wrap">
            {/* Cards / Assessment tabs */}
            <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
              <button
                onClick={() => setEditorTab("cards")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${editorTab === "cards" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"}`}
              >
                <FileText className="w-3.5 h-3.5" /> Cards ({cards.length})
              </button>
              <button
                onClick={() => setEditorTab("assessment")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${editorTab === "assessment" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"}`}
              >
                <Brain className="w-3.5 h-3.5" /> Assessment ({assessmentQuestions.length})
              </button>
            </div>

            {/* Module filter tabs — inline rename + delete + add */}
            {editorTab === "cards" && (
              <div className="flex items-center gap-1 p-1 rounded-xl overflow-x-auto flex-nowrap [&::-webkit-scrollbar]:hidden" style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                <Layers className="w-3.5 h-3.5 text-muted-foreground ml-1 shrink-0" />
                <button
                  onClick={() => setSelectedModule("all")}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${selectedModule === "all" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"}`}
                >
                  All ({cards.length})
                </button>
                {modules.map(m => {
                  const count = cards.filter(c => (c as any).moduleId === m.id).length;
                  const isEditing = editingModuleId === m.id;
                  return (
                    <div key={m.id} className="relative group/mod shrink-0">
                      {isEditing ? (
  <input
    autoFocus
    value={editingModuleTitle}
    onChange={e => setEditingModuleTitle(e.target.value)}
    onBlur={() => setEditingModuleId(null)}   // ← just cancel on blur, don't save
    onKeyDown={e => {
      if (e.key === "Enter") handleModuleRename(m.id, editingModuleTitle);
      if (e.key === "Escape") setEditingModuleId(null);
    }}
    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary/20 text-primary border border-primary/40 outline-none"
    style={{ width: `${Math.max(editingModuleTitle.length * 8, 120)}px` }}
  />
                      ) : (
                        <button
                          onClick={() => setSelectedModule(m.id)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap group/tab ${selectedModule === m.id ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"}`}
                        >
                          {m.title} ({count})
<span
  role="button"
  onClick={e => { e.stopPropagation(); setEditingModuleId(m.id); setEditingModuleTitle(m.title); }}
  className="opacity-0 group-hover/tab:opacity-60 hover:!opacity-100 transition-opacity ml-0.5"
  title="Rename"
>
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
</span>
<span
  role="button"
  onClick={e => { e.stopPropagation(); setConfirmDeleteModuleId(m.id); }}
  className="opacity-0 group-hover/tab:opacity-60 hover:!opacity-100 hover:text-red-400 transition-opacity ml-0.5"
  title="Delete module"
>
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
</span>
   </button>
                      )}
                    
                    </div>
                  );
                })}
                {/* Add Module */}
                {addingModule ? (
                  <input
                    autoFocus
                    value={newModuleTitle}
                    onChange={e => setNewModuleTitle(e.target.value)}
                    onBlur={() => { if (newModuleTitle.trim()) handleModuleCreate(); else setAddingModule(false); }}
                    onKeyDown={e => {
                      if (e.key === "Enter") handleModuleCreate();
                      if (e.key === "Escape") { setAddingModule(false); setNewModuleTitle(""); }
                    }}
                    placeholder="Module name..."
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-secondary/10 text-secondary border border-secondary/30 outline-none w-32 placeholder:text-secondary/40"
                  />
                ) : (
                  <button
                    onClick={() => setAddingModule(true)}
                    className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-bold text-muted-foreground hover:text-secondary hover:bg-secondary/10 transition-all shrink-0 whitespace-nowrap"
                    title="Add new module"
                  >
                    <Plus className="w-3 h-3" /> Module
                  </button>
                )}
              </div>
            )}
          </div>
              {/* {analyticsOpen && (
                <div className="flex items-center gap-1.5 text-[10px] text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20 font-bold uppercase tracking-wider">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /> Live Stats
                </div>
              )} */}
              <div className="flex gap-1.5">
                <button onClick={() => scrollToCard(Math.max(0, activeIdx - 1))} disabled={activeIdx === 0}
                  className="w-8 h-8 rounded-xl border border-white/[0.08] bg-white/[0.02] flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 transition-all hover:bg-white/[0.04]">
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button onClick={() => scrollToCard(Math.min(cards.length - 1, activeIdx + 1))} disabled={activeIdx >= cards.length - 1}
                  className="w-8 h-8 rounded-xl border border-white/[0.08] bg-white/[0.02] flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 transition-all hover:bg-white/[0.04]">
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            <AnimatePresence>
              {analyticsOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  style={{ overflow: "visible" }}
                >
                  <div className="mx-auto px-4" style={{ position: "relative", zIndex: 50, maxWidth: "960px" }}>
                    <AnalyticsSummaryBar
                      sessions={sessions}
                      selectedFilter={selectedFilter}
                      onFilterChange={setSelectedFilter}
                      emailOptions={emailOptions}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Assessment Tab View */}
          {editorTab === "assessment" && (
            <div className="flex-1 overflow-x-auto overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]" style={{ background: "var(--bg)" }}>
              <div style={{ paddingTop: "3rem", paddingBottom: "3rem" }}>
                <div className="max-w-3xl mx-auto px-6 mb-8">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="font-heading font-bold text-xl">Assessment Questions</h2>
                    <p className="text-xs text-muted-foreground mt-1">Pre & Post assessment use the same questions · Learners see these before and after the course</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {assessmentLoading && (
                      <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    )}
                    <button
                      onClick={async () => {
                        if (!id || !course) return;
                        setAssessmentLoading(true);
                        try {
                          const { generateAssessmentFromContent } = await import("@/components/Assessment");
                          const summaries = cards.map(c => ({
                            type: c.type,
                            title: (c as any).title,
                            body: (c as any).body,
                            question: (c as any).question,
                            options: (c as any).options,
                            explanation: (c as any).explanation,
                          }));
                          const qs = await generateAssessmentFromContent(course.topic || course.title, summaries);
                          setAssessmentQuestions(qs);
                          await saveAssessmentCache(id, qs, cards.length);
                          toast({ title: "Assessment regenerated! ✅" });
                          // Track tokens
                          try {
                            const { getCurrentUser } = await import("@/services/authService");
                            const { consumeTokens } = await import("@/services/tokenService");
                            const user = await getCurrentUser();
                            if (user) await consumeTokens(user.$id, 800 * qs.length);
                          } catch { /* empty */ }
                        } catch (err) {
                          console.error("Assessment generation error:", err);
                          toast({ title: "Failed to generate", description: err instanceof Error ? err.message : String(err), variant: "destructive" });
                        }
                        setAssessmentLoading(false);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border border-white/[0.08] text-muted-foreground hover:text-foreground hover:bg-white/[0.04]"
                    >
                      <Brain className="w-3.5 h-3.5" /> Regenerate
                    </button>
                  </div>
                </div>

                {assessmentQuestions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                      <Brain className="w-8 h-8 text-primary/40" />
                    </div>
                    <p className="text-sm text-muted-foreground text-center">No assessment questions yet.<br/>Click Regenerate to create them from your course content.</p>
                  </div>
                ) : (
                  <div className="flex items-center gap-0 w-max pb-10" style={{ paddingLeft: "5rem", paddingRight: "5rem" }}>
                    {assessmentQuestions.map((q, idx) => (
                      <div key={idx} className="flex items-center group/item shrink-0">
                      <motion.div
                        initial={{ opacity: 0, x: 40 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.04 }}
                        className={`glass-card relative group/q shrink-0 flex flex-col transition-all duration-500 ease-out cursor-pointer ${editingQuestionIdx === idx ? "scale-[1.08] opacity-100 z-20 ring-4 ring-primary ring-offset-4 border-primary/50 shadow-[0_0_50px_-12px_rgba(var(--primary-glow),1)]" : "scale-[0.9] opacity-40 hover:opacity-60 z-10"}`}
                        style={{ width: "420px", height: "560px" }}
                        onClick={() => setEditingQuestionIdx(editingQuestionIdx === idx ? null : idx)}
                      >
                        {editingQuestionIdx === idx && (
                          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-primary to-transparent animate-pulse z-30" />
                        )}
                        {/* Grip handle */}
                        <div className="absolute top-4 left-4 opacity-0 group-hover/q:opacity-100 transition-all z-20 cursor-grab translate-y-[-4px] group-hover/q:translate-y-0" onClick={e => e.stopPropagation()}>
                          <div className="w-10 h-10 rounded-xl glass-card flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
                            <GripVertical className="w-5 h-5" />
                          </div>
                        </div>
                        {/* Top bar */}
                        <div className="px-5 pt-5 pb-2 shrink-0 flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-widest text-primary font-bold bg-primary/10 px-2 py-0.5 rounded-md border border-primary/10">MCQ</span>
                          <span className="text-[10px] font-mono text-muted-foreground bg-white/5 px-2 py-0.5 rounded-md">Q {idx + 1}</span>
                        </div>
                        {/* Save/Cancel or Delete buttons */}
                        <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover/q:opacity-100 transition-all z-20" onClick={e => e.stopPropagation()}>
                          {editingQuestionIdx === idx ? (
                            <>
                              <button
                                onClick={async () => {
                                  if (!editingQuestion || !id) return;
                                  const updated = [...assessmentQuestions];
                                  updated[idx] = editingQuestion;
                                  setAssessmentQuestions(updated);
                                  await saveAssessmentCache(id, updated, cards.length);
                                  setEditingQuestionIdx(null);
                                  setEditingQuestion(null);
                                  toast({ title: "Question saved ✅" });
                                }}
                                className="p-2 rounded-xl glass-card bg-primary/20 text-primary hover:bg-primary/30 transition-all"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => { setEditingQuestionIdx(null); setEditingQuestion(null); }}
                                className="p-2 rounded-xl glass-card hover:bg-white/5 text-muted-foreground transition-all"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={e => { e.stopPropagation(); setEditingQuestionIdx(idx); setEditingQuestion({ ...q }); }}
                                className="p-2 rounded-xl glass-card hover:bg-primary/20 hover:text-primary transition-all"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (!id) return;
                                const updated = assessmentQuestions.filter((_, i) => i !== idx);
                                setAssessmentQuestions(updated);
                                await saveAssessmentCache(id, updated, cards.length);
                                toast({ title: "Question deleted" });
                              }}
                              className="p-2 rounded-xl glass-card hover:bg-destructive/20 hover:text-destructive transition-all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            </>
                          )}
                        </div>

                        {/* Card content */}
                        <div className="flex-1 flex flex-col px-6 pb-6 pt-2 overflow-y-auto [&::-webkit-scrollbar]:hidden">
                          <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-5 mt-2">
                            <Brain className="w-6 h-6 text-primary" />
                          </div>

                          {editingQuestionIdx === idx ? (
                            <textarea
                              className="w-full bg-transparent border-b border-primary/40 text-base font-bold resize-none outline-none mb-5 leading-snug"
                              style={{ color: "var(--fg)" }}
                              value={editingQuestion?.question ?? ""}
                              rows={3}
                              onClick={e => e.stopPropagation()}
                              onChange={e => setEditingQuestion(prev => prev ? { ...prev, question: e.target.value } : prev)}
                            />
                          ) : (
                            <h3 className="font-heading font-bold text-base mb-5 leading-snug line-clamp-4" style={{ color: "var(--fg)" }}>{q.question}</h3>
                          )}

                          <div className="space-y-2 flex-1">
                            {(editingQuestionIdx === idx ? editingQuestion?.options : q.options)?.map((opt, oi) => (
                              <div
                                key={oi}
                                onClick={e => e.stopPropagation()}
                                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border text-xs font-medium transition-all ${
                                  (editingQuestionIdx === idx ? editingQuestion?.correctIndex : q.correctIndex) === oi
                                    ? "border-primary/40 bg-primary/10 text-primary"
                                    : "border-white/[0.06] bg-white/[0.02] text-muted-foreground"
                                }`}
                              >
                                <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold border shrink-0 ${
                                  (editingQuestionIdx === idx ? editingQuestion?.correctIndex : q.correctIndex) === oi
                                    ? "bg-primary text-primary-foreground border-transparent"
                                    : "border-white/10"
                                }`}>
                                  {String.fromCharCode(65 + oi)}
                                </span>
                                {editingQuestionIdx === idx ? (
                                  <div className="flex items-center gap-2 flex-1">
                                    <input
                                      className="flex-1 bg-transparent outline-none border-b border-white/10 text-xs"
                                      style={{ color: "var(--fg)" }}
                                      value={opt}
                                      onChange={e => {
                                        const newOpts = [...(editingQuestion?.options ?? [])];
                                        newOpts[oi] = e.target.value;
                                        setEditingQuestion(prev => prev ? { ...prev, options: newOpts } : prev);
                                      }}
                                    />
                                    <button
                                      onClick={() => setEditingQuestion(prev => prev ? { ...prev, correctIndex: oi } : prev)}
                                      className={`text-[9px] px-2 py-0.5 rounded-full border font-bold transition-all shrink-0 ${
                                        editingQuestion?.correctIndex === oi
                                          ? "bg-primary/20 border-primary/40 text-primary"
                                          : "border-white/10 text-muted-foreground hover:border-primary/30"
                                      }`}
                                    >
                                      {editingQuestion?.correctIndex === oi ? "✓ Correct" : "Set Correct"}
                                    </button>
                                  </div>
                                ) : (
                                  <span>{opt}</span>
                                )}
                              </div>
                            ))}
                          </div>

                          <div className="mt-4 flex items-center gap-2">
                            <span className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold">Concept:</span>
                            <span className="text-[10px] text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">{q.conceptTag}</span>
                          </div>
                        </div>
                      </motion.div>
                      <div className="mx-8 opacity-0 group-hover/item:opacity-100 transition-opacity shrink-0">
                        <button
                          onClick={async () => {
                            const newQ: AssessmentQuestion = {
                              question: "New question — click to edit",
                              options: ["Option A", "Option B", "Option C", "Option D"],
                              correctIndex: 0,
                              sourceCardIndex: 0,
                              sourceCardType: "info",
                              conceptTag: course?.topic || "General",
                            };
                            const updated = [...assessmentQuestions];
                            updated.splice(idx + 1, 0, newQ);
                            setAssessmentQuestions(updated);
                            if (id) await saveAssessmentCache(id, updated, cards.length);
                            setTimeout(() => { setEditingQuestionIdx(idx + 1); setEditingQuestion({ ...newQ }); }, 100);
                            toast({ title: "Question added! ✅" });
                          }}
                          className="w-10 h-10 rounded-full border border-dashed border-white/20 flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/10 transition-all hover:scale-110 shadow-xl">
                          <Plus className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                    ))}

                    {/* Plus — Add new question */}
                    <div className="shrink-0 flex items-center self-stretch">
                      <button
                        onClick={async () => {
                          const newQ: AssessmentQuestion = {
                            question: "New question — click to edit",
                            options: ["Option A", "Option B", "Option C", "Option D"],
                            correctIndex: 0,
                            sourceCardIndex: 0,
                            sourceCardType: "info",
                            conceptTag: course?.topic || "General",
                          };
                          const updated = [...assessmentQuestions, newQ];
                          setAssessmentQuestions(updated);
                          if (id) await saveAssessmentCache(id, updated, cards.length);
                          setTimeout(() => {
                            setEditingQuestionIdx(updated.length - 1);
                            setEditingQuestion({ ...newQ });
                          }, 100);
                          toast({ title: "Question added! ✅" });
                        }}
                        className="glass-card w-[420px] h-[560px] flex flex-col items-center justify-center border-dashed border-white/[0.1] text-muted-foreground hover:text-primary hover:border-primary/40 hover:bg-primary/5 transition-all group scale-[0.9] opacity-40 hover:opacity-100 hover:scale-100 shrink-0"
                      >
                        <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                          <Plus className="w-8 h-8" />
                        </div>
                        <span className="text-base font-medium">Add Question</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
              </div>
            </div>
          )}

          {/* Scrollable area */}
          {editorTab === "cards" && (
          <div
            ref={scrollRef}
            className="flex-1 overflow-x-auto overflow-y-auto px-[calc(50vw-210px)] scroll-smooth [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
            style={{ 
  paddingTop: analyticsOpen && selectedFilter !== "all" && sessions.some(s => s.simulationResponses && s.simulationResponses.length > 0) ? "0" : "5rem", 
  paddingBottom: "5rem" 
}}
          >
            {/* Simulation panel — only for individual learner */}
            <AnimatePresence>
              {analyticsOpen && !sessionsLoading && selectedFilter !== "all" && sessions.some(s => s.simulationResponses && s.simulationResponses.length > 0) && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  style={{ paddingTop: "0", paddingBottom: "5rem" }}
                >
                  <div style={{ width: "640px" }}>
                    <SimulationAnalyticsPanel sessions={sessions} selectedFilter={selectedFilter} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

           
            <Reorder.Group axis="x" values={displayCards} onReorder={learnerAdaptiveCards ? () => {} : handleReorder} className="flex items-center gap-16 w-max">
              {displayCards.map((card, idx) => (
                <Reorder.Item key={card.id} value={card} drag="x" whileDrag={{ scale: 1.1, zIndex: 999 }} className="relative group/item shrink-0">
                  <div className="flex items-center">
                    {renderCard(card, idx)}
                    <div className="mx-8 opacity-0 group-hover/item:opacity-100 transition-opacity">
                      <button onClick={() => { setInsertAtIndex(idx); setShowAddCardModal(true); }}
                        className="w-10 h-10 rounded-full border border-dashed border-white/20 flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/10 transition-all hover:scale-110 shadow-xl">
                        <Plus className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </Reorder.Item>
              ))}
              <div className="shrink-0 flex items-center pr-96">
                <button onClick={() => { setInsertAtIndex(null); setShowAddCardModal(true); }}
                  className="glass-card flex items-center justify-center border-dashed border-white/[0.1] text-muted-foreground hover:text-primary hover:border-primary/40 hover:bg-primary/5 transition-all group w-[420px] min-h-[560px] scale-[0.9] opacity-40 hover:opacity-100 hover:scale-100">
                  <div className="text-center">
                    <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                      <Plus className="w-8 h-8" />
                    </div>
                    <span className="text-base font-medium">Add New Card</span>
                  </div>
                </button>
              </div>
            </Reorder.Group>
          </div>
          )}

          {/* Quick Tools Sidebar */}
          {editorTab === "cards" && <aside className="fixed right-6 top-1/2 -translate-y-1/2 z-40 flex flex-col gap-2 p-2 rounded-2xl backdrop-blur-xl border border-white/10 shadow-2xl" style={{ background: "var(--header-bg)" }}>
            <div className="p-2 mb-1 border-b border-white/5">
              <Plus className="w-4 h-4 text-white/30" />
            </div>
            {[
              { icon: FileText, label: "Info", type: "info", color: "text-blue-400" },
              { icon: HelpCircle, label: "Quiz", type: "quiz", color: "text-amber-400" },
              { icon: BarChart3, label: "Poll", type: "poll", color: "text-primary" },
              { icon: Video, label: "Video", type: "video", color: "text-red-400" },
              { icon: Mic, label: "Audio", type: "podcast", color: "text-secondary" },
            ].map(tool => (
              <button key={tool.label} title={`Add ${tool.label}`} onClick={() => handleAddCard(tool.type)}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/5 transition-all group relative">
                <tool.icon className={`w-5 h-5 group-hover:scale-110 transition-transform ${tool.color}`} />
                <span className="absolute right-full mr-3 px-2 py-1 rounded bg-black/80 text-[10px] font-bold text-white whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity border border-white/10">
                  ADD {tool.label.toUpperCase()}
                </span>
              </button>
            ))}
          </aside>}
        </div>
      </div>

      {/* Share Modal */}
      <AnimatePresence>
        {showShareModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="glass-card p-6 w-full max-w-md relative">
              <button onClick={() => setShowShareModal(false)} className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
              <h2 className="font-heading font-bold text-xl mb-1">Share your course 🚀</h2>
              <p className="text-sm text-muted-foreground mb-5">Anyone with this link can learn — no login needed</p>
              <div className="flex gap-3 mb-4">
                <div className="glass-card p-3 flex-1 text-center"><p className="font-heading font-bold text-lg text-primary">{cards.length}</p><p className="text-xs text-muted-foreground">Cards</p></div>
                <div className="glass-card p-3 flex-1 text-center"><p className="font-heading font-bold text-lg text-secondary">{cards.filter(c => c.type === "quiz").length}</p><p className="text-xs text-muted-foreground">Quizzes</p></div>
                <div className="glass-card p-3 flex-1 text-center"><p className="font-heading font-bold text-lg">~{cards.length * 2}m</p><p className="text-xs text-muted-foreground">Est. time</p></div>
              </div>
              <div className={`flex items-center gap-2 mb-4 px-3 py-2 rounded-xl border text-xs ${adaptiveMode ? "border-secondary/20 bg-secondary/5 text-secondary" : "border-white/10 bg-white/5 text-muted-foreground"}`}>
                <Zap className={`w-3.5 h-3.5 ${adaptiveMode ? "fill-secondary" : ""}`} />
                {adaptiveMode ? "Adaptive learning is ON — course will personalize for each learner" : "Adaptive learning is OFF — all learners see the full course"}
              </div>
              <div className="flex gap-2">
                <div className="flex-1 glass-input text-xs text-muted-foreground truncate py-3 px-3 rounded-xl">{shareUrl}</div>
                <button onClick={handleCopyLink} className={`px-4 py-2 rounded-xl font-heading font-bold text-sm transition-all ${copied ? "bg-green-500/20 text-green-400 border border-green-500/30" : "bg-primary text-primary-foreground hover:scale-105"}`}>
                  {copied ? "Copied! ✓" : "Copy"}
                </button>
              </div>
              <button onClick={() => { handlePreview(); setShowShareModal(false); }} className="w-full mt-3 py-2.5 rounded-xl border border-white/[0.08] text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center justify-center gap-2">
                <Eye className="w-4 h-4" /> Preview as learner
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAddCardModal && <AddCardTypeModal onSelect={handleAddCard} onClose={() => { setShowAddCardModal(false); setInsertAtIndex(null); }} />}
      </AnimatePresence>
      <AnimatePresence>
        {editingCard && <EditCardModal card={editingCard} onSave={handleSaveCard} onClose={() => setEditingCard(null)} modules={modules} />}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDeleteModuleId && (
          <div className="fixed inset-0 flex items-end justify-center z-50 pb-8 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex items-center gap-4 px-5 py-3.5 rounded-2xl shadow-2xl border border-white/10"
              style={{ background: "var(--bg-card)", backdropFilter: "blur(20px)" }}
            >
              <div className="w-8 h-8 rounded-xl bg-red-500/10 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4 text-red-400" />
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: "var(--fg)" }}>Delete this module?</p>
                <p className="text-[11px] text-muted-foreground">Cards will lose their module tag</p>
              </div>
              <div className="flex items-center gap-2 ml-2">
                <button
                  onClick={() => setConfirmDeleteModuleId(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground border border-white/10 hover:bg-white/5 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={() => { handleModuleDelete(confirmDeleteModuleId); setConfirmDeleteModuleId(null); }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30 transition-all"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CourseEditor;