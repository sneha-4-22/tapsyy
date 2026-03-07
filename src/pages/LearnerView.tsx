import { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "@/hooks/use-toast";
import {
  Share2, Mail, User, ArrowRight, ChevronLeft, ChevronRight, Rows3, GalleryHorizontal, Star,
  Menu, X, Check, Layout, ListFilter, Brain, Zap, Layers, Play, Lock,
} from "lucide-react";
import {
  getCourseByShareId, getCourseCards, getAssessmentCache, saveAssessmentCache, getModules,
} from "@/services/courseService";
import { Client, Databases, ID, Account, Query } from "appwrite";
import type { Course, CourseCard, CourseModule } from "@/types";
import PodcastCard from "@/components/PodcastCard";
import renderMarkdownText from "@/components/renderMarkdown";
import { rewriteCardsForLearner } from "@/services/adaptiveService";
import { saveAdaptiveCards, loadAdaptiveCards } from "@/services/courseService";
import Assessment, {
  type AssessmentQuestion,
  type CardContentSummary,
} from "@/components/Assessment";
import Simulation from "@/components/Simulation";
import CertificateView from "@/components/CertificateView";
import type { SimulationResponse } from "@/services/simulationService";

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

type LearnerPhase =
  | "email"
  | "resume-prompt"
  | "pre-assessment"
  | "personalising"
  | "learning"
  | "module-transition"
  | "post-assessment"
  | "simulation"
  | "certificate"
  | "report";

// ─── Helpers ─────────────────────────────────────────────────────────────────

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

const extractCardContent = (cards: CourseCard[]): CardContentSummary[] =>
  cards.map((card) => {
    const base: CardContentSummary = { type: card.type };
    if (card.type === "info") { base.title = card.title; base.body = card.body; }
    else if (card.type === "quiz") { base.question = card.question; base.options = card.options; base.explanation = card.explanation; }
    else if (card.type === "poll") { base.question = card.question; base.options = card.options?.map((o) => ({ text: o.text })); }
    else if (card.type === "podcast") { base.title = (card as any).title; }
    else if (card.type === "video") { base.title = (card as any).title; base.body = (card as any).body; }
    return base;
  });

const trackByEmail = async (
  email: string, learnerName: string, courseId: string, shareId: string,
  currentCard: number, completed: boolean, cardActivity: CardActivity[],
  preScore?: number, postScore?: number, preQuestions?: AssessmentQuestion[],
  preAnswers?: number[], simulationScore?: number, simulationResponses?: SimulationResponse[]
): Promise<void> => {
  try {
    const compositeKey = `${email.toLowerCase().trim()}_${courseId}`;
    const existing = await db.listDocuments(DB_ID, "learner_sessions", [
      Query.equal("compositeKey", compositeKey), Query.limit(1),
    ]);
    const data: Record<string, unknown> = {
      courseId, shareId, sessionId: compositeKey, compositeKey,
      learnerEmail: email.toLowerCase().trim(), learnerName,
      currentCard, completed,
      lastViewedAt: new Date().toISOString(),
      cardActivity: cardActivity.map((act) => JSON.stringify(act)),
    };
    if (preScore !== undefined) data.preAssessmentScore = preScore;
    if (postScore !== undefined) data.postAssessmentScore = postScore;
    if (preAnswers) data.preAssessmentAnswers = preAnswers.map(String);
    if (preQuestions) data.preAssessmentQuestions = preQuestions.map((q) => JSON.stringify(q));
    if (completed) data.completedAt = new Date().toISOString();
    if (simulationResponses?.length) {
      data.simulationResponses = simulationResponses.map((r) => JSON.stringify(r));
      data.simulationCompleted = true;
    }
    if (existing.documents.length > 0) {
      await db.updateDocument(DB_ID, "learner_sessions", existing.documents[0].$id, data);
    } else {
      await db.createDocument(DB_ID, "learner_sessions", ID.unique(), data);
    }
  } catch (e) {
    console.warn("Tracking failed (non-fatal):", e);
  }
};

// ─── Module Transition Screen ─────────────────────────────────────────────────
const ModuleTransitionScreen = ({
  completedModule, nextModule, nextModuleCardCount,
  totalModules, currentModuleIndex, onContinue,
}: {
  completedModule: CourseModule | null;
  nextModule: CourseModule | null;
  nextModuleCardCount: number;
  totalModules: number;
  currentModuleIndex: number;
  onContinue: () => void;
}) => (
  <motion.div
    key="module-transition"
    initial={{ opacity: 0, scale: 0.92, y: 60 }}
    animate={{ opacity: 1, scale: 1, y: 0 }}
    exit={{ opacity: 0, scale: 0.92, y: -60 }}
    transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
    className="absolute inset-0 flex flex-col items-center justify-center p-4"
  >
    <div className="fixed inset-0 pointer-events-none z-50">
      {Array.from({ length: 28 }).map((_, i) => (
        <motion.div key={i} className="absolute w-2 h-2 rounded-full"
          initial={{ top: "50%", left: `${20 + Math.random() * 60}%`, opacity: 1, scale: 0 }}
          animate={{ top: `${-10 + Math.random() * 30}%`, opacity: 0, scale: 1, rotate: Math.random() * 360 }}
          transition={{ duration: 1.2 + Math.random() * 0.8, delay: Math.random() * 0.3, ease: "easeOut" }}
          style={{ backgroundColor: ["#C6FF00", "#A78BFA", "#FF6B6B", "#4ADE80", "#FBBF24"][i % 5] }}
        />
      ))}
    </div>
    <div className="glass-card relative w-full flex flex-col items-center shadow-2xl rounded-[32px] overflow-hidden"
      style={{ maxWidth: "420px", padding: "40px 32px", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)" }}>
      <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-primary to-transparent" />
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 300, delay: 0.15 }}
        className="w-20 h-20 rounded-3xl flex items-center justify-center text-4xl mb-6 shadow-xl"
        style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>✅</motion.div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }} className="text-center mb-6">
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-2">
          Module {currentModuleIndex} Complete
        </p>
        {completedModule && (
          <h2 className="font-heading text-2xl font-bold leading-tight mb-2" style={{ color: "var(--fg)" }}>
            {completedModule.title}
          </h2>
        )}
        {completedModule?.objective && (
          <p className="text-sm text-muted-foreground leading-relaxed">{completedModule.objective}</p>
        )}
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }} className="w-full mb-8">
        <div className="flex justify-between items-center mb-2">
          <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Course Progress</span>
          <span className="text-[10px] font-mono text-primary font-bold">{currentModuleIndex}/{totalModules} modules</span>
        </div>
        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: "var(--muted)" }}>
          <motion.div
            initial={{ width: `${((currentModuleIndex - 1) / totalModules) * 100}%` }}
            animate={{ width: `${(currentModuleIndex / totalModules) * 100}%` }}
            transition={{ duration: 0.8, delay: 0.4, ease: "easeOut" }}
            className="h-full bg-primary rounded-full" />
        </div>
        <div className="flex justify-between mt-2">
          {Array.from({ length: totalModules }).map((_, i) => (
            <div key={i} className="w-2 h-2 rounded-full transition-all"
              style={{ background: i < currentModuleIndex ? "var(--primary)" : "var(--border-strong)" }} />
          ))}
        </div>
      </motion.div>
      {nextModule && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
          className="w-full mb-6 p-4 rounded-2xl"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Up Next</p>
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: "color-mix(in srgb, var(--secondary) 12%, transparent)", border: "1px solid color-mix(in srgb, var(--secondary) 20%, transparent)" }}>
              <Layers className="w-4 h-4 text-secondary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold truncate" style={{ color: "var(--fg)" }}>{nextModule.title}</p>
              {nextModule.objective && (
                <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{nextModule.objective}</p>
              )}
              <p className="text-[10px] text-secondary font-bold mt-1">
                {nextModuleCardCount} card{nextModuleCardCount !== 1 ? "s" : ""}
              </p>
            </div>
          </div>
        </motion.div>
      )}
      <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
        onClick={onContinue}
        className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-heading font-bold text-base shadow-xl"
        style={{ background: "var(--primary)", color: "var(--primary-fg)" }}>
        {nextModule ? "Start Next Module" : "Finish Course"} <ChevronRight className="w-5 h-5" />
      </motion.button>
    </div>
  </motion.div>
);

// ─── Learning Curve Report ────────────────────────────────────────────────────
const LearningCurveReport = ({
  preScore, postScore, courseName, onShare, onCertificate,
}: {
  preScore: number; postScore: number; courseName: string;
  onShare: () => void; onCertificate?: () => void;
}) => {
  const improvement = postScore - preScore;
  const postColor = postScore >= 80 ? "text-emerald-400" : postScore >= 50 ? "text-amber-400" : "text-red-400";
  const improvColor = improvement > 0 ? "text-emerald-400" : improvement === 0 ? "text-amber-400" : "text-red-400";
  const r = 22;
  const circ = 2 * Math.PI * r;

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
      className="flex flex-col items-center px-6 py-8 max-w-sm mx-auto w-full text-center">
      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 300, delay: 0.2 }}
        className="text-5xl block mb-3">
        {improvement >= 20 ? "🚀" : improvement >= 5 ? "📈" : improvement >= 0 ? "✅" : "💪"}
      </motion.span>
      <h2 className="font-heading text-2xl font-bold mb-1">Learning Complete!</h2>
      <p className="text-sm text-muted-foreground mb-6">"{courseName}"</p>
      <div className="w-full mb-6 p-4 rounded-2xl" style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-4 font-medium">Learning Curve</p>
        <div className="flex items-end justify-center gap-6 mb-4 h-28">
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-xs font-heading font-bold text-muted-foreground">{preScore}%</span>
            <div className="w-10 rounded-lg overflow-hidden flex items-end" style={{ height: "80px", background: "var(--muted)" }}>
              <motion.div initial={{ height: 0 }} animate={{ height: `${preScore}%` }}
                transition={{ duration: 0.8, delay: 0.3, ease: "easeOut" }}
                className="w-full rounded-t-lg" style={{ backgroundColor: "var(--fg-muted)" }} />
            </div>
            <span className="text-[9px] text-muted-foreground/60">Before</span>
          </div>
          <div className="flex flex-col items-center pb-5">
            <div className={`text-lg font-heading font-bold ${improvColor}`}>
              {improvement > 0 ? `+${improvement}%` : improvement === 0 ? "→" : `${improvement}%`}
            </div>
            <div className="text-muted-foreground/30 text-sm">→</div>
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <span className={`text-xs font-heading font-bold ${postColor}`}>{postScore}%</span>
            <div className="w-10 rounded-lg overflow-hidden flex items-end" style={{ height: "80px", background: "var(--muted)" }}>
              <motion.div initial={{ height: 0 }} animate={{ height: `${postScore}%` }}
                transition={{ duration: 0.8, delay: 0.5, ease: "easeOut" }}
                className={`w-full rounded-t-lg ${postScore >= 80 ? "bg-emerald-500/60" : postScore >= 50 ? "bg-amber-500/60" : "bg-red-500/60"}`}
                style={{ marginTop: `${100 - postScore}%` }} />
            </div>
            <span className="text-[9px] text-muted-foreground/60">After</span>
          </div>
        </div>
        <div className="flex items-center justify-around">
          {[{ label: "Pre-Score", val: preScore, dim: true }, { label: "Post-Score", val: postScore, dim: false }].map(({ label, val, dim }) => (
            <div key={label} className="flex flex-col items-center gap-1">
              <div className="relative">
                <svg width="56" height="56" className="-rotate-90">
                  <circle cx={28} cy={28} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={5} />
                  <motion.circle cx={28} cy={28} r={r} fill="none"
                    stroke={dim ? "rgba(255,255,255,0.2)" : val >= 80 ? "#4ade80" : val >= 50 ? "#fbbf24" : "#f87171"}
                    strokeWidth={5} strokeLinecap="round"
                    initial={{ strokeDasharray: `0 ${circ}` }}
                    animate={{ strokeDasharray: `${(val / 100) * circ} ${circ - (val / 100) * circ}` }}
                    transition={{ duration: 0.9, delay: dim ? 0.3 : 0.6 }} />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className={`text-xs font-heading font-bold ${dim ? "text-muted-foreground" : postColor}`}>{val}%</span>
                </div>
              </div>
              <span className="text-[9px] text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="w-full mb-5 p-3 rounded-xl bg-primary/5 border border-primary/15 text-left">
        <p className="text-xs text-muted-foreground leading-relaxed">
          {postScore >= 80 ? "🌟 Excellent mastery! You're ready to apply this in real situations."
            : postScore >= 60 ? "📚 Solid progress! Review the key cards to reinforce your learning."
            : "💡 Good effort! Consider going through the course again to strengthen your knowledge."}
        </p>
      </div>
      <motion.button whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.02 }} onClick={onShare}
        className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground font-heading font-bold text-sm flex items-center justify-center gap-2 mb-3">
        <Share2 className="w-4 h-4" /> Share this course
      </motion.button>
      {onCertificate && postScore >= 70 && (
        <motion.button whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.02 }} onClick={onCertificate}
          className="w-full py-3.5 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-2 mt-2"
          style={{ background: "rgba(212,168,67,0.12)", border: "1px solid rgba(212,168,67,0.3)", color: "rgba(212,168,67,0.9)" }}>
          🏆 View Certificate
        </motion.button>
      )}
    </motion.div>
  );
};

// ─── Email Gate ───────────────────────────────────────────────────────────────
const EmailGate = ({ course, onEnter }: { course: Course; onEnter: (email: string, name: string) => void }) => {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    const trimmedName = name.trim();
    const trimmed = email.trim().toLowerCase();
    if (!trimmedName) { setError("Please enter your name"); return; }
    if (!trimmed) { setError("Please enter your email"); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) { setError("Please enter a valid email"); return; }
    setLoading(true);
    setError("");
    onEnter(trimmed, trimmedName);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden"
      style={{ background: "var(--bg)", color: "var(--fg)" }}>
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] bg-primary/10 rounded-full blur-[140px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-secondary/10 rounded-full blur-[120px]" />
      </div>
      <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}
        className="glass-card p-10 w-full max-w-md relative z-10 rounded-[32px] shadow-2xl">
        <div className="flex items-center justify-center mb-8">
          <div className="px-4 py-2 rounded-2xl flex items-center gap-2"
            style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
            <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Tapsy Microlearning</span>
          </div>
        </div>
        <h1 className="font-heading text-3xl md:text-4xl font-bold text-center mb-4 leading-tight tracking-tight">{course.title}</h1>
        <div className="flex items-center justify-center gap-6 mb-12">
          <div className="text-center">
            <p className="text-xl font-bold font-heading text-primary">{course.cardCount}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Cards</p>
          </div>
          <div className="w-px h-8" style={{ background: "var(--border)" }} />
          <div className="text-center">
            <p className="text-xl font-bold font-heading text-secondary">~{course.cardCount * 2}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Mins</p>
          </div>
          <div className="w-px h-8" style={{ background: "var(--border)" }} />
          <div className="text-center">
            <p className="text-xl font-bold font-heading">{course.adaptiveMode ? "🧠" : "📋"}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">
              {course.adaptiveMode ? "Adaptive" : "Full Course"}
            </p>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-3 ml-1">Your Name</p>
            <div className="relative group/input">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-focus-within/input:text-primary transition-colors" />
              <input type="text" value={name}
                onChange={(e) => { setName(e.target.value); setError(""); }}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                placeholder="Your full name"
                className="glass-input w-full pl-12 pr-6 py-4 rounded-2xl text-base transition-all focus:ring-2 ring-primary/20"
                autoFocus />
            </div>
          </div>
          <div>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-3 ml-1">Email Address</p>
            <div className="relative group/input">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-focus-within/input:text-primary transition-colors" />
              <input type="email" value={email}
                onChange={(e) => { setEmail(e.target.value); setError(""); }}
                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                placeholder="your.email@example.com"
                className="glass-input w-full pl-12 pr-6 py-4 rounded-2xl text-base transition-all focus:ring-2 ring-primary/20" />
            </div>
          </div>
          {error && (
            <motion.p initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
              className="text-xs text-red-400 font-bold ml-1">{error}</motion.p>
          )}
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
            onClick={handleSubmit} disabled={loading}
            className="w-full flex items-center justify-center gap-3 py-4 rounded-2xl bg-primary text-primary-foreground font-heading font-bold text-base shadow-xl transition-all disabled:opacity-50">
            {loading
              ? <div className="w-6 h-6 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
              : <>Enter Course <ArrowRight className="w-5 h-5" /></>}
          </motion.button>
        </div>
        <p className="text-[10px] text-muted-foreground text-center mt-8 uppercase tracking-widest font-bold opacity-40">
          Secure · {course.adaptiveMode ? "Adaptive" : "Full"} · Progress Saved
        </p>
      </motion.div>
    </div>
  );
};

// ─── Main LearnerView ─────────────────────────────────────────────────────────
const LearnerView = () => {
  const { shareId } = useParams<{ shareId: string }>();
  const [course, setCourse] = useState<Course | null>(null);
  const [allCards, setAllCards] = useState<CourseCard[]>([]);
  const [adaptiveCards, setAdaptiveCards] = useState<CourseCard[]>([]);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [simulationResponses, setSimulationResponses] = useState<SimulationResponse[]>([]);

  const [phase, setPhase] = useState<LearnerPhase>("email");
  const [learnerEmail, setLearnerEmail] = useState<string | null>(null);
  const [learnerName, setLearnerName] = useState<string>("");

  // ── NEW: completion gate state ──
  // "main" = normal card view, "explanation" = quiz result/explanation step
  const [cardSubPhase, setCardSubPhase] = useState<"main" | "explanation">("main");
  // cards whose play requirement has been satisfied (video/podcast)
  const [unlockedCards, setUnlockedCards] = useState<Set<string>>(new Set());
  // tracks whether play has been triggered (to show progress indicator)
  const [mediaStarted, setMediaStarted] = useState<Set<string>>(new Set());

  // ── NEW: resume prompt state ──
  const [pendingResume, setPendingResume] = useState<{
    currentCard: number;
    total: number;
    preScore: number;
    preAnswers: number[];
    preQuestions: AssessmentQuestion[];
    savedAdaptiveCards: CourseCard[] | null;
  } | null>(null);

  // Module transition state
  const [pendingTransition, setPendingTransition] = useState<{
    completedModule: CourseModule | null;
    nextModule: CourseModule | null;
    nextCardIndex: number;
    nextModuleCardCount: number;
    completedModuleIndex: number;
  } | null>(null);

  const [preScore, setPreScore] = useState<number | null>(null);
  const [postScore, setPostScore] = useState<number | null>(null);
  const [preQuestions, setPreQuestions] = useState<AssessmentQuestion[]>([]);
  const [preAnswers, setPreAnswers] = useState<number[]>([]);
  const [courseCardContent, setCourseCardContent] = useState<CardContentSummary[]>([]);
  const [assessmentQuestions, setAssessmentQuestions] = useState<AssessmentQuestion[]>([]);

  const [current, setCurrent] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [pollVotes, setPollVotes] = useState<Record<string, number>>({});
  const [votingCardId, setVotingCardId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"vertical" | "horizontal">("vertical");
  const [starred, setStarred] = useState<Set<string>>(new Set());
  const [showNav, setShowNav] = useState(false);
  const [filterStarred, setFilterStarred] = useState(false);

  const [cardActivity, setCardActivity] = useState<CardActivity[]>([]);
  const cardEnteredAt = useRef<number>(Date.now());
  const touchStartY = useRef<number>(0);
  const touchStartX = useRef<number>(0);

  // ── Module helpers ─────────────────────────────────────────────────────────
  const getCardModule = (card: CourseCard): CourseModule | null => {
    const moduleId = (card as any).moduleId;
    if (!moduleId) return null;
    return modules.find((m) => m.id === moduleId) ?? null;
  };

  const getModulesWithCards = (cards: CourseCard[]): CourseModule[] => {
    if (modules.length === 0) return [];
    const ids = new Set(cards.map((c) => (c as any).moduleId).filter(Boolean));
    return modules.filter((m) => ids.has(m.id));
  };

  const isLastCardOfModule = (cardIdx: number, cards: CourseCard[]): boolean => {
    const card = cards[cardIdx];
    const moduleId = (card as any).moduleId;
    if (!moduleId) return false;
    const nextCard = cards[cardIdx + 1];
    if (!nextCard) return false;
    const nextModuleId = (nextCard as any).moduleId;
    if (moduleId === nextModuleId) return false;
    return !cards.slice(cardIdx + 1).some((c) => (c as any).moduleId === moduleId);
  };

  // ── Completion gate ────────────────────────────────────────────────────────
  const canProceed = (): boolean => {
    const card = adaptiveCards[current];
    if (!card) return true;
    // Explanation sub-phase is always clearable
    if (cardSubPhase === "explanation") return true;
    switch (card.type) {
      case "quiz": return selectedAnswer !== null;
      case "poll": return pollVotes[card.id] !== undefined;
      case "video":
      case "podcast": return unlockedCards.has(card.id);
      default: return true; // info cards — just viewing is enough
    }
  };

  // Call this when play is triggered for video/podcast
  // minSeconds = minimum watch time before Next unlocks
  const handleMediaPlay = (cardId: string, minSeconds: number) => {
    setMediaStarted((prev) => new Set([...prev, cardId]));
    setTimeout(() => {
      setUnlockedCards((prev) => new Set([...prev, cardId]));
    }, minSeconds * 1000);
  };

  // ── Next button label ──────────────────────────────────────────────────────
  const getNextLabel = (): string => {
    const card = adaptiveCards[current];
    if (card?.type === "quiz" && cardSubPhase === "main") {
      return selectedAnswer !== null ? "See Result" : "Next";
    }
    const isLast = current >= adaptiveCards.length - 1;
    return isLast ? "Finish" : "Next";
  };

  // ── Effects ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (adaptiveCards.length === 0) return;
    setCardActivity(
      adaptiveCards.map((card, i) => ({
        cardIndex: i, cardId: card.id, type: card.type, reached: i === 0, timeSpent: 0,
      }))
    );
    cardEnteredAt.current = Date.now();
  }, [adaptiveCards.length]);

  useEffect(() => {
    if (!shareId) return;
    ensureAnonSession().then(() => {
      getCourseByShareId(shareId).then((c) => {
        if (c) {
          setCourse(c);
          getCourseCards(c.id).then((cards) => {
            setAllCards(cards);
            setCourseCardContent(extractCardContent(cards));
            const savedStarred = localStorage.getItem(`tapsy_starred_${c.id}`);
            if (savedStarred) setStarred(new Set(JSON.parse(savedStarred)));
          });
          getModules(c.id).then((mods) => setModules(mods));
        }
      });
    });
  }, [shareId]);

  useEffect(() => {
    if (!course || !learnerEmail || !shareId || phase === "email" || phase === "pre-assessment" || phase === "resume-prompt") return;
    const completed = phase === "report";
    trackByEmail(
      learnerEmail, learnerName, course.id, shareId, current, completed, cardActivity,
      preScore ?? undefined, postScore ?? undefined, preQuestions, preAnswers,
      undefined, simulationResponses.length > 0 ? simulationResponses : undefined
    );
  }, [current, cardActivity, phase, postScore]);

  // ── Card activity tracking ─────────────────────────────────────────────────
  const markCardReached = (newIdx: number) => {
    const timeOnPrev = Math.round((Date.now() - cardEnteredAt.current) / 1000);
    cardEnteredAt.current = Date.now();
    setCardActivity((prev) => {
      const updated = [...prev];
      if (updated[current]) updated[current] = { ...updated[current], timeSpent: (updated[current].timeSpent || 0) + timeOnPrev };
      if (updated[newIdx]) updated[newIdx] = { ...updated[newIdx], reached: true };
      return updated;
    });
  };

  const recordQuizAnswer = (cardIndex: number, answerIdx: number, isCorrect: boolean) => {
    setCardActivity((prev) => {
      const updated = [...prev];
      if (updated[cardIndex]) updated[cardIndex] = { ...updated[cardIndex], quizAnswer: answerIdx, quizCorrect: isCorrect };
      return updated;
    });
  };

  const recordPollVote = (cardIndex: number, voteIdx: number) => {
    setCardActivity((prev) => {
      const updated = [...prev];
      if (updated[cardIndex]) updated[cardIndex] = { ...updated[cardIndex], pollVote: voteIdx };
      return updated;
    });
  };

  // ── Star toggle ────────────────────────────────────────────────────────────
  const toggleStar = (e: React.MouseEvent, cardId: string) => {
    e.stopPropagation();
    setStarred((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId); else next.add(cardId);
      if (course) localStorage.setItem(`tapsy_starred_${course.id}`, JSON.stringify([...next]));
      return next;
    });
  };

  // ── Email enter → check for existing session ───────────────────────────────
  const handleEmailEnter = async (email: string, name: string) => {
    setLearnerEmail(email);
    setLearnerName(name);

    if (course?.id) {
      const cached = await getAssessmentCache(course.id, allCards.length);
      if (cached) setAssessmentQuestions(cached);
    }

    // Check Appwrite for an existing session
    try {
      const compositeKey = `${email.toLowerCase().trim()}_${course?.id}`;
      const existing = await db.listDocuments(DB_ID, "learner_sessions", [
        Query.equal("compositeKey", compositeKey),
        Query.limit(1),
      ]);

      if (existing.documents.length > 0) {
        const session = existing.documents[0];

        // Already completed → restore scores and jump to report
        if (session.completed) {
          if (session.preAssessmentScore !== undefined) setPreScore(session.preAssessmentScore);
          if (session.postAssessmentScore !== undefined) setPostScore(session.postAssessmentScore);
          if (session.preAssessmentQuestions?.length) {
            setPreQuestions(session.preAssessmentQuestions.map((s: string) => JSON.parse(s)));
          }
          if (session.preAssessmentAnswers?.length) {
            setPreAnswers(session.preAssessmentAnswers.map(Number));
          }
          setPhase("report");
          return;
        }

        // Mid-course → show resume prompt
        if (session.currentCard > 0) {
          const savedAdaptiveCards =
            session.adaptiveCards?.length
              ? session.adaptiveCards.map((s: string) => JSON.parse(s))
              : null;

          setPendingResume({
            currentCard: session.currentCard,
            total: allCards.length,
            preScore: session.preAssessmentScore ?? 0,
            preAnswers: session.preAssessmentAnswers?.map(Number) ?? [],
            preQuestions: session.preAssessmentQuestions?.map((s: string) => JSON.parse(s)) ?? [],
            savedAdaptiveCards,
          });
          setPhase("resume-prompt");
          return;
        }
      }
    } catch (e) {
      console.warn("Session lookup failed (non-fatal):", e);
    }

    setPhase("pre-assessment");
  };

  // ── Resume confirmed ───────────────────────────────────────────────────────
  const handleResume = () => {
    if (!pendingResume) return;
    setPreScore(pendingResume.preScore);
    setPreAnswers(pendingResume.preAnswers);
    setPreQuestions(pendingResume.preQuestions);
    const cards = pendingResume.savedAdaptiveCards?.length
      ? pendingResume.savedAdaptiveCards
      : allCards;
    setAdaptiveCards(cards);
    setCurrent(pendingResume.currentCard);
    setCardSubPhase("main");
    setPendingResume(null);
    setPhase("learning");
  };

  // ── Pre-assessment complete ────────────────────────────────────────────────
  const handlePreAssessmentComplete = async (score: number, answers: number[], questions: AssessmentQuestion[]) => {
    setPreScore(score);
    setPreAnswers(answers);
    setPreQuestions(questions);

    if (course?.id && assessmentQuestions.length === 0) {
      saveAssessmentCache(course.id, questions, allCards.length);
    }

    const isAdaptive = course?.adaptiveMode === true;

    if (!isAdaptive) {
      setAdaptiveCards(allCards);
      setCurrent(0);
      setPhase("learning");
      return;
    }

    const compositeKey = `${learnerEmail?.toLowerCase().trim()}_${course?.id}`;
    const existingCards = await loadAdaptiveCards(compositeKey);

    if (existingCards?.length) {
      setAdaptiveCards(existingCards);
      setCurrent(0);
      setPhase("learning");
      return;
    }

    setPhase("personalising");
    try {
      const personalised = await rewriteCardsForLearner(
        course?.topic || course?.title || "", allCards, score, questions, answers
      );
      setAdaptiveCards(personalised);
      await saveAdaptiveCards(compositeKey, personalised);
    } catch (e) {
      console.warn("Adaptive rewrite failed, falling back:", e);
      setAdaptiveCards(allCards);
    }
    setCurrent(0);
    setPhase("learning");
  };

  const handlePostAssessmentComplete = (score: number) => {
    setPostScore(score);
    setPhase("report");
  };

  const handleSimulationComplete = (responses: SimulationResponse[]) => {
    setSimulationResponses(responses);
    setPhase("post-assessment");
  };

  // ── Navigation ─────────────────────────────────────────────────────────────
  const goNext = () => {
    const card = adaptiveCards[current];

    // Quiz two-step: after answering, first show explanation
    if (card?.type === "quiz" && cardSubPhase === "main") {
      setCardSubPhase("explanation");
      return;
    }

    // Reset per-card state
    setCardSubPhase("main");
    setSelectedAnswer(null);

    const nextIdx = current + 1;

    // Course finished
    if (nextIdx >= adaptiveCards.length) {
      markCardReached(nextIdx);
      setShowConfetti(true);
      setPhase("simulation");
      return;
    }

    // Module boundary check
    const modulesWithCards = getModulesWithCards(adaptiveCards);
    if (modulesWithCards.length > 0 && isLastCardOfModule(current, adaptiveCards)) {
      const completedMod = getCardModule(card);
      const nextCard = adaptiveCards[nextIdx];
      const nextMod = getCardModule(nextCard);
      const nextModuleId = (nextCard as any).moduleId;
      const nextModuleCardCount = nextModuleId
        ? adaptiveCards.filter((c) => (c as any).moduleId === nextModuleId).length
        : 0;
      const completedModIdx = completedMod
        ? modulesWithCards.findIndex((m) => m.id === completedMod.id) + 1
        : 0;
      markCardReached(nextIdx);
      setPendingTransition({ completedModule: completedMod, nextModule: nextMod, nextCardIndex: nextIdx, nextModuleCardCount, completedModuleIndex: completedModIdx });
      setPhase("module-transition");
      return;
    }

    markCardReached(nextIdx);
    setCurrent(nextIdx);
  };

  const goPrev = () => {
    // From explanation, go back to the question (same card, main phase)
    if (cardSubPhase === "explanation") {
      setCardSubPhase("main");
      return;
    }
    setSelectedAnswer(null);
    const prevIdx = Math.max(0, current - 1);
    markCardReached(prevIdx);
    setCurrent(prevIdx);
    setShowConfetti(false);
  };

  const handleModuleTransitionContinue = () => {
    if (!pendingTransition) return;
    setCurrent(pendingTransition.nextCardIndex);
    setPendingTransition(null);
    setPhase("learning");
  };

  // ── Touch swipe ────────────────────────────────────────────────────────────
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (phase !== "learning") return;
    if (!canProceed() && cardSubPhase === "main") return; // block swipe forward if locked
    const deltaY = touchStartY.current - e.changedTouches[0].clientY;
    const deltaX = touchStartX.current - e.changedTouches[0].clientX;
    if (viewMode === "horizontal") {
      if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
        if (deltaX > 0) goNext(); else goPrev();
      }
    } else {
      if (Math.abs(deltaY) > 60 && Math.abs(deltaY) > Math.abs(deltaX) * 1.5) {
        if (deltaY > 0) goNext(); else goPrev();
      }
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({ title: "Link copied! 🎉" });
    } catch {
      prompt("Copy this link:", window.location.href);
    }
  };

  // ── Poll handler ───────────────────────────────────────────────────────────
  const handlePollVote = async (card: CourseCard, optionIndex: number) => {
    if (pollVotes[card.id] !== undefined || votingCardId === card.id) return;
    setPollVotes((prev) => ({ ...prev, [card.id]: optionIndex }));
    recordPollVote(current, optionIndex);
    setAdaptiveCards((prev) =>
      prev.map((c) => {
        if (c.id !== card.id || c.type !== "poll") return c;
        return { ...c, options: c.options.map((opt, i) => i === optionIndex ? { ...opt, votes: (opt.votes || 0) + 1 } : opt) };
      })
    );
    setVotingCardId(card.id);
    try {
      if (card.type === "poll") {
        const updated = card.options.map((opt, i) => i === optionIndex ? { ...opt, votes: (opt.votes || 0) + 1 } : opt);
        await db.updateDocument(DB_ID, "cards", card.id, { options: JSON.stringify(updated) });
      }
    } catch {
      setPollVotes((prev) => { const n = { ...prev }; delete n[card.id]; return n; });
    } finally {
      setVotingCardId(null);
    }
  };

  const getPollPct = (votes: number, options: { votes: number }[]) => {
    const total = options.reduce((s, o) => s + (o.votes || 0), 0);
    return total === 0 ? 0 : Math.round((votes / total) * 100);
  };

  // ── Quiz explanation renderer (called when cardSubPhase === "explanation") ──
  const renderQuizExplanation = (card: any) => {
    const userAnswerCorrect = card.options[selectedAnswer!]?.isCorrect ?? false;

    return (
      <div className="flex-1 flex flex-col justify-center px-8 pt-16 pb-6">
        {/* Result badge */}
        <div className="text-center mb-6">
          <motion.div
            initial={{ scale: 0, rotate: -15 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 300 }}
            className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-3 shadow-xl"
            style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
            {userAnswerCorrect ? "✅" : "💡"}
          </motion.div>
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className={`text-sm font-heading font-bold ${userAnswerCorrect ? "text-emerald-400" : "text-amber-400"}`}>
            {userAnswerCorrect ? "Correct!" : "Not quite — here's why"}
          </motion.p>
        </div>

        {/* Answer recap — show correct + user's wrong answer (if different) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="space-y-2 mb-5">
          {card.options.map((opt: any, i: number) => {
            const isSelected = selectedAnswer === i;
            const isCorrect = opt.isCorrect;
            // Only render correct answer and (if different) the user's wrong choice
            if (!isSelected && !isCorrect) return null;
            return (
              <div key={i}
                className={`px-4 py-3 rounded-2xl border text-sm font-bold flex items-center gap-3
                  ${isCorrect
                    ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-red-500/40 bg-red-500/5"}`}>
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0
                  ${isCorrect ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"}`}>
                  {isCorrect ? "✓" : "✗"}
                </span>
                <div className="flex-1 min-w-0">
                  <p className={`text-[9px] uppercase tracking-widest mb-0.5 ${isCorrect ? "text-emerald-400/60" : "text-red-400/60"}`}>
                    {isCorrect ? "Correct Answer" : "Your Answer"}
                  </p>
                  <span className={isCorrect ? "text-emerald-400" : "text-red-400"}>
                    {renderMarkdownText(opt.text)}
                  </span>
                </div>
              </div>
            );
          })}
        </motion.div>

        {/* Explanation */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="p-5 rounded-2xl"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
            Explanation
          </p>
          <div className="text-sm leading-relaxed" style={{ color: "var(--fg)" }}>
            {renderMarkdownText(card.explanation)}
          </div>
        </motion.div>
      </div>
    );
  };

  // ── Card content renderer ──────────────────────────────────────────────────
  const renderCardContent = (card: CourseCard) => {
    if (!card) return null;

    if (card.type === "podcast") {
      const c = card as any;
      const started = mediaStarted.has(c.id);
      const unlocked = unlockedCards.has(c.id);
      return (
        <div className="flex-1 flex flex-col px-8 py-10"
          onClick={() => {
            if (!started) handleMediaPlay(c.id, 30);
          }}>
          <div className="flex-1 flex items-center justify-center">
            <PodcastCard
              topic={c.title ?? "Podcast Discussion"}
              audioFileId={c.audioFileId ?? null}
              linkUrl={c.linkUrl ?? c.videoUrl ?? null}
            />
          </div>
          <div className="mt-4 text-center">
            {!started && (
              <p className="text-[11px] text-muted-foreground">
                🎧 Press play · 30 seconds minimum to continue
              </p>
            )}
            {started && !unlocked && (
              <motion.p animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.5 }}
                className="text-[11px] text-muted-foreground">
                🎧 Listening… keep going to unlock Next
              </motion.p>
            )}
            {unlocked && (
              <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
                className="text-[11px] text-primary font-bold">
                ✓ Ready to continue
              </motion.p>
            )}
          </div>
        </div>
      );
    }

    if (card.type === "video") {
      const c = card as any;
      const videoId = c.videoUrl ? getYouTubeId(c.videoUrl) : null;
      const started = mediaStarted.has(c.id);
      const unlocked = unlockedCards.has(c.id);

      return (
        <div className="flex-1 flex flex-col p-8 justify-center">
          <h2 className="font-heading text-2xl md:text-3xl font-bold mb-6 text-center leading-tight tracking-tight">
            {renderMarkdownText(c.title)}
          </h2>

          <div className="relative w-full aspect-video rounded-3xl overflow-hidden border shadow-2xl mb-4"
            style={{ background: "var(--muted)", borderColor: "var(--border)" }}>

            {!started ? (
              /* Play overlay */
              <button
                onClick={() => handleMediaPlay(c.id, 10)}
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 w-full h-full cursor-pointer group">
                {c.imageUrl && (
                  <img src={c.imageUrl} alt={c.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:opacity-50 transition-opacity" />
                )}
                <motion.div
                  whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.95 }}
                  className="relative z-10 w-16 h-16 rounded-full flex items-center justify-center shadow-2xl"
                  style={{ background: "var(--primary)" }}>
                  <Play className="w-7 h-7 ml-1" style={{ color: "var(--primary-fg)" }} fill="currentColor" />
                </motion.div>
                <p className="relative z-10 text-xs font-bold text-white/70">Tap to play</p>
              </button>
            ) : (
              c.imageUrl ? (
                <img src={c.imageUrl} alt={c.title} className="w-full h-full object-cover" />
              ) : videoId ? (
                <iframe
                  src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
                  className="absolute inset-0 w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-muted-foreground">
                  <Layout className="w-10 h-10" />
                  <p className="text-xs font-bold uppercase tracking-widest">Video Experience</p>
                </div>
              )
            )}
          </div>

          {/* Progress hint */}
          <div className="text-center mb-4">
            {!started && (
              <p className="text-[11px] text-muted-foreground">🎬 Press play · 10 seconds to unlock Next</p>
            )}
            {started && !unlocked && (
              <motion.p animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.5 }}
                className="text-[11px] text-muted-foreground">
                🎬 Watching… almost there
              </motion.p>
            )}
            {unlocked && (
              <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
                className="text-[11px] text-primary font-bold">
                ✓ Ready to continue
              </motion.p>
            )}
          </div>

          {c.body && (
            <div className="rounded-2xl p-4 text-muted-foreground leading-relaxed text-center text-sm italic"
              style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
              {renderMarkdownText(c.body)}
            </div>
          )}
        </div>
      );
    }

    if (card.type === "info") {
      return (
        <div className="flex-1 flex flex-col justify-center px-10 pt-16 pb-8">
          {(card as any).imageUrl ? (
            <div className="relative mb-8">
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                className="w-full rounded-3xl overflow-hidden aspect-square shadow-2xl border"
                style={{ borderColor: "var(--border)" }}>
                <img src={(card as any).imageUrl} alt={card.title} className="w-full h-full object-cover" />
              </motion.div>
              <div className="absolute -inset-4 bg-primary/20 blur-3xl -z-10 rounded-full opacity-30" />
            </div>
          ) : card.emoji ? (
            <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}
              className="w-24 h-24 rounded-3xl flex items-center justify-center text-5xl mb-8 mx-auto shadow-xl"
              style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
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
        <div className="flex-1 flex flex-col justify-center px-8 pt-16 pb-6">
          <h2 className="font-heading text-2xl font-bold mb-8 text-center leading-snug tracking-tight">
            {renderMarkdownText(card.question)}
          </h2>
          <div className="space-y-3">
            {card.options.map((opt, i) => {
              const isSelected = selectedAnswer === i;
              const showResult = selectedAnswer !== null;
              return (
                <motion.button key={i} whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    if (selectedAnswer === null) {
                      setSelectedAnswer(i);
                      recordQuizAnswer(current, i, opt.isCorrect);
                    }
                  }}
                  className={`w-full text-left px-5 py-4 rounded-2xl border transition-all text-sm font-bold flex items-center gap-4 ${
                    showResult
                      ? opt.isCorrect
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                        : isSelected
                        ? "border-red-500/40 bg-red-500/10 text-red-400"
                        : "opacity-40"
                      : "hover:border-primary/40 hover:bg-primary/5 shadow-sm"}`}
                  style={!showResult ? { borderColor: "var(--border)", background: "var(--muted)" } : {}}>
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs border shrink-0 ${
                    showResult && opt.isCorrect ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                    : showResult && isSelected ? "bg-red-500/20 text-red-400 border-red-500/30"
                    : ""}`}
                    style={!showResult ? { background: "var(--muted)", borderColor: "var(--border)", color: "var(--fg-muted)" } : {}}>
                    {String.fromCharCode(65 + i)}
                  </span>
                  {renderMarkdownText(opt.text)}
                </motion.button>
              );
            })}
          </div>
          {/* Subtle prompt to proceed once answered */}
          {selectedAnswer !== null && (
            <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="text-center text-[11px] text-primary/70 mt-5 font-bold">
              Tap "See Result" to view the explanation →
            </motion.p>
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
                <motion.button key={i} whileTap={!hasVoted ? { scale: 0.98 } : {}}
                  onClick={() => !hasVoted && !isSubmitting && handlePollVote(card, i)}
                  disabled={isSubmitting}
                  className={`relative w-full text-left px-5 py-4 rounded-2xl border overflow-hidden transition-all text-sm font-bold ${
                    hasVoted
                      ? isVotedOption ? "border-primary bg-primary/5" : "opacity-50"
                      : "hover:border-primary/40 hover:bg-primary/5 cursor-pointer shadow-sm"}`}
                  style={!hasVoted ? { borderColor: "var(--border)", background: "var(--muted)" } : {}}>
                  {hasVoted && (
                    <motion.div className={`absolute inset-0 ${isVotedOption ? "bg-primary/10" : ""}`}
                      style={!isVotedOption ? { background: "var(--muted)" } : {}}
                      initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
                  )}
                  <div className="relative flex items-center justify-between gap-4">
                    <span className={hasVoted && isVotedOption ? "text-primary" : ""}>{renderMarkdownText(opt.text)}</span>
                    {hasVoted && <span className={`shrink-0 font-heading font-bold ${isVotedOption ? "text-primary" : "text-muted-foreground"}`}>{pct}%</span>}
                  </div>
                </motion.button>
              );
            })}
          </div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="text-[10px] text-muted-foreground text-center mt-6 uppercase tracking-widest font-bold">
            {isSubmitting ? "Syncing..." : hasVoted ? "Vote Cast · Next unlocked" : "Vote to continue"}
          </motion.p>
        </div>
      );
    }

    return null;
  };

  // ── Derived module info ────────────────────────────────────────────────────
  const currentCardModule = adaptiveCards[current] ? getCardModule(adaptiveCards[current]) : null;
  const modulesWithCards = getModulesWithCards(adaptiveCards);
  const hasModules = modulesWithCards.length > 0;
  const currentModuleIndex = currentCardModule
    ? modulesWithCards.findIndex((m) => m.id === currentCardModule.id) + 1
    : null;
  const cardsInCurrentModule = currentCardModule
    ? adaptiveCards.filter((c) => (c as any).moduleId === currentCardModule.id)
    : [];
  const cardPositionInModule = currentCardModule
    ? cardsInCurrentModule.findIndex((c) => c.id === adaptiveCards[current]?.id) + 1
    : null;

  const isLast = current >= adaptiveCards.length - 1;
  const canGoBack = current > 0 || cardSubPhase === "explanation";
  const proceed = canProceed();

  // ── Early exits ────────────────────────────────────────────────────────────
  if (!course) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (phase === "email") return <EmailGate course={course} onEnter={handleEmailEnter} />;

  // ── RESUME PROMPT ──────────────────────────────────────────────────────────
  if (phase === "resume-prompt" && pendingResume) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden"
        style={{ background: "var(--bg)", color: "var(--fg)" }}>
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] bg-primary/10 rounded-full blur-[140px]" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-secondary/10 rounded-full blur-[120px]" />
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
          className="glass-card p-10 w-full max-w-sm relative z-10 rounded-[32px] shadow-2xl text-center">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 280, delay: 0.1 }}
            className="text-5xl mb-5">👋</motion.div>

          <h2 className="font-heading text-2xl font-bold mb-2">Welcome back!</h2>
          <p className="text-sm text-muted-foreground mb-2">
           You were on lesson {pendingResume.currentCard + 1} of {pendingResume.total}.
          </p>
          <p className="text-sm text-muted-foreground mb-8">
            Want to pick up where you left off?
          </p>

          {/* Progress bar */}
          <div className="w-full mb-8">
            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: "var(--muted)" }}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${((pendingResume.currentCard) / pendingResume.total) * 100}%` }}
                transition={{ duration: 0.8, delay: 0.3, ease: "easeOut" }}
                className="h-full bg-primary rounded-full" />
            </div>
            <p className="text-[10px] text-muted-foreground mt-2 text-right font-mono">
              {Math.round((pendingResume.currentCard / pendingResume.total) * 100)}% complete
            </p>
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
            onClick={handleResume}
            className="w-full py-4 rounded-2xl font-heading font-bold text-base flex items-center justify-center gap-2 shadow-xl mb-3"
            style={{ background: "var(--primary)", color: "var(--primary-fg)" }}>
           Resume from lesson {pendingResume.currentCard + 1}
            <ChevronRight className="w-5 h-5" />
          </motion.button>

          <button
            onClick={() => { setPendingResume(null); setPhase("pre-assessment"); }}
            className="w-full py-3.5 rounded-2xl font-heading font-bold text-sm transition-all"
            style={{ background: "var(--muted)", border: "1px solid var(--border)", color: "var(--fg-muted)" }}>
            Start over from the beginning
          </button>
        </motion.div>
      </div>
    );
  }

  // ── PERSONALISING ──────────────────────────────────────────────────────────
  if (phase === "personalising") {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-6 px-6" style={{ background: "var(--bg)" }}>
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] bg-primary/10 rounded-full blur-[140px]" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-secondary/10 rounded-full blur-[120px]" />
        </div>
        <motion.div animate={{ scale: [1, 1.12, 1], rotate: [0, 5, -5, 0] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="w-20 h-20 rounded-3xl flex items-center justify-center text-4xl shadow-2xl"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>🧠</motion.div>
        <div className="text-center max-w-xs">
          <h2 className="font-heading text-2xl font-bold mb-2" style={{ color: "var(--fg)" }}>Personalising your course</h2>
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
            Analysing your knowledge gaps and rewriting the course just for you...
          </p>
        </div>
        <div className="w-full max-w-xs p-4 rounded-2xl text-sm space-y-2"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          {[
            { done: true, text: "Pre-assessment analysed" },
            { done: true, text: "Knowledge gaps identified" },
            { done: false, text: "Rewriting cards for your level..." },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-3">
              {item.done ? (
                <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
                  <span className="text-primary text-xs">✓</span>
                </div>
              ) : (
                <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1 }}
                  className="w-5 h-5 rounded-full bg-secondary/20 flex items-center justify-center shrink-0">
                  <div className="w-2 h-2 rounded-full bg-secondary" />
                </motion.div>
              )}
              <span className={item.done ? "text-xs" : "text-xs font-bold text-secondary"}
                style={item.done ? { color: "var(--fg-muted)" } : {}}>
                {item.text}
              </span>
            </div>
          ))}
        </div>
        <div className="flex gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <motion.div key={i} className="w-1.5 h-1.5 rounded-full bg-primary/50"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />
          ))}
        </div>
      </div>
    );
  }

  // ── CERTIFICATE ────────────────────────────────────────────────────────────
  if (phase === "certificate") {
    return (
      <div className="fixed inset-0 flex flex-col overflow-hidden" style={{ background: "var(--bg)" }}>
        <div className="fixed inset-0 pointer-events-none z-50">
          {Array.from({ length: 40 }).map((_, i) => (
            <motion.div key={i} className="absolute w-2 h-2 rounded-full"
              initial={{ top: "-5%", left: `${Math.random() * 100}%`, opacity: 1 }}
              animate={{ top: "110%", opacity: 0, rotate: Math.random() * 360 }}
              transition={{ duration: 2 + Math.random() * 1.5, delay: Math.random() * 0.5 }}
              style={{ backgroundColor: ["#C6FF00", "#A78BFA", "#FF6B6B", "#4ADE80", "#D4A843"][i % 5] }} />
          ))}
        </div>
        <div className="flex items-center justify-between px-5 pt-4 pb-2 z-10 shrink-0">
          <span className="font-heading font-bold text-sm text-muted-foreground">tapsy</span>
          <div className="text-xs text-muted-foreground px-2.5 py-1 rounded-full" style={{ background: "var(--muted)" }}>{learnerEmail}</div>
        </div>
        <div className="flex-1 flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-card overflow-y-auto" style={{ maxWidth: "420px", width: "100%", maxHeight: "calc(100vh - 80px)" }}>
            <CertificateView
              learnerEmail={learnerEmail ?? ""}
              learnerName={learnerName}
              courseTitle={course.title}
              simulationScore={0}
              postScore={postScore ?? 0}
              onContinue={() => setPhase("report")}
              onShare={() => navigator.clipboard.writeText(window.location.href)}
            />
          </div>
        </div>
      </div>
    );
  }

  // ── REPORT ─────────────────────────────────────────────────────────────────
  if (phase === "report") {
    return (
      <div className="fixed inset-0 flex flex-col overflow-y-auto" style={{ background: "var(--bg)" }}>
        <div className="fixed inset-0 pointer-events-none z-50">
          {Array.from({ length: 40 }).map((_, i) => (
            <motion.div key={i} className="absolute w-2 h-2 rounded-full"
              initial={{ top: "-5%", left: `${Math.random() * 100}%`, opacity: 1 }}
              animate={{ top: "110%", opacity: 0, rotate: Math.random() * 360 }}
              transition={{ duration: 2 + Math.random() * 1.5, delay: Math.random() * 0.5 }}
              style={{ backgroundColor: ["#C6FF00", "#A78BFA", "#FF6B6B", "#4ADE80", "#FBBF24"][i % 5] }} />
          ))}
        </div>
        <div className="flex items-center justify-between px-5 pt-4 pb-2 z-10 shrink-0">
          <span className="font-heading font-bold text-sm text-muted-foreground">tapsy</span>
          <div className="text-xs text-muted-foreground px-2.5 py-1 rounded-full" style={{ background: "var(--muted)" }}>{learnerEmail}</div>
        </div>
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="glass-card overflow-y-auto" style={{ maxWidth: "420px", width: "100%", maxHeight: "calc(100vh - 80px)" }}>
            <LearningCurveReport
              preScore={preScore ?? 0}
              postScore={postScore ?? 0}
              courseName={course.title}
              onShare={handleShare}
              onCertificate={postScore !== null && postScore >= 70 ? () => setPhase("certificate") : undefined}
            />
          </div>
        </div>
      </div>
    );
  }

  // ── Progress dots ──────────────────────────────────────────────────────────
  const LearningProgressDots = ({ total, current: cur }: { total: number; current: number }) => (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: Math.min(total, 5) }).map((_, i) => (
        <div key={i} className="rounded-full transition-all duration-300"
          style={{
            width: i === (cur % 5) ? "18px" : "5px",
            height: "5px",
            background: i === (cur % 5) ? "var(--primary)" : i < (cur % 5) ? "var(--fg-muted)" : "var(--border-strong)",
          }} />
      ))}
    </div>
  );

  // ── FULL SCREEN WRAPPER ────────────────────────────────────────────────────
  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden"
      style={{ background: "var(--bg)", color: "var(--fg)" }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="absolute inset-0 pointer-events-none opacity-20">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-primary/20 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-secondary/20 rounded-full blur-[100px]" />
      </div>

      {showConfetti && (
        <div className="fixed inset-0 pointer-events-none z-50">
          {Array.from({ length: 50 }).map((_, i) => (
            <motion.div key={i} className="absolute w-2 h-2 rounded-full"
              initial={{ top: "-5%", left: `${Math.random() * 100}%`, opacity: 1 }}
              animate={{ top: "110%", opacity: 0, rotate: Math.random() * 360 }}
              transition={{ duration: 2 + Math.random() * 1.5, delay: Math.random() * 0.5 }}
              style={{ backgroundColor: ["#C6FF00", "#A78BFA", "#FF6B6B", "#4ADE80", "#FBBF24"][i % 5] }} />
          ))}
        </div>
      )}

      {/* ── TOP HEADER ── */}
      <header className="flex items-center justify-between px-6 pt-safe pt-6 pb-4 z-40 shrink-0">
        {phase === "learning" ? (
          <>
            <div className="flex items-center gap-3">
              <button onClick={() => setShowNav(true)}
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:opacity-80 transition-all"
                style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-sm font-bold truncate max-w-[120px] sm:max-w-[200px]">{course.title}</h1>
                <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">
                  {hasModules && currentCardModule ? (
                    <>
                      <span className="text-secondary">{currentCardModule.title}</span>
                      {" · "}Card {cardPositionInModule}/{cardsInCurrentModule.length}
                    </>
                  ) : (
                    <>Card {Math.min(current + 1, adaptiveCards.length)} of {adaptiveCards.length}</>
                  )}
                  {course.adaptiveMode && adaptiveCards.length < allCards.length && (
                    <span className="text-primary ml-1">· Adaptive</span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center rounded-xl p-1"
              style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
              <button onClick={() => setViewMode("vertical")} title="Vertical Flow"
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${viewMode === "vertical" ? "bg-primary text-primary-foreground shadow-lg" : "text-muted-foreground hover:text-foreground"}`}>
                <Rows3 className="w-4 h-4" />
              </button>
              <button onClick={() => setViewMode("horizontal")} title="Horizontal Deck"
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${viewMode === "horizontal" ? "bg-primary text-primary-foreground shadow-lg" : "text-muted-foreground hover:text-foreground"}`}>
                <GalleryHorizontal className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="font-heading font-bold text-sm text-muted-foreground">tapsy</span>
            <div className="flex items-center gap-2 text-xs px-3 py-1 rounded-full border"
              style={
                phase === "pre-assessment"
                  ? { background: "color-mix(in srgb, var(--primary) 10%, transparent)", borderColor: "color-mix(in srgb, var(--primary) 20%, transparent)", color: "var(--primary)" }
                  : { background: "color-mix(in srgb, var(--secondary) 10%, transparent)", borderColor: "color-mix(in srgb, var(--secondary) 20%, transparent)", color: "var(--secondary)" }
              }>
              <div className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ background: phase === "pre-assessment" ? "var(--primary)" : "var(--secondary)" }} />
              {phase === "pre-assessment" ? "Pre-Assessment"
                : phase === "post-assessment" ? "Final Assessment"
                : "Simulation"}
            </div>
          </>
        )}
      </header>

      {/* ── DRAWER NAV ── */}
      <AnimatePresence>
        {showNav && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowNav(false)}
              className="fixed inset-0 backdrop-blur-md z-[60]"
              style={{ background: "rgba(0,0,0,0.6)" }} />
            <motion.aside
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 left-0 w-full max-w-[320px] z-[70] flex flex-col p-6 shadow-2xl"
              style={{ background: "var(--header-bg)", borderRight: "1px solid var(--border)" }}>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="font-heading font-bold text-xl">Deck Explorer</h2>
                  <p className="text-xs text-muted-foreground mt-1">Navigate through cards</p>
                </div>
                <button onClick={() => setShowNav(false)} className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ background: "var(--muted)" }}>
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center gap-2 mb-4">
                <button onClick={() => setFilterStarred(!filterStarred)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold transition-all ${filterStarred ? "bg-yellow-400/10 border-yellow-400/30 text-yellow-400" : "text-muted-foreground"}`}
                  style={!filterStarred ? { background: "var(--muted)", borderColor: "var(--border)" } : {}}>
                  <Star className={`w-3.5 h-3.5 ${filterStarred ? "fill-yellow-400" : ""}`} />
                  {filterStarred ? "Showing Starred" : "Filter Starred"}
                </button>
              </div>
              <div className="flex-1 overflow-y-auto pr-2 space-y-1">
                {hasModules ? (
                  <>
                    {modulesWithCards.map((mod) => {
                      const modCards = adaptiveCards
                        .map((card, globalIdx) => ({ card, globalIdx }))
                        .filter(({ card }) => (card as any).moduleId === mod.id);
                      if (filterStarred && !modCards.some(({ card }) => starred.has(card.id))) return null;
                      return (
                        <div key={mod.id} className="mb-3">
                          <div className="flex items-center gap-2 px-2 py-1.5 mb-1">
                            <div className="w-4 h-4 rounded-md flex items-center justify-center shrink-0"
                              style={{ background: "color-mix(in srgb, var(--secondary) 15%, transparent)" }}>
                              <Layers className="w-2.5 h-2.5 text-secondary" />
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-widest text-secondary truncate">{mod.title}</span>
                            <span className="text-[9px] text-muted-foreground ml-auto shrink-0">{modCards.length} cards</span>
                          </div>
                          {modCards.map(({ card, globalIdx }) => {
                            if (filterStarred && !starred.has(card.id)) return null;
                            const isCurrent = current === globalIdx;
                            const isStarred = starred.has(card.id);
                            const isReachable = globalIdx <= current;
                            const isFuture = globalIdx > current;
                            return (
                              <button key={card.id}
                                disabled={isFuture}
                                onClick={() => {
                                  if (isFuture) return;
                                  setCurrent(globalIdx); setCardSubPhase("main"); setSelectedAnswer(null); setShowNav(false); markCardReached(globalIdx);
                                }}
                                className={`w-full flex items-center gap-3 p-2.5 rounded-xl border transition-all text-left mb-1 ${isCurrent ? "bg-primary/10 border-primary/30 ring-1 ring-primary/20" : isFuture ? "opacity-35 cursor-not-allowed" : "hover:opacity-80 cursor-pointer"}`}
                                style={!isCurrent ? { background: "var(--muted)", borderColor: "var(--border)" } : {}}>
                                <div className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-[10px] font-bold border transition-colors ${isCurrent ? "bg-primary text-primary-foreground border-primary/20" : "text-muted-foreground"}`}
                                  style={!isCurrent ? { background: "var(--bg-card)", borderColor: "var(--border)" } : {}}>
                                  {isFuture ? <Lock className="w-3 h-3" /> : globalIdx + 1}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className={`text-xs font-bold truncate ${isCurrent ? "text-primary" : ""}`}>
                                    {card.type === "quiz" || card.type === "poll" ? (card as any).question : (card as any).title}
                                  </p>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold">{card.type}</span>
                                    {isStarred && <Star className="w-2 h-2 fill-yellow-400 text-yellow-400" />}
                                  </div>
                                </div>
                                {isReachable && !isCurrent && <Check className="w-3.5 h-3.5 text-primary opacity-50 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                    {adaptiveCards
                      .map((card, globalIdx) => ({ card, globalIdx }))
                      .filter(({ card }) => !(card as any).moduleId)
                      .filter(({ card }) => !filterStarred || starred.has(card.id))
                      .map(({ card, globalIdx }) => {
                        const isCurrent = current === globalIdx;
                        const isStarred = starred.has(card.id);
                        const isReachable = globalIdx <= current;
                        const isFuture = globalIdx > current;
                        return (
                          <button key={card.id}
                            disabled={isFuture}
                            onClick={() => {
                              if (isFuture) return;
                              setCurrent(globalIdx); setCardSubPhase("main"); setSelectedAnswer(null); setShowNav(false); markCardReached(globalIdx);
                            }}
                            className={`w-full flex items-center gap-3 p-2.5 rounded-xl border transition-all text-left mb-1 ${isCurrent ? "bg-primary/10 border-primary/30 ring-1 ring-primary/20" : isFuture ? "opacity-35 cursor-not-allowed" : "hover:opacity-80 cursor-pointer"}`}
                            style={!isCurrent ? { background: "var(--muted)", borderColor: "var(--border)" } : {}}>
                            <div className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-[10px] font-bold border ${isCurrent ? "bg-primary text-primary-foreground border-primary/20" : "text-muted-foreground"}`}
                              style={!isCurrent ? { background: "var(--bg-card)", borderColor: "var(--border)" } : {}}>
                              {isFuture ? <Lock className="w-3 h-3" /> : globalIdx + 1}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={`text-xs font-bold truncate ${isCurrent ? "text-primary" : ""}`}>
                                {card.type === "quiz" || card.type === "poll" ? (card as any).question : (card as any).title}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold">{card.type}</span>
                                {isStarred && <Star className="w-2 h-2 fill-yellow-400 text-yellow-400" />}
                              </div>
                            </div>
                            {isReachable && !isCurrent && <Check className="w-3.5 h-3.5 text-primary opacity-50 shrink-0" />}
                          </button>
                        );
                      })}
                  </>
                ) : (
                  adaptiveCards.map((card, i) => {
                    const isStarred = starred.has(card.id);
                    if (filterStarred && !isStarred) return null;
                    const isCurrent = current === i;
                    const isReachable = i <= current;
                    const isFuture = i > current;
                    return (
                      <button key={card.id}
                        disabled={isFuture}
                        onClick={() => {
                          if (isFuture) return;
                          setCurrent(i); setCardSubPhase("main"); setSelectedAnswer(null); setShowNav(false); markCardReached(i);
                        }}
                        className={`w-full flex items-center gap-4 p-3 rounded-2xl border transition-all text-left ${isCurrent ? "bg-primary/10 border-primary/30 ring-1 ring-primary/20" : isFuture ? "opacity-35 cursor-not-allowed" : "hover:opacity-80 cursor-pointer"}`}
                        style={!isCurrent ? { background: "var(--muted)", borderColor: "var(--border)" } : {}}>
                        <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center text-xs font-bold border transition-colors ${isCurrent ? "bg-primary text-primary-foreground border-primary/20" : "text-muted-foreground"}`}
                          style={!isCurrent ? { background: "var(--bg-card)", borderColor: "var(--border)" } : {}}>
                          {isFuture ? <Lock className="w-3.5 h-3.5" /> : i + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm font-bold truncate ${isCurrent ? "text-primary" : ""}`}>
                            {card.type === "quiz" || card.type === "poll" ? (card as any).question : (card as any).title}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">{card.type}</span>
                            {isStarred && <Star className="w-2.5 h-2.5 fill-yellow-400 text-yellow-400" />}
                          </div>
                        </div>
                        {isReachable && !isCurrent && <Check className="w-4 h-4 text-primary opacity-50" />}
                      </button>
                    );
                  })
                )}
              </div>
              <div className="pt-6 mt-6" style={{ borderTop: "1px solid var(--border)" }}>
                {hasModules && (
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">
                      Module {currentModuleIndex ?? 1} / {modulesWithCards.length}
                    </span>
                    <span className="text-[10px] text-primary font-bold font-mono">{currentCardModule?.title ?? ""}</span>
                  </div>
                )}
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "var(--muted)" }}>
                    <div className="h-full bg-primary"
                      style={{ width: `${(Math.min(current + 1, adaptiveCards.length) / adaptiveCards.length) * 100}%` }} />
                  </div>
                  <span className="shrink-0 font-bold font-mono">
                    {Math.round((Math.min(current + 1, adaptiveCards.length) / adaptiveCards.length) * 100)}%
                  </span>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ── CARD AREA ── */}
      <div className="flex-1 relative overflow-hidden flex flex-col items-center justify-center">
        <AnimatePresence mode="wait">

          {/* PRE-ASSESSMENT */}
          {phase === "pre-assessment" && (
            <motion.div key="pre-assessment"
              initial={{ opacity: 0, scale: 0.92, y: 80 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92, y: -80 }}
              transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center p-4">
              <div className="glass-card relative w-full flex flex-col shadow-2xl rounded-[32px]"
                style={{ maxWidth: "420px", height: "calc(100vh - 120px)", maxHeight: "780px", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)" }}>
                <div className="absolute top-5 inset-x-5 z-20 flex justify-between items-center backdrop-blur-md rounded-2xl p-2 pl-3"
                  style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-primary" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Pre-Assessment</span>
                  </div>
                  <div className="flex gap-1">
                    {[0,1,2,3,4].map(i => <div key={i} className="w-1 h-1 rounded-full" style={{ background: "var(--border-strong)" }} />)}
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto flex flex-col min-h-0">
                  <Assessment
                    courseTitle={course.title}
                    courseTopic={course.topic || course.title}
                    type="pre"
                    onComplete={handlePreAssessmentComplete}
                    courseCards={courseCardContent}
                    cachedQuestions={assessmentQuestions.length > 0 ? assessmentQuestions : undefined}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* POST-ASSESSMENT */}
          {phase === "post-assessment" && (
            <motion.div key="post-assessment"
              initial={{ opacity: 0, scale: 0.92, y: 80 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92, y: -80 }}
              transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center p-4">
              <div className="glass-card relative w-full flex flex-col shadow-2xl rounded-[32px]"
                style={{ maxWidth: "420px", height: "calc(100vh - 120px)", maxHeight: "780px", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)" }}>
                <div className="absolute top-5 inset-x-5 z-20 flex justify-between items-center backdrop-blur-md rounded-2xl p-2 pl-3"
                  style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-secondary" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Final Assessment</span>
                  </div>
                  <div className="flex gap-1">
                    {[0,1,2,3,4].map(i => <div key={i} className="w-1 h-1 rounded-full bg-secondary/40" />)}
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto flex flex-col min-h-0">
                  <Assessment
                    courseTitle={course.title}
                    courseTopic={course.topic || course.title}
                    type="post"
                    preScore={preScore ?? 0}
                    onComplete={handlePostAssessmentComplete}
                    cachedQuestions={preQuestions}
                    courseCards={courseCardContent}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* SIMULATION */}
          {phase === "simulation" && (
            <motion.div key="simulation"
              initial={{ opacity: 0, scale: 0.92, y: 80 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92, y: -80 }}
              transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center p-4">
              <div className="glass-card relative w-full flex flex-col shadow-2xl rounded-[32px]"
                style={{ maxWidth: "420px", height: "calc(100vh - 120px)", maxHeight: "780px", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)" }}>
                <div className="absolute top-5 inset-x-5 z-20 flex justify-between items-center backdrop-blur-md rounded-2xl p-2 pl-3"
                  style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-secondary" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Simulation</span>
                  </div>
                  <div className="flex gap-1">
                    {[0,1,2,3,4].map(i => <div key={i} className="w-1 h-1 rounded-full" style={{ background: "var(--secondary,#a78bfa)", opacity: 0.4 }} />)}
                  </div>
                </div>
                <div className="flex-1 overflow-hidden flex flex-col min-h-0">
                  <Simulation
                    courseTitle={course.title}
                    courseTopic={course.topic || course.title}
                    courseCards={courseCardContent}
                    courseId={course.id}
                    onComplete={handleSimulationComplete}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* MODULE TRANSITION */}
          {phase === "module-transition" && pendingTransition && (
            <ModuleTransitionScreen
              completedModule={pendingTransition.completedModule}
              nextModule={pendingTransition.nextModule}
              nextModuleCardCount={pendingTransition.nextModuleCardCount}
              totalModules={modulesWithCards.length}
              currentModuleIndex={pendingTransition.completedModuleIndex}
              onContinue={handleModuleTransitionContinue}
            />
          )}

          {/* ── LEARNING CARDS — fixed shell, content animates ── */}
          {phase === "learning" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4">

              {/* THE CARD SHELL — never moves, always in DOM */}
              <div
                className="glass-card relative w-full flex flex-col shadow-2xl rounded-[32px]"
                style={{
                  maxWidth: "420px",
                  height: "calc(100vh - 120px)",
                  maxHeight: "780px",
                  boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)",
                }}
              >
                {/* Top bar — always visible, never animates */}
                <div
                  className="absolute top-5 inset-x-5 z-20 flex justify-between items-center backdrop-blur-md rounded-2xl p-2 pl-3"
                  style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
                >
                  <div className="flex items-center gap-2">
                    <Star
                      onClick={(e) => toggleStar(e, adaptiveCards[current]?.id)}
                      className={`w-4 h-4 cursor-pointer transition-all ${starred.has(adaptiveCards[current]?.id) ? "fill-yellow-400 text-yellow-400 scale-110" : "text-muted-foreground hover:text-foreground"}`}
                    />
                    {hasModules && currentCardModule ? (
                      <span className="text-[10px] font-bold uppercase tracking-widest text-secondary truncate max-w-[120px]">
                        {currentCardModule.title}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        {cardSubPhase === "explanation" ? "Explanation" : `Card ${current + 1}`}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {hasModules && currentCardModule && (
                      <span className="text-[9px] font-mono text-muted-foreground">
                        {cardPositionInModule}/{cardsInCurrentModule.length}
                      </span>
                    )}
                    {/* Sub-phase indicator for quiz */}
                    {adaptiveCards[current]?.type === "quiz" && (
                      <div className="flex gap-1">
                        <div className="w-1 h-1 rounded-full" style={{ background: "var(--primary)" }} />
                        <div className="w-1 h-1 rounded-full"
                          style={{ background: cardSubPhase === "explanation" ? "var(--primary)" : "var(--border-strong)" }} />
                      </div>
                    )}
                    {adaptiveCards[current]?.type !== "quiz" && (
                      <div className="flex gap-1">
                        {Array.from({ length: Math.min(adaptiveCards.length, 5) }).map((_, i) => (
                          <div key={i} className={`w-1 h-1 rounded-full ${i === (current % 5) ? "bg-primary" : ""}`}
                            style={i !== (current % 5) ? { background: "var(--border-strong)" } : {}} />
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* ── ANIMATED CONTENT AREA — only this moves ── */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${current}-${cardSubPhase}`}
                    initial={{
                      opacity: 0,
                      y: viewMode === "vertical" ? 32 : 0,
                      x: viewMode === "horizontal" ? 60 : 0,
                    }}
                    animate={{ opacity: 1, y: 0, x: 0 }}
                    exit={{
                      opacity: 0,
                      y: viewMode === "vertical" ? -32 : 0,
                      x: viewMode === "horizontal" ? -60 : 0,
                    }}
                    transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                    className="flex-1 overflow-y-auto flex flex-col min-h-0"
                  >
                    {cardSubPhase === "explanation" && adaptiveCards[current]?.type === "quiz"
                      ? renderQuizExplanation(adaptiveCards[current])
                      : renderCardContent(adaptiveCards[current])
                    }
                  </motion.div>
                </AnimatePresence>

                {/* Bottom nav — always visible, never animates */}
                <div
                  className="shrink-0 flex items-center justify-between px-4 py-3"
                  style={{ borderTop: "1px solid var(--border)" }}
                >
                  {/* Back button */}
                  <button
                    onClick={goPrev}
                    className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-heading font-bold text-sm transition-all active:scale-95 ${!canGoBack ? "opacity-0 pointer-events-none" : ""}`}
                    style={{ background: "var(--muted)", border: "1px solid var(--border)", color: "var(--fg-muted)" }}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    {cardSubPhase === "explanation" ? "Question" : "Back"}
                  </button>

                  <LearningProgressDots total={adaptiveCards.length} current={current} />

                  {/* Next button — greyed when locked */}
                  <button
                    onClick={goNext}
                    disabled={!proceed}
                    className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-heading font-bold text-sm transition-all active:scale-95 ${proceed ? "shadow-lg" : "opacity-40 cursor-not-allowed"}`}
                    style={{
                      background: isLast && cardSubPhase !== "main" ? "var(--secondary)"
                        : isLast && adaptiveCards[current]?.type !== "quiz" ? "var(--secondary)"
                        : "var(--primary)",
                      color: "var(--primary-fg)",
                    }}
                  >
                    {getNextLabel()} <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

        </AnimatePresence>
      </div>

      <div className="fixed bottom-4 right-5 z-40 pointer-events-none">
        <span className="font-heading font-bold text-lg text-muted-foreground opacity-30 tracking-widest">tapsy</span>
      </div>
    </div>
  );
};

export default LearnerView;