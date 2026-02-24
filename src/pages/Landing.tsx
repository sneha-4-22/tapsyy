import { useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform, Variants, AnimatePresence } from "framer-motion";
import {
  Zap,
  Smartphone,
  Share2,
  Globe,
  Check,
  ChevronRight,
  ArrowRight,
  MessageSquare,
  Sparkles,
  Layers,
  MousePointer2,
  Phone,
} from "lucide-react";
import heroMockup from "@/assets/tapsy_hero_mockup_1771688072017.png";
import flashcardPreview from "@/assets/flashcard_preview_1771687999782.png";
import appPreview from "@/assets/flashcard_app_preview_1771687976621.png";
import mockupPhone from "@/assets/tapsy_flashcard_mockup_1771688097627.png";
import flashcardMockup from "@/assets/flashcard_mockup_1771687939224.png";
import appPreview2 from "@/assets/flashcard_preview_1771688029652.png";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const features = [
  {
    icon: Sparkles,
    title: "AI Generation",
    description: "Input any topic, and our AI builds a structured learning flow in seconds.",
  },
  {
    icon: Smartphone,
    title: "Mobile First",
    description: "Designed for the thumb. Tappable cards that feel like social stories.",
  },
  {
    icon: Layers,
    title: "Structured Learning",
    description: "Complex topics broken down into bite-sized, digestible components.",
  },
  {
    icon: Share2,
    title: "Instant Sharing",
    description: "One link to rule them all. Share on any platform with ease.",
  },
];

const steps = [
  {
    number: "01",
    title: "Drop a Topic",
    description: "Enter a keyword, a URL, or paste a block of text you want to learn.",
  },
  {
    number: "02",
    title: "AI Works Magic",
    description: "Our engine distills the core concepts into bite-sized, tappable cards.",
  },
  {
    number: "03",
    title: "Master & Share",
    description: "Tap through to learn, then share your deck to help others master it too.",
  },
];

const TIERS = [
  {
    id: "free",
    label: "Free",
    tokens: "50,000",
    tokensRaw: 50_000,
    description: "Perfect for getting started",
    perks: ["5 courses", "50K AI tokens / month", "Public sharing"],
    price: "$0",
    highlight: false,
  },
  {
    id: "pro",
    label: "Pro",
    tokens: "500,000",
    tokensRaw: 500_000,
    description: "For serious course creators",
    perks: ["Unlimited courses", "500K AI tokens / month", "Analytics & insights"],
    price: "$12",
    highlight: true,
  },
  {
    id: "unlimited",
    label: "Unlimited",
    tokens: "∞",
    tokensRaw: -1,
    description: "No limits, no worries",
    perks: ["Everything in Pro", "Unlimited AI tokens", "Priority support"],
    price: "$49",
    highlight: false,
  },
] as const;

const faq = [
  {
    q: "How does the AI generation work?",
    a: "We use advanced large language models to analyze your input text or topic, identify key concepts, and organize them into a logical sequence of microlearning cards.",
  },
  {
    q: "Is Tapsy free to use?",
    a: "Tapsy offers a generous free tier that allows you to create and share your first few decks. For power users and educators, we offer Tapsy Pro with unlimited decks and advanced customization.",
  },
  {
    q: "Can I use it for my business or team?",
    a: "Absolutely! Tapsy is perfect for onboarding, quick training bursts, and knowledge sharing within teams. You can keep decks private or share them via secure links.",
  },
  {
    q: "Do I need to download an app?",
    a: "No app required! Tapsy is a web-based experience that works perfectly in any mobile or desktop browser.",
  },
];

const Landing = () => {
  const { scrollYProgress } = useScroll();

  const scrollTo = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  const opacity = useTransform(scrollYProgress, [0, 0.2], [1, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.2], [1, 0.95]);
  const [heroCardStep, setHeroCardStep] = useState(0);
  const heroCards = [
    { title: "Quantum Entanglement", body: "Imagine two dice that always show the same number, no matter how far apart they are. That's entanglement.", color: "from-primary/20 to-secondary/20" },
    { title: "Superposition", body: "A quantum system can be in multiple states at once until it is measured. Like a spinning coin.", color: "from-secondary/20 to-primary/20" },
    { title: "Quantum Tunneling", body: "Particles can pass through barriers that should be impassable. Like walking through a wall.", color: "from-blue-500/20 to-primary/20" }
  ];

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1],
      },
    },
  };

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-hidden selection:bg-primary/30 scroll-smooth">
      {/* Mesh gradient background */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="mesh-blob absolute top-[-10%] left-[-5%] w-[80vw] h-[80vw] rounded-full bg-primary/[0.08] blur-[100px]" />
        <div className="mesh-blob-delayed absolute bottom-[-10%] right-[-5%] w-[70vw] h-[70vw] rounded-full bg-secondary/[0.12] blur-[100px]" />
      </div>

      {/* Nav */}
      <header className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 py-4 md:px-12 border-b border-white/[0.05] bg-background/80 backdrop-blur-xl">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-2"
        >
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Zap className="w-5 h-5 text-primary-foreground fill-primary-foreground" />
          </div>
          <span className="font-heading text-xl font-bold tracking-tight">
            tapsy
          </span>
        </motion.div>

        <nav className="hidden md:flex items-center gap-8">
          {[
            { label: "Features", id: "features" },
            { label: "How it Works", id: "how-it-works" },
            { label: "Pricing", id: "pricing" },
            { label: "FAQ", id: "faq" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => scrollTo(item.id)}
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
          <Button variant="ghost" className="mr-2 hidden sm:inline-flex rounded-full border hover:bg-transparent hover:border-neutral-500" asChild>
            <Link to="/auth">Sign In</Link>
          </Button>
          <Button className="rounded-full px-6" asChild>
            <Link to="/auth">Get Started</Link>
          </Button>
        </motion.div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-28 pb-20 md:pt-36 md:pb-28 px-6 overflow-visible">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:gap-16">

          {/* Left — text (full width on mobile, half on desktop) */}
          <motion.div
            style={{ opacity, scale }}
            className="flex-1 text-center md:text-left"
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-bold text-primary uppercase tracking-wider mb-8"
            >
              <Sparkles className="w-3 h-3" />
              AI-Powered Microlearning
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              className="font-heading text-5xl sm:text-6xl md:text-6xl lg:text-7xl xl:text-8xl font-black leading-[0.95] tracking-tight mb-8"
            >
              Master any topic in <span className="text-primary italic">seconds.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.6 }}
              className="text-lg md:text-xl text-muted-foreground max-w-xl mb-10 leading-relaxed mx-auto md:mx-0"
            >
              Traditional learning is slow. Tapsy turns complex knowledge into
              tappable, interactive micro-cards that fit your life.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 200, damping: 15 }}
              className="flex flex-col sm:flex-row items-center md:items-start justify-center md:justify-start gap-4"
            >
              <Button size="lg" className="rounded-full px-10 h-14 text-lg font-bold shadow-xl shadow-primary/20 primary-glow group" asChild>
                <Link to="/auth">
                  Start Creating
                  <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="rounded-full px-10 h-14 text-lg font-bold border-white/10 hover:bg-white/5 transition-all">
                Watch Demo
              </Button>
            </motion.div>
          </motion.div>

          {/* Right — phone mockup (stacks below on mobile, right column on desktop) */}
          <motion.div
            initial={{ opacity: 0, x: 80 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.35, duration: 1, ease: [0.22, 1, 0.36, 1] }}
            className="relative mt-16 md:mt-0 flex justify-center md:justify-end shrink-0"
          >
            <div className="relative">
              <div
                className="relative z-10 w-[260px] md:w-[280px] lg:w-[300px] aspect-[9/16] rounded-[3rem] border-8 border-muted bg-card shadow-2xl overflow-hidden cursor-pointer select-none active:scale-[0.98] transition-transform"
                onClick={() => setHeroCardStep((s) => (s + 1) % heroCards.length)}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={heroCardStep}
                    initial={{ opacity: 0, x: 60 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -60 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className={`absolute inset-0 bg-gradient-to-br ${heroCards[heroCardStep].color}`}
                  />
                </AnimatePresence>
                <div className="relative h-full p-8 flex flex-col justify-between text-white">
                  <div className="flex justify-between items-center opacity-60">
                    <div className="flex gap-1">
                      {heroCards.map((_, i) => (
                        <div
                          key={i}
                          className={`h-1.5 rounded-full transition-all duration-300 ${i === heroCardStep ? "w-8 bg-primary" : "w-3 bg-white/20"}`}
                        />
                      ))}
                    </div>
                    <div className="text-[10px] font-bold tracking-widest uppercase">
                      {heroCardStep + 1} of {heroCards.length}
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={heroCardStep}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -16 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <h3 className="font-heading text-3xl font-bold mb-4 leading-tight">
                        {heroCards[heroCardStep].title}
                      </h3>
                      <p className="text-sm text-white/80 leading-relaxed">
                        {heroCards[heroCardStep].body}
                      </p>
                    </motion.div>
                  </AnimatePresence>

                  <div className="space-y-4">
                    <div className="flex items-center gap-2 animate-bounce">
                      <MousePointer2 className="w-4 h-4 text-primary" />
                      <span className="text-[10px] uppercase font-bold tracking-widest text-primary">Tap to continue</span>
                    </div>
                    <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                      <motion.div
                        key={heroCardStep}
                        initial={{ width: "0%" }}
                        animate={{ width: "100%" }}
                        transition={{ duration: 4 }}
                        className="h-full bg-primary"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Decorative glows */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[140%] h-[140%] -z-10 bg-primary/5 rounded-full blur-3xl opacity-60" />
              <div className="absolute -top-8 -right-8 w-28 h-28 bg-secondary/20 rounded-full blur-2xl animate-pulse" />
              <div className="absolute -bottom-8 -left-8 w-36 h-36 bg-primary/20 rounded-full blur-2xl animate-pulse" style={{ animationDelay: "1s" }} />
            </div>
          </motion.div>

        </div>
      </section>

      {/* Features Section - Staggered with Mockups */}
      <section id="features" className="py-24 px-6 relative overflow-hidden">
        <div className="max-w-6xl mx-auto space-y-32">
          <div className="text-center mb-20">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-bold text-primary uppercase tracking-wider mb-4"
            >
              <Zap className="w-3 h-3" />
              Powerful Features
            </motion.div>
            <h2 className="font-heading text-4xl md:text-6xl font-bold mb-4">Built for focus.</h2>
            <p className="text-muted-foreground text-lg max-w-xl mx-auto">
              Everything you need to turn noise into signal and master any subject.
            </p>
          </div>

          {/* Feature Row 1 */}
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="space-y-8"
            >
              {[features[0], features[1]].map((feature, i) => (
                <div key={i} className="glass-card p-8 relative overflow-hidden group hover:bg-white/[0.04] transition-all">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6 text-primary">
                    <feature.icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3 font-heading">{feature.title}</h3>
                  <p className="text-muted-foreground leading-relaxed">{feature.description}</p>
                </div>
              ))}
            </motion.div>
            <motion.div
              initial={{ opacity: 0, scale: 0.9, rotate: 2 }}
              whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              className="relative"
            >
              <div className="absolute inset-0 bg-primary/20 blur-[100px] rounded-full -z-10 opacity-30" />
              <img src={flashcardPreview} alt="AI Generation" className="rounded-[2.5rem] shadow-2xl border border-white/10" />
            </motion.div>
          </div>

          {/* Feature Row 2 */}
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, rotate: -2 }}
              whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              className="relative order-2 md:order-1"
            >
              <div className="absolute inset-0 bg-secondary/20 blur-[100px] rounded-full -z-10 opacity-30" />
              <img src={appPreview2} alt="Management Dashboard" className="rounded-[2.5rem] shadow-2xl border border-white/10" />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="space-y-8 order-1 md:order-2"
            >
              {[features[2], features[3]].map((feature, i) => (
                <div key={i} className="glass-card p-8 relative overflow-hidden group hover:bg-white/[0.04] transition-all">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6 text-primary">
                    <feature.icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3 font-heading">{feature.title}</h3>
                  <p className="text-muted-foreground leading-relaxed">{feature.description}</p>
                </div>
              ))}
            </motion.div>
          </div>
        </div>
      </section>

      {/* How it Works Section - Integrated with Mobile Mockup */}
      <section id="how-it-works" className="py-32 px-6 bg-white/[0.02] relative overflow-hidden">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row items-center gap-20">
            <div className="flex-1 space-y-12">
              <div>
                <h2 className="font-heading text-4xl md:text-6xl font-bold mb-6">Three steps to mastery.</h2>
                <p className="text-muted-foreground text-xl">
                  We've optimized the workflow so you can focus on learning, not formatting.
                </p>
              </div>

              <div className="space-y-10">
                {steps.map((step, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.1 }}
                    viewport={{ once: true }}
                    className="flex gap-6 items-start"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center font-heading font-black text-primary shrink-0">
                      {step.number}
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold mb-2 font-heading">{step.title}</h3>
                      <p className="text-muted-foreground leading-relaxed">{step.description}</p>
                    </div>
                  </motion.div>
                ))}
              </div>

              <div className="pt-4">
                <Button size="lg" className="rounded-full px-8 h-14 font-bold" asChild>
                  <Link to="/auth">Experience it Now</Link>
                </Button>
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 relative"
            >
              <div className="absolute inset-0 bg-primary/10 blur-[120px] rounded-full -z-10" />
              <img src={mockupPhone} alt="Step 1: Topic Input" className="w-full max-w-[420px] mx-auto rounded-[3rem] shadow-2xl border-8 border-muted" />

              {/* Floating mini-card for "AI Working Magic" */}
              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                className="absolute -right-8 top-1/4 glass-card p-4 rounded-2xl shadow-2xl border border-primary/20 max-w-[180px] hidden lg:block"
              >
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center">
                    <Sparkles className="w-3 h-3 text-primary" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-primary">Thinking...</span>
                </div>
                <p className="text-[10px] text-muted-foreground leading-tight">Distilling complex theory into bite-sized cards.</p>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Featured App Showcase - Large Horizontal Section */}
      <section className="py-24 px-6 overflow-hidden">
        <div className="max-w-7xl mx-auto">
          <div className="glass-card rounded-[3.5rem] p-12 md:p-24 bg-gradient-to-br from-white/[0.03] to-white/[0.01] border-white/[0.06] flex flex-col md:flex-row items-center gap-16">
            <div className="flex-1 space-y-8">
              <h2 className="font-heading text-4xl md:text-6xl font-black leading-tight">Mastery at your <span className="text-primary italic">fingertips.</span></h2>
              <p className="text-muted-foreground text-xl leading-relaxed">Join thousands of learners who use Tapsy to break down complex subjects into structured, beautiful learning paths.</p>
              <div className="flex flex-wrap gap-8 pt-4">
                <div className="space-y-1">
                  <p className="font-heading text-4xl font-black text-primary">10k+</p>
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Active Learners</p>
                </div>
                <div className="space-y-1">
                  <p className="font-heading text-4xl font-black text-secondary">50k+</p>
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Decks Created</p>
                </div>
              </div>
            </div>
            <div className="flex-1 relative">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                className="relative z-10"
              >
                <img src={heroMockup} alt="Tapsy Landing" className="rounded-3xl shadow-[0_0_80px_rgba(0,0,0,0.5)] border border-white/10" />
              </motion.div>
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-primary/20 blur-[120px] rounded-full -z-10 opacity-40 animate-pulse" />
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-24 px-6 relative overflow-hidden">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="font-heading text-3xl md:text-5xl font-bold mb-4">Pricing that scales.</h2>
            <p className="text-muted-foreground text-lg">
              Start for free, upgrade when you're ready to master the world.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {TIERS.map((tier, i) => (
              <motion.div
                key={tier.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0, scale: tier.highlight ? 1.05 : 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className={`glass-card p-10 flex flex-col relative overflow-hidden ${tier.highlight ? "border-primary/30 ring-1 ring-primary/20 shadow-2xl shadow-primary/5" : ""
                  }`}
              >
                {tier.highlight && (
                  <div className="absolute top-0 right-0 px-4 py-1.5 bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-widest rounded-bl-xl">
                    Most Popular
                  </div>
                )}

                <div className="mb-8">
                  <h3 className={`text-xl font-bold font-heading mb-2 ${tier.highlight ? "text-primary" : ""}`}>
                    {tier.label}
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">{tier.description}</p>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-extrabold">{tier.price}</span>
                    <span className="text-sm text-muted-foreground">/mo</span>
                  </div>
                </div>

                <div className="space-y-4 mb-10 flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <Zap className="w-4 h-4 text-primary" />
                    <span className="text-sm font-bold text-primary">{tier.tokens} tokens</span>
                  </div>
                  {tier.perks.map((perk) => (
                    <div key={perk} className="flex items-start gap-3 text-sm text-muted-foreground">
                      <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <span>{perk}</span>
                    </div>
                  ))}
                </div>

                <Button
                  className={`w-full rounded-full h-12 font-bold ${tier.highlight ? "primary-glow" : "bg-white/5 hover:bg-white/10"
                    }`}
                  variant={tier.highlight ? "default" : "outline"}
                  asChild
                >
                  <Link to="/auth">{tier.id === "free" ? "Get Started" : `Join ${tier.label}`}</Link>
                </Button>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="py-24 px-6 bg-white/[0.01]">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="font-heading text-3xl md:text-5xl font-bold mb-4 text-center">Common Questions</h2>
          </div>

          <Accordion type="single" collapsible className="w-full">
            {faq.map((item, i) => (
              <AccordionItem key={i} value={`item-${i}`} className="border-white/5">
                <AccordionTrigger className="text-left font-heading hover:no-underline hover:text-primary transition-colors py-6">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed pb-6">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-24 px-6 text-center relative overflow-hidden">
        <div className="max-w-4xl mx-auto glass-card p-16 relative overflow-hidden border-primary/10">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/20 rounded-full blur-[100px] -z-10" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-secondary/20 rounded-full blur-[100px] -z-10" />

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-8">
              <Sparkles className="w-8 h-8 text-primary" />
            </div>
            <h2 className="font-heading text-4xl md:text-6xl font-bold mb-8 leading-tight">
              Ready to change the way you <span className="text-primary italic">learn?</span>
            </h2>
            <Button size="lg" className="rounded-full px-12 h-16 text-xl font-bold shadow-2xl primary-glow group" asChild>
              <Link to="/auth">
                Get Started Now
                <ArrowRight className="ml-2 w-6 h-6 group-hover:translate-x-1 transition-transform" />
              </Link>
            </Button>
            <p className="text-xs text-muted-foreground mt-8 uppercase tracking-widest font-bold opacity-60">
              Join 10,000+ learners mastering knowledge daily
            </p>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="pt-16 pb-8 px-6 border-t border-white/[0.05] bg-card/50">
        <div className="max-w-7xl mx-auto">

          {/* Main footer grid */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-10 mb-12 text-left">

            {/* Brand */}
            <div className="col-span-2">
              <div className="flex items-center gap-2 mb-4">
                <Zap className="w-6 h-6 text-primary fill-primary" />
                <span className="font-heading text-xl font-bold">tapsy</span>
              </div>
              <p className="text-sm text-muted-foreground max-w-xs leading-relaxed mb-5">
                Microlearning for the modern world. Turn any topic into a tappable, shareable experience.
              </p>
              {/* Everyday Series badge */}
              <a
                href="https://app.everydayseries.ai"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs text-muted-foreground hover:text-white hover:border-white/20 transition-all"
              >
                <Globe className="w-3 h-3" />
                Built on Everyday Series tech
              </a>
            </div>

            {/* Product */}
            <div className="flex flex-col gap-3">
              <span className="text-xs font-bold uppercase tracking-widest text-white/40">Product</span>
              <button onClick={() => scrollTo("features")} className="text-sm text-muted-foreground hover:text-white transition-colors text-left">Features</button>
              <button onClick={() => scrollTo("how-it-works")} className="text-sm text-muted-foreground hover:text-white transition-colors text-left">How it Works</button>
              <button onClick={() => scrollTo("pricing")} className="text-sm text-muted-foreground hover:text-white transition-colors text-left">Pricing</button>
              <button onClick={() => scrollTo("faq")} className="text-sm text-muted-foreground hover:text-white transition-colors text-left">FAQ</button>
              <Link to="/auth" className="text-sm text-muted-foreground hover:text-white transition-colors">Sign In</Link>
            </div>

            {/* Everyday Series */}
            <div className="flex flex-col gap-3">
              <span className="text-xs font-bold uppercase tracking-widest text-white/40">Everyday Series</span>
              <a href="https://everydayseries.com/about" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-white transition-colors">About ES</a>
              <a href="https://everydayseries.com/blogs" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-white transition-colors">Blog</a>
              <a href="https://everydayseries.com/careers" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-white transition-colors">Careers</a>
              <a href="https://everydayseries.com/marketplace" target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:opacity-80 transition-colors font-medium">Explore More Apps ↗</a>
            </div>

            {/* Legal & Social */}
            <div className="flex flex-col gap-3">
              <span className="text-xs font-bold uppercase tracking-widest text-white/40">Legal</span>
              <a href="https://everydayseries.com/book-call" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-white transition-colors">Contact</a>
              <a href="https://everydayseries.com/privacy" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-white transition-colors">Privacy Policy</a>
              <a href="https://everydayseries.com/terms-of-service" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-white transition-colors">Terms of Service</a>
              <div className="flex gap-3 mt-2">
                <a href="https://everydayseries.com" target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg glass-card hover:text-primary transition-colors">
                  <Globe className="w-4 h-4" />
                </a>
                <a href="https://everydayseries.com/book-call" target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg glass-card hover:text-primary transition-colors">
                  <Phone className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="border-t border-white/[0.05] pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
            <p>© 2026 Tapsy. All rights reserved.</p>
            <a
              href="https://everydayseries.com"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 hover:text-white transition-colors"
            >
              A product by
              <span className="font-bold text-white/60 hover:text-white transition-colors">Everyday Series</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;

