// Core types for Tapsy microlearning platform
import type { SimulationResponse } from "@/services/simulationService";

export interface Course {
  id: string;
  title: string;
  description: string;
  topic: string;
  audience: string;
  cardCount: number;
  learnerCount: number;
  completionRate: number;
  shareId: string;
  createdAt: string;
  status: "draft" | "published";
  theme: string;
  adaptiveMode?: boolean;
  // ── Assessment Cache ──────────────────────────────────────
  assessmentQuestions?: string;    // JSON.stringify(AssessmentQuestion[])
  assessmentCardCount?: number;    // kitne cards the jab questions bane
  assessmentGeneratedAt?: string;  // ISO timestamp
  modules?: CourseModule[];
}

export interface CourseModule {
  id: string;
  title: string;
  objective: string;
  order: number;
}

// Card types
export type InfoCard = {
  type: "info";
  id: string;
  courseId: string;
  order: number;
  title: string;
  body: string;
  emoji?: string;
  moduleId?: string;
};

export type QuizCard = {
  type: "quiz";
  id: string;
  courseId: string;
  order: number;
  question: string;
  options: { text: string; isCorrect: boolean }[];
  explanation: string;
  moduleId?: string;
};

export type PollCard = {
  type: "poll";
  id: string;
  courseId: string;
  order: number;
  question: string;
  options: { text: string; votes: number }[];
  moduleId?: string;
};

export type AudioCard = {
  type: "audio";
  id: string;
  courseId: string;
  order: number;
  title: string;
  description: string;
  audioDuration: number;
  moduleId?: string;
};

export type VideoCard = {
  type: "video";
  id: string;
  courseId: string;
  order: number;
  title: string;
  body?: string;
  description?: string;
  videoUrl?: string;
  moduleId?: string;
};

export type PodcastCard = {
  type: "podcast";
  id: string;
  courseId: string;
  order: number;
  title: string;
  audioFileId: string | null;
  moduleId?: string;
};

export type CourseCard = InfoCard | QuizCard | PollCard | AudioCard | VideoCard | PodcastCard;

// User type
export interface User {
  $id: string;
  name: string;
  email: string;
}

// Token usage
export interface TokenUsage {
  userId: string;
  appSlug: string;
  tokensUsed: number;
  tokensLimit: number;
  tier: string;
  resetAt: string;
  lastUpdatedAt: string;
}

// ── Learner Session (for trackByEmail) ───────────────────────
export interface CardActivity {
  cardId: string;
  cardOrder: number;
  type: string;
  timeSpent?: number;
  answer?: number;
  correct?: boolean;
}

export interface LearnerSessionData {
  courseId: string;
  shareId: string;
  sessionId: string;
  compositeKey: string;
  learnerEmail: string;
  currentCard: number;
  completed: boolean;
  lastViewedAt: string;
  cardActivity: string[];           // JSON.stringify(CardActivity)[]
  preAssessmentScore?: number;
  postAssessmentScore?: number;
  preAssessmentAnswers?: string[];  // preAnswers.map(String)
  preAssessmentQuestions?: string[]; // preQuestions.map(q => JSON.stringify(q))
  completedAt?: string;
  // ── Simulation fields ──────────────────────────────────────
  simulationScore?: number;
  simulationResponses?: string[];   // simulationResponses.map(r => JSON.stringify(r))
}