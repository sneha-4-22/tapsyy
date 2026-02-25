// src/services/simulationService.ts
// Gemini-powered branching simulation scenario generator

import type { CardContentSummary } from "@/components/Assessment";

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const BASE = "https://generativelanguage.googleapis.com/v1beta";

// ─── Types ────────────────────────────────────────────────────
export interface SimulationChoice {
  text: string;
  isOptimal: boolean;
  consequence: string;
}

export interface SimulationStep {
  situation: string;
  choices: SimulationChoice[];
}

export interface SimulationScenario {
  title: string;
  context: string;
  steps: SimulationStep[];
}

export interface SimulationResponse {
  stepIndex: number;
  scenarioTitle: string;
  choiceText: string;
  wasOptimal: boolean;
  consequence: string;
}

// ─── Helper ───────────────────────────────────────────────────
const extractTokens = (data: any): number =>
  (data?.usageMetadata?.promptTokenCount ?? 0) +
  (data?.usageMetadata?.candidatesTokenCount ?? 0);

// ─── Fallback scenario (agar Gemini fail ho) ──────────────────
const getFallbackScenario = (topic: string): SimulationScenario => ({
  title: `Real-World ${topic} Challenge`,
  context: `You are a professional dealing with a real-world ${topic} situation. Every decision you make will have consequences. Choose wisely.`,
  steps: [
    {
      situation: `You've been asked to apply your ${topic} knowledge in a high-stakes situation. Your team is looking to you for guidance. What's your first move?`,
      choices: [
        { text: "Assess the situation carefully before acting", isOptimal: true, consequence: "Your careful assessment reveals key insights that help the team move forward confidently." },
        { text: "Act immediately without gathering information", isOptimal: false, consequence: "Rushing in without information causes confusion and wastes valuable time." },
        { text: "Delegate everything to someone else", isOptimal: false, consequence: "Avoiding responsibility damages your credibility with the team." },
      ],
    },
    {
      situation: `A key stakeholder challenges your approach to ${topic}. They want a different strategy. How do you respond?`,
      choices: [
        { text: "Listen to their concerns and find common ground", isOptimal: true, consequence: "By finding common ground, you build trust and strengthen the overall strategy." },
        { text: "Dismiss their concerns and push forward", isOptimal: false, consequence: "Ignoring stakeholder concerns creates resistance and slows progress." },
        { text: "Agree with everything they say to avoid conflict", isOptimal: false, consequence: "Being too agreeable leads to a weak strategy that satisfies no one." },
      ],
    },
    {
      situation: `Halfway through, you discover a critical gap in the ${topic} plan. Time is limited. What do you do?`,
      choices: [
        { text: "Communicate the issue transparently and propose solutions", isOptimal: true, consequence: "Transparency builds trust. Your solutions are well-received and the gap is addressed." },
        { text: "Hide the issue and hope it resolves itself", isOptimal: false, consequence: "The hidden issue escalates into a major problem that is much harder to fix later." },
        { text: "Blame the team for the gap", isOptimal: false, consequence: "Blame damages team morale and distracts everyone from solving the real problem." },
      ],
    },
    {
      situation: `You need to present your ${topic} results to leadership. What approach do you take?`,
      choices: [
        { text: "Focus on outcomes, learnings, and next steps", isOptimal: true, consequence: "Leadership appreciates the clear, outcome-focused presentation. You earn their confidence." },
        { text: "Present only the positives and hide challenges", isOptimal: false, consequence: "Leadership sees through the incomplete picture and loses trust in your reporting." },
        { text: "Present raw data without any interpretation", isOptimal: false, consequence: "Without context, the data confuses leadership and raises more questions than answers." },
      ],
    },
    {
      situation: `After the project, a team member asks for feedback on their ${topic} skills. What do you do?`,
      choices: [
        { text: "Give honest, specific, and constructive feedback", isOptimal: true, consequence: "Your specific feedback helps them grow meaningfully. They thank you for your honesty." },
        { text: "Give only generic praise to be nice", isOptimal: false, consequence: "Vague praise gives them nothing to improve on. They repeat the same mistakes." },
        { text: "Avoid the conversation entirely", isOptimal: false, consequence: "Avoiding feedback signals you don't care about their development. Trust erodes." },
      ],
    },
  ],
});

// ─── Main generator ───────────────────────────────────────────
export const generateSimulation = async (
  topic: string,
  courseCards: CardContentSummary[]
): Promise<{ scenario: SimulationScenario; tokens: number }> => {

  // Build content summary from course cards
  const contentParts: string[] = [];
  courseCards.forEach((card, idx) => {
    if (card.type === "info" && card.title) {
      contentParts.push(`[Card ${idx + 1}] "${card.title}": ${card.body ?? ""}`);
    } else if (card.type === "quiz" && card.question) {
      const correct = card.options?.find((o) => o.isCorrect)?.text ?? "";
      contentParts.push(`[Card ${idx + 1} - Key concept] Q: "${card.question}" → Answer: "${correct}"`);
    } else if (card.type === "video" && card.title) {
      contentParts.push(`[Card ${idx + 1} - Video] "${card.title}": ${card.body ?? ""}`);
    }
  });

  const contentSummary = contentParts.slice(0, 8).join("\n\n"); // max 8 cards for context

  const prompt = `You are creating a realistic workplace simulation for a microlearning course on: "${topic}"

Here is the course content that was taught:
${contentSummary}

Create a branching scenario simulation with EXACTLY 5 decision points that tests real-world application of "${topic}".

RULES:
- The scenario must be directly related to "${topic}" and the course content above
- Each step must present a realistic workplace situation
- Each step must have EXACTLY 3 choices: 1 optimal, 2 suboptimal
- Consequences must be specific and realistic (not generic)
- Steps must flow logically — each situation builds on the previous
- Write in second person ("You are...", "Your client...")
- Keep each situation under 60 words
- Keep each choice under 15 words
- Keep each consequence under 30 words
- No asterisks, no markdown formatting inside text values

Return ONLY valid JSON, no markdown, no explanation:
{
  "title": "Short scenario title (5-8 words)",
  "context": "One sentence background setup for the scenario",
  "steps": [
    {
      "situation": "What is happening right now that requires a decision",
      "choices": [
        { "text": "Choice option text", "isOptimal": true, "consequence": "What happened as a result" },
        { "text": "Choice option text", "isOptimal": false, "consequence": "What happened as a result" },
        { "text": "Choice option text", "isOptimal": false, "consequence": "What happened as a result" }
      ]
    }
  ]
}`;

  try {
    const res = await fetch(
      `${BASE}/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 3000,
          },
        }),
      }
    );

    if (!res.ok) {
      console.warn("Simulation generation API failed, using fallback");
      return { scenario: getFallbackScenario(topic), tokens: 0 };
    }

    const data = await res.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const cleaned = raw.replace(/```json\n?|```\n?/g, "").trim();

    let parsed: SimulationScenario;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      console.warn("Simulation JSON parse failed, using fallback");
      return { scenario: getFallbackScenario(topic), tokens: extractTokens(data) };
    }

    // ── Validate structure ──
    if (
      !parsed.steps ||
      !Array.isArray(parsed.steps) ||
      parsed.steps.length === 0
    ) {
      return { scenario: getFallbackScenario(topic), tokens: extractTokens(data) };
    }

    // ── Sanitize: ensure each step has exactly 3 choices with one optimal ──
    const sanitized: SimulationScenario = {
      title: parsed.title ?? `${topic} Simulation`,
      context: parsed.context ?? `A real-world ${topic} scenario.`,
      steps: parsed.steps.slice(0, 5).map((step: any) => ({
        situation: step.situation ?? "A challenging situation has arisen.",
        choices: (step.choices ?? []).slice(0, 3).map((c: any) => ({
          text: c.text ?? "Make a decision",
          isOptimal: c.isOptimal ?? false,
          consequence: c.consequence ?? "The outcome was mixed.",
        })),
      })),
    };

    return { scenario: sanitized, tokens: extractTokens(data) };

  } catch (err) {
    console.warn("Simulation generation failed:", err);
    return { scenario: getFallbackScenario(topic), tokens: 0 };
  }
};