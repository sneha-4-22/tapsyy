import { Client, Databases, ID, Query } from "appwrite";
import type { Course, CourseCard } from "@/types";

import type { SimulationResponse } from "@/services/simulationService";

const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);

const db = new Databases(client);

const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const COURSES_COL = "courses";
const CARDS_COL = "cards";
const SESSIONS_COL = "learner_sessions";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toCourse = (doc: any): Course => ({
  id: doc.$id,
  title: doc.title,
  description: doc.description,
  topic: doc.topic,
  audience: doc.audience,
  cardCount: doc.cardCount,
  learnerCount: doc.learnerCount,
  completionRate: doc.completionRate,
  shareId: doc.shareId,
  createdAt: doc.$createdAt,
  status: doc.status,
  theme: doc.theme,
  adaptiveMode: doc.adaptiveMode !== undefined ? doc.adaptiveMode : true,
  assessmentQuestions: doc.assessmentQuestions ?? undefined,
  assessmentCardCount: doc.assessmentCardCount ?? undefined,
  assessmentGeneratedAt: doc.assessmentGeneratedAt ?? undefined,
  modules: [],
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toCard = (doc: any): CourseCard => {
  const base = { id: doc.$id, courseId: doc.courseId, order: doc.order, moduleId: doc.moduleId ?? undefined };
  const options = doc.options ? JSON.parse(doc.options) : [];

  const reconstructedImageUrl = doc.imageFileId
    ? `${import.meta.env.VITE_APPWRITE_ENDPOINT}/storage/buckets/${import.meta.env.VITE_APPWRITE_AUDIO_BUCKET_ID}/files/${doc.imageFileId}/view?project=${import.meta.env.VITE_APPWRITE_PROJECT_ID}`
    : doc.imageUrl ?? undefined;

  const imageFields = {
    ...(reconstructedImageUrl ? { imageUrl: reconstructedImageUrl } : {}),
    ...(doc.imageFileId ? { imageFileId: doc.imageFileId } : {}),
  };

  if (doc.type === "info")
    return { ...base, type: "info", title: doc.title, body: doc.body, emoji: doc.emoji, ...imageFields };
  if (doc.type === "quiz")
    return { ...base, type: "quiz", question: doc.question, options, explanation: doc.explanation };
  if (doc.type === "poll")
    return { ...base, type: "poll", question: doc.question, options };
  if (doc.type === "audio")
    return { ...base, type: "audio", title: doc.title, description: doc.body, audioDuration: doc.audioDuration ?? 0 };
  if (doc.type === "podcast")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { ...base, type: "podcast", title: doc.title, audioFileId: doc.audioFileId ?? null, linkUrl: doc.videoUrl ?? null } as any;
  if (doc.type === "video")
    return { ...base, type: "video", title: doc.title, body: doc.body ?? "", description: doc.body ?? "", videoUrl: doc.videoUrl ?? "", ...imageFields };

  return { ...base, type: "info", title: doc.title ?? "Untitled", body: doc.body ?? "", emoji: "", ...imageFields };
};

export const getCourses = async (userId: string): Promise<Course[]> => {
  const res = await db.listDocuments(DB_ID, COURSES_COL, [
    Query.equal("userId", userId),
    Query.orderDesc("$createdAt"),
  ]);
  return res.documents.map(toCourse);
};

export const getCourse = async (courseId: string): Promise<Course | undefined> => {
  try {
    const doc = await db.getDocument(DB_ID, COURSES_COL, courseId);
    return toCourse(doc);
  } catch { return undefined; }
};

export const getCourseByShareId = async (shareId: string): Promise<Course | undefined> => {
  const res = await db.listDocuments(DB_ID, COURSES_COL, [Query.equal("shareId", shareId)]);
  return res.documents.length > 0 ? toCourse(res.documents[0]) : undefined;
};

export const getCourseCards = async (courseId: string): Promise<CourseCard[]> => {
  const res = await db.listDocuments(DB_ID, CARDS_COL, [
    Query.equal("courseId", courseId),
    Query.orderAsc("order"),
    Query.limit(500),
  ]);
  return res.documents.map(toCard);
};

export const createCourse = async (data: Partial<Course> & { userId: string }): Promise<Course> => {
  const shareId = `${(data.title ?? "course").toLowerCase().replace(/\s+/g, "-").slice(0, 20)}-${ID.unique().slice(0, 6)}`;
  const doc = await db.createDocument(DB_ID, COURSES_COL, ID.unique(), {
    userId: data.userId,
    title: data.title ?? "Untitled Course",
    description: data.description ?? "",
    topic: data.topic ?? "",
    audience: data.audience ?? "",
    cardCount: 0,
    learnerCount: 0,
    completionRate: 0,
    shareId,
    status: "draft",
    theme: data.theme ?? "dark",
    adaptiveMode: true,
  });
  return toCourse(doc);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const saveCards = async (
  courseId: string,
  cards: Omit<CourseCard, "id" | "courseId">[]
): Promise<void> => {
  await Promise.all(
    cards.map((card, idx) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const payload: any = { courseId, type: card.type, order: idx + 1 };
      if ("title" in card) payload.title = card.title;
      if ("body" in card) payload.body = card.body;
      if ("emoji" in card) payload.emoji = card.emoji;
      if ("question" in card) payload.question = card.question;
      if ("options" in card) payload.options = JSON.stringify(card.options);
      if ("explanation" in card) payload.explanation = card.explanation;
      if ("audioDuration" in card) payload.audioDuration = card.audioDuration;
      if ("description" in card) payload.body = card.description;
      if ("videoUrl" in card) payload.videoUrl = card.videoUrl;
      if ("audioFileId" in card && card.audioFileId) payload.audioFileId = card.audioFileId;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const c = card as any;
      if (c.imageUrl) payload.imageUrl = c.imageUrl.substring(0, 255);
      if (c.imageFileId) payload.imageFileId = c.imageFileId;
      if (c.moduleId) payload.moduleId = c.moduleId;
      return db.createDocument(DB_ID, CARDS_COL, ID.unique(), payload);
    })
  );
  await db.updateDocument(DB_ID, COURSES_COL, courseId, {
    cardCount: cards.length,
    status: "published",
    assessmentQuestions: null,
    assessmentCardCount: null,
    assessmentGeneratedAt: null,
  });
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const updateCard = async (cardId: string, data: Partial<any>): Promise<void> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const payload: any = { ...data };
  if (data.options) payload.options = JSON.stringify(data.options);
  if (payload.imageUrl) payload.imageUrl = payload.imageUrl.substring(0, 255);
  await db.updateDocument(DB_ID, CARDS_COL, cardId, payload);
};

export const deleteCard = async (cardId: string): Promise<boolean> => {
  await db.deleteDocument(DB_ID, CARDS_COL, cardId);
  return true;
};

export const deleteCourse = async (courseId: string): Promise<boolean> => {
  const cards = await getCourseCards(courseId);
  await Promise.all(cards.map((card) => db.deleteDocument(DB_ID, CARDS_COL, card.id)));
  await db.deleteDocument(DB_ID, COURSES_COL, courseId);
  return true;
};

export const reorderCards = async (cards: { id: string; order: number }[]): Promise<void> => {
  await Promise.all(
    cards.map(({ id, order }) => db.updateDocument(DB_ID, CARDS_COL, id, { order }))
  );
};

export const updateCourseAdaptiveMode = async (
  courseId: string,
  adaptiveMode: boolean
): Promise<void> => {
  await db.updateDocument(DB_ID, COURSES_COL, courseId, { adaptiveMode });
};
export const getAssessmentCache = async (
  courseId: string,
  currentCardCount: number
): Promise<import("@/components/Assessment").AssessmentQuestion[] | null> => {
  try {
    const doc = await db.getDocument(DB_ID, COURSES_COL, courseId);

    const cachedCount = doc.assessmentCardCount;
    const cachedQuestions = doc.assessmentQuestions;
    if (
      cachedQuestions &&
      cachedCount !== undefined &&
      cachedCount === currentCardCount
    ) {
      return JSON.parse(cachedQuestions);
    }
    return null;
  } catch {
    return null;
  }
};

export const saveAssessmentCache = async (
  courseId: string,
  questions: import("@/components/Assessment").AssessmentQuestion[],
  cardCount: number
): Promise<void> => {
  try {
    await db.updateDocument(DB_ID, COURSES_COL, courseId, {
      assessmentQuestions: JSON.stringify(questions),
      assessmentCardCount: cardCount,
      assessmentGeneratedAt: new Date().toISOString(),
    });
  } catch (e) {
    console.warn("Assessment cache save failed (non-fatal):", e);
  }
};


export const trackLearnerSession = async (
  courseId: string,
  shareId: string,
  sessionId: string,
  currentCard: number,
  completed: boolean
): Promise<string> => {
  try {
    const existing = await db.listDocuments(DB_ID, SESSIONS_COL, [
      Query.equal("sessionId", sessionId),
      Query.equal("courseId", courseId),
      Query.limit(1),
    ]);
    const sessionData = {
      courseId, shareId, sessionId, currentCard, completed,
      lastViewedAt: new Date().toISOString(),
      ...(completed && { completedAt: new Date().toISOString() }),
    };
    if (existing.documents.length > 0) {
      await db.updateDocument(DB_ID, SESSIONS_COL, existing.documents[0].$id, sessionData);
      return existing.documents[0].$id;
    } else {
      const doc = await db.createDocument(DB_ID, SESSIONS_COL, ID.unique(), sessionData);
      return doc.$id;
    }
  } catch (error) {
    console.error("Failed to track session:", error);
    throw error;
  }
};

export const getCourseAnalytics = async (courseId: string) => {
  try {
    const sessions = await db.listDocuments(DB_ID, SESSIONS_COL, [
      Query.equal("courseId", courseId),
      Query.limit(5000),
    ]);
    const uniqueSessions = new Set(sessions.documents.map((s) => s.sessionId));
    const totalLearners = uniqueSessions.size;
    const completedSessions = sessions.documents.filter((s) => s.completed === true);
    const completionRate = totalLearners > 0
      ? Math.round((completedSessions.length / totalLearners) * 100)
      : 0;
    return { totalLearners, completedCount: completedSessions.length, completionRate, sessions: sessions.documents };
  } catch (error) {
    console.error("Failed to get analytics:", error);
    return { totalLearners: 0, completedCount: 0, completionRate: 0, sessions: [] };
  }
};

export const updateCourseAnalytics = async (courseId: string): Promise<void> => {
  try {
    const analytics = await getCourseAnalytics(courseId);
    await db.updateDocument(DB_ID, COURSES_COL, courseId, {
      learnerCount: analytics.totalLearners,
      completionRate: analytics.completionRate,
    });
  } catch (error) {
    console.error("Failed to update course analytics:", error);
  }
};

export const getAllCoursesAnalytics = async (userId: string) => {
  try {
    const courses = await getCourses(userId);
    const analyticsPromises = courses.map(async (course) => {
      const analytics = await getCourseAnalytics(course.id);
      return { courseId: course.id, courseTitle: course.title, ...analytics };
    });
    return await Promise.all(analyticsPromises);
  } catch (error) {
    console.error("Failed to get all courses analytics:", error);
    return [];
  }
};
export const saveSimulationScenario = async (courseId: string, scenario: object): Promise<void> => {
  try {
    await db.updateDocument(DB_ID, COURSES_COL, courseId, {
      simulationScenario: JSON.stringify(scenario),
    });
  } catch (e) {
    console.warn("Simulation scenario save failed:", e);
  }
};

export const getSimulationScenario = async (courseId: string): Promise<object | null> => {
  try {
    const doc = await db.getDocument(DB_ID, COURSES_COL, courseId);
    if (!doc.simulationScenario) return null;
    return JSON.parse(doc.simulationScenario);
  } catch {
    return null;
  }
};

export const saveAdaptiveCards = async (
  compositeKey: string,
  cards: import("@/types").CourseCard[]
): Promise<void> => {
  try {
    const existing = await db.listDocuments(DB_ID, SESSIONS_COL, [
      Query.equal("compositeKey", compositeKey),
      Query.limit(1),
    ]);
    if (existing.documents.length > 0) {
      await db.updateDocument(DB_ID, SESSIONS_COL, existing.documents[0].$id, {
        adaptiveCards: cards.map((c) => JSON.stringify(c)),
      });
    }
  } catch (e) {
    console.warn("saveAdaptiveCards failed (non-fatal):", e);
  }
};

export const saveModules = async (
  courseId: string,
  modules: import("@/types").CourseModule[]
): Promise<import("@/types").CourseModule[]> => {
  try {
    const existing = await db.listDocuments(DB_ID, "modules", [
      Query.equal("courseId", courseId),
      Query.limit(100),
    ]);
    await Promise.all(
      existing.documents.map((doc) => db.deleteDocument(DB_ID, "modules", doc.$id))
    );
    const created: any[] = [];
    for (const m of modules) {
      const doc = await db.createDocument(DB_ID, "modules", ID.unique(), {
        courseId,
        title: m.title,
        objective: m.objective ?? "",
        order: m.order,
      });
      created.push(doc);
    }
    return created.map((doc: any) => ({
      id: doc.$id,
      title: doc.title,
      objective: doc.objective ?? "",
      order: doc.order,
    }));
  } catch (e) {
    console.warn("saveModules failed:", e);
    return [];
  }
};

export const getModules = async (
  courseId: string
): Promise<import("@/types").CourseModule[]> => {
  try {
    const res = await db.listDocuments(DB_ID, "modules", [
      Query.equal("courseId", courseId),
      Query.orderAsc("order"),
    ]);
    return res.documents.map((doc: any) => ({
      id: doc.$id,
      title: doc.title,
      objective: doc.objective ?? "",
      order: doc.order,
    }));
  } catch {
    return [];
  }
};

export const loadAdaptiveCards = async (
  compositeKey: string
): Promise<import("@/types").CourseCard[] | null> => {
  try {
    const existing = await db.listDocuments(DB_ID, SESSIONS_COL, [
      Query.equal("compositeKey", compositeKey),
      Query.limit(1),
    ]);
    if (existing.documents.length > 0) {
      const doc = existing.documents[0];
      if (doc.adaptiveCards && doc.adaptiveCards.length > 0) {
        return doc.adaptiveCards.map((s: string) => JSON.parse(s));
      }
    }
    return null;
  } catch {
    return null;
  }
};

export const createModule = async (
  courseId: string,
  title: string,
  order: number
): Promise<import("@/types").CourseModule> => {
  const doc = await db.createDocument(DB_ID, "modules", ID.unique(), {
    courseId,
    title,
    objective: "",
    order,
  });
  return { id: doc.$id, title: doc.title, objective: doc.objective ?? "", order: doc.order };
};

export const updateModule = async (moduleId: string, title: string): Promise<void> => {
  await db.updateDocument(DB_ID, "modules", moduleId, { title });
};

export const unassignCardsFromModule = async (courseId: string, moduleId: string): Promise<void> => {
  const res = await db.listDocuments(DB_ID, CARDS_COL, [
    Query.equal("courseId", courseId),
    Query.equal("moduleId", moduleId),
    Query.limit(500),
  ]);
  await Promise.all(
    res.documents.map((doc) => db.updateDocument(DB_ID, CARDS_COL, doc.$id, { moduleId: null }))
  );
};

export const deleteModule = async (courseId: string, moduleId: string): Promise<void> => {
  await unassignCardsFromModule(courseId, moduleId);
  await db.deleteDocument(DB_ID, "modules", moduleId);
};