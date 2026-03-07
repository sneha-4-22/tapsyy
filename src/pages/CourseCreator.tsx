import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Send, Paperclip, Loader2, Bot, User, ArrowRight, FileText, X, Check } from "lucide-react";
import { generateFullCourse } from "@/services/aiService";
import { createCourse, saveCards } from "@/services/courseService";
import { getCurrentUser } from "@/services/authService";
import { canConsumeTokens, consumeTokens } from "@/services/tokenService";

// ─── Types ───────────────────────────────────────────────────
interface Message {
  id: string;
  role: "ai" | "user";
  content: string;
  options?: string[];
  isTyping?: boolean;
}

interface CourseData {
  skill: string;
  audience: string;
  careerStage: string;
  skillLevel: string;
  goal: string;
  challenges: string;
  context: string;
  cardCount: number;
  uploadedContent?: string;
}

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;

const geminiChat = async (systemPrompt: string, userMessage: string, context: string): Promise<string> => {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `${systemPrompt}\n\nConversation context: ${context}\n\nUser said: "${userMessage}"\n\nRespond naturally as the AI course builder assistant. Extract relevant info and ask the next question. Be concise (2-3 sentences max). If you have enough info, say READY_TO_GENERATE.`,
          }],
        }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 512 },
      }),
    }
  );
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "I didn't catch that. Could you rephrase?";
};

const extractCourseData = async (conversation: string): Promise<Partial<CourseData>> => {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `Extract course details from this conversation and return ONLY valid JSON with these fields:
{"skill":"","audience":"","careerStage":"Mid-career","skillLevel":"Intermediate","goal":"","challenges":"","context":"","cardCount":10}

You are an intelligent assistant. Read this entire conversation carefully and extract what the user wants.

The user is building a microlearning course. Understand the full context — they may have mentioned the topic directly, uploaded a file, or described it indirectly. Use your intelligence to figure out:
- What is the main topic/skill this course should be about?
- Who are the learners?
- What is the learning goal?
- What challenges do learners face?
- How many cards do they want?

Conversation: ${conversation}

Return ONLY this JSON, no markdown:
{"skill":"","audience":"","careerStage":"Mid-career","skillLevel":"Intermediate","goal":"","challenges":"","context":"","cardCount":10}`,
          }],
        }],
        generationConfig: { temperature: 0, maxOutputTokens: 1024 },
      }),
    }
  );
  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  try {
    return JSON.parse(raw.replace(/```json\n?|```\n?/g, "").trim());
  } catch {
    return {};
  }
};

// ─── SYSTEM PROMPT ────────────────────────────────────────────
const SYSTEM_PROMPT = `You are Tapsy's friendly AI course builder. Your job is to have a SHORT, natural conversation to gather these details:
1. What skill/topic the course is about
2. Who the learners are (role, level)
3. The main learning goal
4. Current challenges learners face
5. Any extra context (company, tools used, etc.)
6. How many cards they want — always ask this explicitly: "How many cards do you want? (5, 8, 10, or 15 — we recommend 10 for best engagement)"

If the user uploads a document, acknowledge it and use that context.
Ask ONE question at a time. Keep it conversational and warm.
Once you have all 6 pieces of info INCLUDING card count, say exactly: "READY_TO_GENERATE"`;

// ─── Typing indicator ─────────────────────────────────────────
const TypingDots = () => (
  <div className="flex items-center gap-1 py-1">
    {[0, 1, 2].map((i) => (
      <motion.div
        key={i}
        className="w-2 h-2 rounded-full bg-primary/60"
        animate={{ scale: [1, 1.4, 1], opacity: [0.5, 1, 0.5] }}
        transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
      />
    ))}
  </div>
);

// ─── Message bubble ───────────────────────────────────────────
const Bubble = ({ msg, onOptionClick }: { msg: Message; onOptionClick?: (opt: string) => void }) => {
  const isAI = msg.role === "ai";
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ display: "flex", gap: "12px", flexDirection: isAI ? "row" : "row-reverse" }}
    >
      <div style={{
        width: "28px", height: "28px", borderRadius: "50%",
        display: "flex", alignItems: "center", justifyContent: "center",
        flexShrink: 0, marginTop: "2px",
        background: isAI ? "color-mix(in srgb, var(--primary) 12%, transparent)" : "var(--muted)",
        border: isAI ? "1px solid color-mix(in srgb, var(--primary) 20%, transparent)" : "1px solid var(--border)",
      }}>
        {isAI
          ? <Bot style={{ width: "14px", height: "14px", color: "var(--primary)" }} />
          : <User style={{ width: "14px", height: "14px", color: "var(--fg-muted)" }} />}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxWidth: "80%", alignItems: isAI ? "flex-start" : "flex-end" }}>
        <div style={{
          padding: "12px 16px",
          borderRadius: isAI ? "4px 16px 16px 16px" : "16px 4px 16px 16px",
          fontSize: "14px", lineHeight: "1.6",
          background: isAI ? "var(--glass-bg)" : "var(--primary)",
          border: isAI ? "1px solid var(--border)" : "none",
          color: isAI ? "var(--fg)" : "var(--primary-fg)",
          fontFamily: "var(--font-body)",
          fontWeight: isAI ? 400 : 500,
        }}>
          {msg.isTyping ? <TypingDots /> : msg.content}
        </div>

        {msg.options && !msg.isTyping && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {msg.options.map((opt) => (
              <button
                key={opt}
                onClick={() => onOptionClick?.(opt)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid color-mix(in srgb, var(--primary) 30%, transparent)",
                  background: "color-mix(in srgb, var(--primary) 6%, transparent)",
                  color: "var(--primary)",
                  fontSize: "12px",
                  cursor: "pointer",
                  fontFamily: "var(--font-body)",
                  transition: "background 0.15s ease",
                }}
                onMouseEnter={e => e.currentTarget.style.background = "color-mix(in srgb, var(--primary) 14%, transparent)"}
                onMouseLeave={e => e.currentTarget.style.background = "color-mix(in srgb, var(--primary) 6%, transparent)"}
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};

// ─── Loading/Generating screen (naye wali styling) ────────────
const GeneratingScreen = ({ progress, statusText }: { progress: number; statusText: string }) => (
  <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-6">
    <motion.div
      animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
      transition={{ repeat: Infinity, duration: 2 }}
      className="w-20 h-20 rounded-full bg-primary/30 flex items-center justify-center"
    >
      <Loader2 className="w-8 h-8 text-primary animate-spin" />
    </motion.div>
    <div style={{ textAlign: "center" }}>
      <p className="font-heading text-lg text-muted-foreground mb-1 font-bold">{statusText}</p>
      <p className="text-xs text-muted-foreground">{Math.round(progress)}% complete</p>
    </div>
    <div className="w-64 h-2 bg-muted rounded-full overflow-hidden">
      <motion.div
        className="h-full bg-primary rounded-full"
        animate={{ width: `${progress}%` }}
        transition={{ duration: 0.4 }}
      />
    </div>
    <div className="flex gap-2 flex-wrap justify-center">
      {["✨ Writing cards", "🎨 Generating images", "🎙️ Creating podcast"].map((step, i) => (
        <div key={step} className={`text-xs px-3 py-1.5 rounded-full border transition-all ${progress > i * 33 ? "border-primary/40 bg-primary/10 text-primary" : "border-white/10 text-muted-foreground"}`}>
          {step}
        </div>
      ))}
    </div>
  </div>
);

// ─── Main CourseCreator — chat interface ──────────────────────
const CourseCreator = () => {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "ai",
      content: "Hey! 👋 I'm your AI course builder. Tell me — what skill or topic do you want to teach? You can also upload a PDF or doc for me to base the course on!",
    },
  ]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("Building your course...");
  const [conversationLog, setConversationLog] = useState("");
  const [uploadedFile, setUploadedFile] = useState<{ name: string; content: string } | null>(null);
  const [turnCount, setTurnCount] = useState(0);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const addMessage = (msg: Omit<Message, "id">) => {
    const id = `msg_${Date.now()}_${Math.random()}`;
    setMessages((prev) => [...prev, { ...msg, id }]);
    return id;
  };

  const removeMessage = (id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (!file) return;
  e.target.value = "";

  // ── PDF: use PDF.js to extract text ──
  if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
    addMessage({ role: "user", content: `📎 Uploaded: ${file.name}` });
    
    try {
      // Dynamically load PDF.js from CDN
      if (!(window as any).pdfjsLib) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
          script.onload = () => resolve();
          script.onerror = () => reject();
          document.head.appendChild(script);
        });
        (window as any).pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      }

      const pdfjsLib = (window as any).pdfjsLib;
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      
      let fullText = "";
      // Extract text from first 10 pages max
      const maxPages = Math.min(pdf.numPages, 10);
      for (let i = 1; i <= maxPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items
          .map((item: any) => item.str)
          .join(" ");
        fullText += pageText + "\n";
      }

      const truncated = fullText.slice(0, 4000);
      setUploadedFile({ name: file.name, content: truncated });
      
      setTimeout(() => {
        addMessage({
          role: "ai",
          content: `Got it! I've read "${file.name}" (${pdf.numPages} pages) and I'll use it as the foundation. Who are the learners you're building this for?`,
        });
      }, 600);
      setConversationLog((prev) => prev + `\nUser uploaded PDF: ${file.name}. Content: ${truncated}`);

    } catch (err) {
      addMessage({ role: "ai", content: `Hmm, couldn't read that PDF. Try a .txt or .md file instead!` });
    }
    return;
  }

  // ── Plain text / markdown / doc ──
  const reader = new FileReader();
  reader.onload = (ev) => {
    const content = ev.target?.result as string;
    const truncated = content.slice(0, 4000);
    setUploadedFile({ name: file.name, content: truncated });
    addMessage({ role: "user", content: `📎 Uploaded: ${file.name}` });
    setTimeout(() => {
      addMessage({
        role: "ai",
        content: `Got it! I've read "${file.name}" and I'll use it as the foundation. Who are the learners you're building this for?`,
      });
    }, 600);
    setConversationLog((prev) => prev + `\nUser uploaded document: ${file.name}. Content: ${truncated}`);
  };
  reader.readAsText(file);
};

  const handleSend = async (text?: string) => {
    const userText = (text ?? input).trim();
    if (!userText || isThinking) return;
    setInput("");

    addMessage({ role: "user", content: userText });
    const newLog = conversationLog + `\nUser: ${userText}`;
    setConversationLog(newLog);
    setTurnCount((t) => t + 1);

    setIsThinking(true);
    const typingId = addMessage({ role: "ai", content: "", isTyping: true });

    try {
      const contextWithFile = uploadedFile
        ? `${newLog}\n[Document content available: ${uploadedFile.content.slice(0, 1000)}]`
        : newLog;

      const shouldForce = false;
      const aiText = shouldForce ? "READY_TO_GENERATE" : await geminiChat(SYSTEM_PROMPT, userText, contextWithFile);

      removeMessage(typingId);
      setIsThinking(false);

      if (aiText.includes("READY_TO_GENERATE")) {
        const cardCountFound = /\b(5|8|10|15|20|25)\b/.test(newLog);
        if (!cardCountFound) {
          addMessage({
            role: "ai",
            content: "Almost there! One last thing — how many cards do you want in your course?",
            options: ["5", "8", "10 ⭐", "15", "20", "25"],
          });
          setConversationLog(newLog + `\nAI: Asked for card count`);
          return;
        }
        addMessage({ role: "ai", content: "Perfect — I have everything I need! Let me build your course now. ✨" });
        setTimeout(() => startGeneration(newLog), 1200);
      } else {
        const cleanText = aiText
          .replace("READY_TO_GENERATE", "")
          .replace(/\*+([^*]+)\*+/g, "$1")
          .trim();

        const isAskingCardCount =
          cleanText.toLowerCase().includes("how many cards") ||
          cleanText.toLowerCase().includes("card count") ||
          cleanText.toLowerCase().includes("number of cards");

        addMessage({
          role: "ai",
          content: cleanText,
          options: isAskingCardCount ? ["5", "8", "10 ⭐", "15", "20", "25"] : undefined,
        });
        setConversationLog(newLog + `\nAI: ${cleanText}`);
      }
    } catch {
      removeMessage(typingId);
      setIsThinking(false);
      addMessage({ role: "ai", content: "Hmm, something went wrong. Let's try again — what skill do you want to teach?" });
    }
  };

  const startGeneration = async (log: string) => {
    setGenerating(true);
    setProgress(0);

    try {
      const user = await getCurrentUser();
      if (!user) { navigate("/auth"); return; }

      setStatusText("Extracting course details...");
      setProgress(8);

      // ── Token check (from naye wale ka logic) ──
     const firstUserMessage = log.split("\nUser:")[1]?.split("\n")[0]?.trim() ?? "";
const extracted = await extractCourseData(
  `${uploadedFile ? `${log}\n[Document: ${uploadedFile.content}]` : log}\n\n[HINT: User's first message was: "${firstUserMessage}" — this is most likely the course topic]`
);

      const courseData: CourseData = {
        skill: extracted.skill || "",
        audience: extracted.audience || "Professionals",
        careerStage: extracted.careerStage || "Mid-career",
        skillLevel: extracted.skillLevel || "Intermediate",
        goal: extracted.goal || "Develop key competencies",
        challenges: extracted.challenges || "Skill gaps",
        context: uploadedFile?.content || extracted.context || "",
        cardCount: extracted.cardCount || 10,
      };

      const estimatedCost = 3000 + courseData.cardCount * 300;
      const { allowed, usage } = await canConsumeTokens(user.$id, estimatedCost);
      if (!allowed) {
        const used = usage.tokensUsed.toLocaleString();
        const limit = usage.tokensLimit === -1 ? "∞" : usage.tokensLimit.toLocaleString();
        setStatusText(`Token limit reached (${used} / ${limit}). Resets ${new Date(usage.resetAt).toLocaleDateString()}.`);
        setGenerating(false);
        return;
      }
      if (!courseData.skill) {
        setGenerating(false);
        addMessage({ role: "ai", content: "Hmm, I couldn't figure out the topic. What is this course about?" });
        return;
      }

      setStatusText("Creating your course...");
      setProgress(15);

      const course = await createCourse({
        userId: user.$id,
        title: courseData.skill,
        description: `A microlearning course about ${courseData.skill} for ${courseData.audience}`,
        topic: courseData.skill,
        audience: courseData.audience,
        theme: "dark",
      });

       const { cards: generatedCards, modules: generatedModules, totalTokens } = await generateFullCourse(

        {
          skill: courseData.skill,
          audience: `${courseData.audience} (${courseData.careerStage}, ${courseData.skillLevel})`,
          goal: courseData.goal,
          challenges: courseData.challenges,
          context: courseData.context,
          cardCount: courseData.cardCount,
        },
        (step, pct) => { setStatusText(step); setProgress(pct); }
      );

      await consumeTokens(user.$id, totalTokens);

      // Save modules first, then remap card moduleIds
      let finalCards = generatedCards;
      if (generatedModules && generatedModules.length > 0) {
        const { saveModules } = await import("@/services/courseService");
        const savedModules = await saveModules(course.id, generatedModules);
        console.log("BLUEPRINT MODULES:", JSON.stringify(generatedModules.map((m:any) => ({id: m.id, title: m.title}))));
console.log("SAVED MODULES:", JSON.stringify(savedModules.map((m:any) => ({id: m.id, title: m.title}))));
console.log("ID MAP will be:", generatedModules.map((m:any, i:number) => `${m.id} → ${savedModules[i]?.id}`));
        
        if (savedModules && savedModules.length > 0) {
          const idMap: Record<string, string> = {};
          generatedModules.forEach((bpMod: any, i: number) => {
            idMap[bpMod.id] = savedModules[i].id;
          });
          finalCards = generatedCards.map((card: any) => ({
            ...card,
            moduleId: card.moduleId ? (idMap[card.moduleId] ?? card.moduleId) : undefined,
          }));
        }
      }

      setStatusText("Saving cards...");
      setProgress(92);
      await saveCards(course.id, finalCards as never);

      // ── Generate & cache assessment questions ──
      setStatusText("🧠 Generating assessment questions...");
      setProgress(96);
      try {
        const { generateAssessmentFromContent } = await import("@/components/Assessment");
        const { saveAssessmentCache } = await import("@/services/courseService");
        const cardSummaries = (generatedCards as any[]).map((card: any) => ({
          type: card.type,
          title: card.title,
          body: card.body,
          question: card.question,
          options: card.options,
          explanation: card.explanation,
        }));
        const assessmentQs = await generateAssessmentFromContent(courseData.skill, cardSummaries);
        await saveAssessmentCache(course.id, assessmentQs, generatedCards.length);
      } catch (e) {
        console.warn("Assessment pre-generation failed (non-fatal):", e);
      }

      setProgress(100);
      setStatusText("Done! Opening your course...");
      setTimeout(() => navigate(`/course/${course.id}/edit`), 800);
    } catch (err) {
      console.error("Generation failed:", err);
      setGenerating(false);
      setStatusText("Something went wrong. Please try again.");
    }
  };

  if (generating) {
    return <GeneratingScreen progress={progress} statusText={statusText} />;
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--bg)", color: "var(--fg)" }}>

      {/* ── Header ── */}
      <header style={{
        display: "flex", alignItems: "center", gap: "12px",
        padding: "16px 24px",
        borderBottom: "1px solid var(--border)",
        flexShrink: 0,
        background: "var(--header-bg)",
        backdropFilter: "blur(12px)",
      }}>
        <div style={{
          width: "36px", height: "36px", borderRadius: "var(--radius-md)",
          background: "color-mix(in srgb, var(--primary) 12%, transparent)",
          border: "1px solid color-mix(in srgb, var(--primary) 22%, transparent)",
          display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        }}>
          <Bot style={{ width: "18px", height: "18px", color: "var(--primary)" }} />
        </div>
        <div>
          <h1 style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "15px", color: "var(--fg)", margin: 0 }}>
            AI Course Builder
          </h1>
         {/* <p style={{ fontSize: "10px", color: "var(--fg-muted)", margin: 0 }}>Powered by Gemini</p> */}
        </div>
        <div style={{
          marginLeft: "auto", display: "flex", alignItems: "center", gap: "6px",
          fontSize: "10px", color: "var(--primary)",
          background: "color-mix(in srgb, var(--primary) 8%, transparent)",
          padding: "4px 10px", borderRadius: "99px",
          border: "1px solid color-mix(in srgb, var(--primary) 20%, transparent)",
        }}>
          <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--primary)", animation: "pulse 2s infinite" }} />
          AI Ready
        </div>
      </header>

      {/* ── Messages ── */}
      <div style={{ flex: 1, overflowY: "auto", padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <Bubble key={msg.id} msg={msg} onOptionClick={handleSend} />
          ))}
        </AnimatePresence>
        <div ref={bottomRef} />
      </div>

      {/* ── Uploaded file badge ── */}
      {uploadedFile && (
        <div style={{ padding: "0 24px 8px" }}>
          <div style={{
            display: "flex", alignItems: "center", gap: "8px",
            background: "var(--glass-bg)", border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)", padding: "8px 12px", fontSize: "12px",
          }}>
            <FileText style={{ width: "14px", height: "14px", color: "var(--primary)", flexShrink: 0 }} />
            <span style={{ color: "var(--fg-muted)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {uploadedFile.name}
            </span>
            <button onClick={() => setUploadedFile(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--fg-muted)", padding: 0, display: "flex" }}>
              <X style={{ width: "12px", height: "12px" }} />
            </button>
          </div>
        </div>
      )}

      {/* ── Input bar ── */}
      <div style={{ padding: "8px 24px 24px", flexShrink: 0 }}>
        <div style={{
          display: "flex", alignItems: "center", gap: "12px",
          background: "var(--glass-bg)", border: "1px solid var(--border-strong)",
          borderRadius: "var(--radius-lg)", padding: "12px 16px",
          boxShadow: "var(--shadow-card)",
        }}>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Upload PDF or text file"
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--fg-muted)", padding: 0, display: "flex", flexShrink: 0, transition: "color 0.15s" }}
            onMouseEnter={e => e.currentTarget.style.color = "var(--primary)"}
            onMouseLeave={e => e.currentTarget.style.color = "var(--fg-muted)"}
          >
            <Paperclip style={{ width: "16px", height: "16px" }} />
          </button>

          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
            placeholder="Type your answer..."
            disabled={isThinking}
            autoFocus
            style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: "var(--fg)", fontSize: "14px", fontFamily: "var(--font-body)" }}
          />

          <motion.button
            whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
            onClick={() => handleSend()}
            disabled={!input.trim() || isThinking}
            style={{
              width: "34px", height: "34px", borderRadius: "var(--radius-sm)",
              background: "var(--primary)", border: "none", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
              flexShrink: 0, opacity: (!input.trim() || isThinking) ? 0.4 : 1,
              transition: "opacity 0.2s",
            }}
          >
            {isThinking
              ? <Loader2 style={{ width: "14px", height: "14px", color: "var(--primary-fg)", animation: "spin 1s linear infinite" }} />
              : <Send style={{ width: "14px", height: "14px", color: "var(--primary-fg)" }} />}
          </motion.button>
        </div>
        <p style={{ fontSize: "10px", color: "var(--fg-subtle)", textAlign: "center", marginTop: "6px" }}>
          Press Enter to send · 📎 Upload a file for context
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.pdf,.md,.doc,.docx"
        style={{ display: "none" }}
        onChange={handleFileUpload}
      />
    </div>
  );
};

export default CourseCreator;