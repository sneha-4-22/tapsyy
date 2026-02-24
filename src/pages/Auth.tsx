import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { signIn, signUp, getCurrentUser } from "@/services/authService";
import { checkUserHasAccess, provisionUser } from "@/services/tokenService";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Zap, ArrowRight, Mail, Lock, Sparkles, User, Layers, Share2, Brain, Check } from "lucide-react";
import heroMockup from "@/assets/tapsy_hero_mockup_1771688072017.png";
import flashcardMockup from "@/assets/tapsy_flashcard_mockup_1771688097627.png";

// ── Shared left-panel brand header ───────────────────────────
const LeftBrand = () => (
  <div className="relative z-10 p-10">
    <Link to="/" className="inline-flex items-center gap-2">
      <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center">
        <Zap className="w-5 h-5 text-primary-foreground fill-primary-foreground" />
      </div>
      <span className="font-heading text-xl font-bold tracking-tight">tapsy</span>
    </Link>
  </div>
);

// ── Sign-in left panel ────────────────────────────────────────
const SignInPanel = () => (
  <div className="hidden lg:flex flex-1 relative overflow-hidden flex-col">
    <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.10] via-background to-secondary/[0.06]" />
    <div className="absolute top-[-20%] left-[-10%] w-[70%] h-[70%] rounded-full bg-primary/[0.07] blur-[120px]" />
    <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-secondary/[0.10] blur-[100px]" />

    <LeftBrand />

    <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-12 pb-12 gap-10">
      <div className="text-center max-w-sm">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-bold text-primary uppercase tracking-wider mb-5">
          <Sparkles className="w-3 h-3" />
          Welcome back
        </div>
        <h2 className="font-heading text-4xl font-black leading-tight mb-3">
          Your decks are<br />
          <span className="text-primary italic">waiting for you.</span>
        </h2>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Pick up right where you left off. Your courses, your progress, all in one place.
        </p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-[260px]"
      >
        <div className="absolute inset-[-10%] bg-primary/10 rounded-full blur-3xl" />
        <img
          src={heroMockup}
          alt="Tapsy app"
          className="relative w-full h-auto rounded-3xl shadow-2xl border border-white/10"
        />
      </motion.div>

      {/* Social proof */}
      <div className="flex items-center gap-3">
        <div className="flex -space-x-2">
          {["#c6ff00", "#a855f7", "#38bdf8", "#f97316"].map((color, i) => (
            <div
              key={i}
              className="w-7 h-7 rounded-full border-2"
              style={{ backgroundColor: color + "33", borderColor: color + "66" }}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          <span className="text-foreground font-semibold">10,000+</span> learners already creating
        </p>
      </div>
    </div>
  </div>
);

// ── Sign-up left panel ────────────────────────────────────────
const perks = [
  { icon: Brain, title: "AI Generation", body: "Drop a topic. Get a full deck in seconds." },
  { icon: Layers, title: "Structured Cards", body: "Complex ideas broken into bite-sized steps." },
  { icon: Share2, title: "Share Anywhere", body: "One link. Works on any device, any platform." },
];

const SignUpPanel = () => (
  <div className="hidden lg:flex flex-1 relative overflow-hidden flex-col">
    <div className="absolute inset-0 bg-gradient-to-br from-secondary/[0.10] via-background to-primary/[0.06]" />
    <div className="absolute top-[-10%] right-[-10%] w-[60%] h-[60%] rounded-full bg-secondary/[0.08] blur-[120px]" />
    <div className="absolute bottom-[-15%] left-[-5%] w-[55%] h-[55%] rounded-full bg-primary/[0.07] blur-[100px]" />

    <LeftBrand />

    <div className="relative z-10 flex-1 flex flex-col justify-center px-12 pb-12 gap-10">
      <div className="max-w-sm">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary/10 border border-secondary/20 text-xs font-bold text-secondary uppercase tracking-wider mb-5">
          <Sparkles className="w-3 h-3" />
          Get started free
        </div>
        <h2 className="font-heading text-4xl font-black leading-tight mb-3">
          Build your first<br />
          <span className="text-primary italic">deck in 30s.</span>
        </h2>
        <p className="text-muted-foreground text-sm leading-relaxed mb-8">
          No credit card. No setup. Just start learning and creating.
        </p>

        <div className="space-y-4">
          {perks.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                <Icon className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="font-heading font-bold text-sm">{title}</p>
                <p className="text-muted-foreground text-xs leading-relaxed">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, x: 40, scale: 0.95 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-[240px]"
      >
        <div className="absolute inset-[-10%] bg-secondary/10 rounded-full blur-3xl" />
        <img
          src={flashcardMockup}
          alt="Tapsy flashcard"
          className="relative w-full h-auto rounded-3xl shadow-2xl border border-white/10"
        />
      </motion.div>
    </div>
  </div>
);

// ── Tier picker (shown to new users before entering dashboard) ────────────
const TIERS = [
  {
    id: "free",
    label: "Free",
    tokens: "50,000",
    tokensRaw: 50_000,
    description: "Perfect for getting started",
    perks: ["5 courses", "50K AI tokens / month", "Public sharing"],
    highlight: false,
  },
  {
    id: "pro",
    label: "Pro",
    tokens: "500,000",
    tokensRaw: 500_000,
    description: "For serious course creators",
    perks: ["Unlimited courses", "500K AI tokens / month", "Analytics & insights"],
    highlight: true,
  },
  {
    id: "unlimited",
    label: "Unlimited",
    tokens: "∞",
    tokensRaw: -1,
    description: "No limits, no worries",
    perks: ["Everything in Pro", "Unlimited AI tokens", "Priority support"],
    highlight: false,
  },
] as const;

const TierPicker = ({
  userId,
  onDone,
}: {
  userId: string;
  onDone: () => void;
}) => {
  const [selected, setSelected] = useState<string>("free");
  const [saving, setSaving] = useState(false);

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await provisionUser(userId, selected);
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-3xl"
      >
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-bold text-primary uppercase tracking-wider mb-4">
            <Sparkles className="w-3 h-3" />
            One more step
          </div>
          <h1 className="font-heading text-3xl md:text-4xl font-black mb-2">
            Choose your plan
          </h1>
          <p className="text-muted-foreground text-sm">
            You can always change this later from settings.
          </p>
        </div>

        {/* Tier cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {TIERS.map((tier, i) => {
            const isSelected = selected === tier.id;
            return (
              <motion.button
                key={tier.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => setSelected(tier.id)}
                className={`relative text-left rounded-2xl p-5 border transition-all duration-200 ${isSelected
                    ? "border-primary bg-primary/[0.06] shadow-lg"
                    : "border-white/[0.08] bg-card/40 hover:border-white/[0.16] hover:bg-white/[0.03]"
                  }`}
              >
                {tier.highlight && (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
                    Most popular
                  </span>
                )}

                {/* Selection indicator */}
                <div className={`absolute top-4 right-4 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${isSelected ? "border-primary bg-primary" : "border-white/20"
                  }`}>
                  {isSelected && <Check className="w-3 h-3 text-primary-foreground" strokeWidth={3} />}
                </div>

                <p className="font-heading font-black text-xl mb-0.5">{tier.label}</p>
                <p className="text-muted-foreground text-xs mb-3">{tier.description}</p>

                <div className="flex items-baseline gap-1 mb-4">
                  <span className="font-heading font-black text-2xl text-primary">{tier.tokens}</span>
                  {tier.tokensRaw !== -1 && (
                    <span className="text-xs text-muted-foreground">tokens/mo</span>
                  )}
                </div>

                <ul className="space-y-1.5">
                  {tier.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                      {perk}
                    </li>
                  ))}
                </ul>
              </motion.button>
            );
          })}
        </div>

        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={handleConfirm}
          disabled={saving}
          className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-heading font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50 primary-glow"
        >
          {saving ? (
            <span className="w-5 h-5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
          ) : (
            <>
              Continue with {TIERS.find((t) => t.id === selected)?.label}
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </motion.button>
      </motion.div>
    </div>
  );
};

// ── Main component ────────────────────────────────────────────
const Auth = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isSignUp) {
        await signUp(email, password, name.trim() || undefined);
      } else {
        await signIn(email, password);
      }

      const user = await getCurrentUser();
      if (!user) return;

      const hasAccess = await checkUserHasAccess(user.$id);
      if (!hasAccess) {
        setPendingUserId(user.$id);
      } else {
        navigate("/dashboard");
      }
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (signup: boolean) => {
    setIsSignUp(signup);
    setName("");
    setEmail("");
    setPassword("");
  };

  if (pendingUserId) {
    return (
      <TierPicker
        userId={pendingUserId}
        onDone={() => navigate("/dashboard")}
      />
    );
  }

  return (
    <div className="min-h-screen flex overflow-hidden">

      {/* Left panel — swaps based on mode */}
      <AnimatePresence mode="wait">
        {isSignUp ? (
          <motion.div
            key="signup-panel"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="hidden lg:contents"
          >
            <SignUpPanel />
          </motion.div>
        ) : (
          <motion.div
            key="signin-panel"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="hidden lg:contents"
          >
            <SignInPanel />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Right panel: Form ──────────────────────────────────── */}
      <div className="flex-1 flex flex-col relative">
        {/* Mobile brand */}
        <div className="lg:hidden p-6">
          <Link to="/" className="inline-flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Zap className="w-4 h-4 text-primary-foreground fill-primary-foreground" />
            </div>
            <span className="font-heading text-lg font-bold tracking-tight">tapsy</span>
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center px-6 py-12">
          <div className="w-full max-w-[400px]">

            {/* Toggle tabs */}
            <div className="flex rounded-2xl p-1 mb-8 gap-1" style={{ background: "var(--muted)" }}>
              {(["Sign In", "Sign Up"] as const).map((label, i) => {
                const active = isSignUp === (i === 1);
                return (
                  <button
                    key={label}
                    onClick={() => switchMode(i === 1)}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-heading font-bold transition-all duration-200 ${active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Heading */}
            <AnimatePresence mode="wait">
              <motion.div
                key={isSignUp ? "signup-head" : "signin-head"}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="mb-7"
              >
                <h1 className="font-heading text-3xl font-black mb-1">
                  {isSignUp ? "Create account" : "Welcome back"}
                </h1>
                <p className="text-muted-foreground text-sm">
                  {isSignUp
                    ? "Free forever. No credit card required."
                    : "Sign in to continue to your dashboard."}
                </p>
              </motion.div>
            </AnimatePresence>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-3">
              <AnimatePresence>
                {isSignUp && (
                  <motion.div
                    key="name-field"
                    initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                    animate={{ opacity: 1, height: "auto", marginBottom: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    className="relative overflow-hidden"
                  >
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="glass-input w-full pl-11"
                      required={isSignUp}
                      autoComplete="name"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="glass-input w-full pl-11"
                  required
                  autoComplete="email"
                />
              </div>

              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <input
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="glass-input w-full pl-11"
                  required
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                />
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-heading font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50 primary-glow !mt-5"
              >
                {loading ? (
                  <span className="w-5 h-5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                ) : (
                  <>
                    {isSignUp ? "Create Account" : "Sign In"}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </motion.button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
              <span className="text-xs text-muted-foreground">or</span>
              <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
            </div>

            {/* Google (disabled) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  className="w-full py-3 rounded-xl border text-muted-foreground cursor-not-allowed opacity-40 text-sm font-medium flex items-center justify-center gap-3"
                  style={{ borderColor: "var(--border)" }}
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                  </svg>
                  Continue with Google
                </button>
              </TooltipTrigger>
              <TooltipContent>Coming soon</TooltipContent>
            </Tooltip>

            {/* Switch mode */}
            <p className="mt-6 text-xs text-center text-muted-foreground">
              {isSignUp ? "Already have an account?" : "Don't have an account?"}{" "}
              <button
                onClick={() => switchMode(!isSignUp)}
                className="text-primary font-semibold hover:underline"
              >
                {isSignUp ? "Sign In" : "Sign Up"}
              </button>
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 text-center lg:text-right">
          <p className="text-[11px] text-muted-foreground">
            © 2026 Tapsy Inc. ·{" "}
            <a href="#" className="hover:text-foreground transition-colors">Privacy</a>
            {" · "}
            <a href="#" className="hover:text-foreground transition-colors">Terms</a>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
