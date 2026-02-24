import { Client, Databases, ID, Query } from "appwrite";

const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);

const db = new Databases(client);
const DB_ID = import.meta.env.VITE_APPWRITE_USAGE_DATABASE_ID;

// Collections (match setup-db.mjs)
const COL_TIERS  = "app_tiers";
const COL_ACCESS = "user_app_access";
const COL_USAGE  = "token_usage";

const APP_SLUG = "tapsy";

// ── Types ──────────────────────────────────────────────────────────────────

export interface TokenUsage {
  userId: string;
  appSlug: string;
  tier: string;
  tokensUsed: number;
  tokensLimit: number;  // -1 = unlimited
  resetAt: string;
  lastUpdatedAt: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

const nextMonthlyReset = (): string => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1, 1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

/**
 * Resolve the token limit for a (appSlug, tier) pair from app_tiers.
 * Falls back to 50 000 if the row isn't found (shouldn't happen after seeding).
 */
const getTierLimit = async (appSlug: string, tier: string): Promise<number> => {
  try {
    const res = await db.listDocuments(DB_ID, COL_TIERS, [
      Query.equal("appSlug", appSlug),
      Query.equal("tier", tier),
      Query.limit(1),
    ]);
    if (res.documents.length > 0) return res.documents[0].tokensLimit as number;
  } catch { /* fall through */ }
  return 50_000;
};

/**
 * Get or lazily create the user_app_access row.
 * New users land on the free tier.
 */
const getOrCreateAccess = async (userId: string, appSlug: string): Promise<string> => {
  const res = await db.listDocuments(DB_ID, COL_ACCESS, [
    Query.equal("userId", userId),
    Query.equal("appSlug", appSlug),
    Query.limit(1),
  ]);

  if (res.documents.length > 0) return res.documents[0].tier as string;

  // First visit — grant free tier
  await db.createDocument(DB_ID, COL_ACCESS, ID.unique(), {
    userId,
    appSlug,
    tier: "free",
    active: true,
    grantedAt: new Date().toISOString(),
  });
  return "free";
};

/**
 * Get or lazily create the token_usage row.
 * Auto-resets the counter if resetAt has passed.
 */
const getOrCreateUsageDoc = async (
  userId: string
): Promise<{ docId: string; data: TokenUsage }> => {
  const res = await db.listDocuments(DB_ID, COL_USAGE, [
    Query.equal("userId", userId),
    Query.equal("appSlug", APP_SLUG),
    Query.limit(1),
  ]);

  if (res.documents.length > 0) {
    const doc = res.documents[0];

    // Auto-reset if past resetAt
    if (new Date(doc.resetAt as string) <= new Date()) {
      const updated = await db.updateDocument(DB_ID, COL_USAGE, doc.$id, {
        tokensUsed: 0,
        resetAt: nextMonthlyReset(),
        lastUpdatedAt: new Date().toISOString(),
      });
      return { docId: updated.$id, data: docToUsage(updated) };
    }

    return { docId: doc.$id, data: docToUsage(doc) };
  }

  // First time — resolve tier & limit then create
  const tier  = await getOrCreateAccess(userId, APP_SLUG);
  const limit = await getTierLimit(APP_SLUG, tier);

  const doc = await db.createDocument(DB_ID, COL_USAGE, ID.unique(), {
    userId,
    appSlug: APP_SLUG,
    tier,
    tokensUsed: 0,
    tokensLimit: limit,
    resetAt: nextMonthlyReset(),
    lastUpdatedAt: new Date().toISOString(),
  });

  return { docId: doc.$id, data: docToUsage(doc) };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const docToUsage = (doc: any): TokenUsage => ({
  userId:        doc.userId,
  appSlug:       doc.appSlug,
  tier:          doc.tier,
  tokensUsed:    doc.tokensUsed,
  tokensLimit:   doc.tokensLimit,
  resetAt:       doc.resetAt,
  lastUpdatedAt: doc.lastUpdatedAt,
});

// ── Public API ─────────────────────────────────────────────────────────────

/** Returns true if the user already has an access row for this app */
export const checkUserHasAccess = async (userId: string): Promise<boolean> => {
  const res = await db.listDocuments(DB_ID, COL_ACCESS, [
    Query.equal("userId", userId),
    Query.equal("appSlug", APP_SLUG),
    Query.limit(1),
  ]);
  return res.documents.length > 0;
};

/**
 * Create access + usage rows for a brand-new user with the chosen tier.
 * Call this once after the tier-picker screen.
 */
export const provisionUser = async (userId: string, tier: string): Promise<TokenUsage> => {
  const limit = await getTierLimit(APP_SLUG, tier);

  await db.createDocument(DB_ID, COL_ACCESS, ID.unique(), {
    userId,
    appSlug: APP_SLUG,
    tier,
    active: true,
    grantedAt: new Date().toISOString(),
  });

  const doc = await db.createDocument(DB_ID, COL_USAGE, ID.unique(), {
    userId,
    appSlug: APP_SLUG,
    tier,
    tokensUsed: 0,
    tokensLimit: limit,
    resetAt: nextMonthlyReset(),
    lastUpdatedAt: new Date().toISOString(),
  });

  return docToUsage(doc);
};

/** Get current token usage for a user in this app */
export const getTokenUsage = async (userId: string): Promise<TokenUsage> => {
  const { data } = await getOrCreateUsageDoc(userId);
  return data;
};

/** Check if user has enough tokens before a generation */
export const canConsumeTokens = async (
  userId: string,
  estimated: number
): Promise<{ allowed: boolean; usage: TokenUsage }> => {
  const usage = await getTokenUsage(userId);
  if (usage.tokensLimit === -1) return { allowed: true, usage };
  return { allowed: usage.tokensUsed + estimated <= usage.tokensLimit, usage };
};

/** Deduct tokens after a generation. Safe to call with 0 — no-op. */
export const consumeTokens = async (
  userId: string,
  amount: number
): Promise<TokenUsage> => {
  if (amount <= 0) return getTokenUsage(userId);

  const { docId, data } = await getOrCreateUsageDoc(userId);

  const newUsed =
    data.tokensLimit === -1
      ? data.tokensUsed + amount
      : Math.min(data.tokensUsed + amount, data.tokensLimit);

  const updated = await db.updateDocument(DB_ID, COL_USAGE, docId, {
    tokensUsed: newUsed,
    lastUpdatedAt: new Date().toISOString(),
  });

  return docToUsage(updated);
};

/**
 * Upgrade/downgrade a user's tier.
 * Updates both user_app_access and syncs the cached tokensLimit in token_usage.
 */
export const setUserTier = async (
  userId: string,
  newTier: string
): Promise<TokenUsage> => {
  const limit = await getTierLimit(APP_SLUG, newTier);

  // Update access row
  const accessRes = await db.listDocuments(DB_ID, COL_ACCESS, [
    Query.equal("userId", userId),
    Query.equal("appSlug", APP_SLUG),
    Query.limit(1),
  ]);
  if (accessRes.documents.length > 0) {
    await db.updateDocument(DB_ID, COL_ACCESS, accessRes.documents[0].$id, {
      tier: newTier,
    });
  }

  // Sync usage doc
  const usageRes = await db.listDocuments(DB_ID, COL_USAGE, [
    Query.equal("userId", userId),
    Query.equal("appSlug", APP_SLUG),
    Query.limit(1),
  ]);
  if (usageRes.documents.length > 0) {
    const updated = await db.updateDocument(DB_ID, COL_USAGE, usageRes.documents[0].$id, {
      tier: newTier,
      tokensLimit: limit,
      lastUpdatedAt: new Date().toISOString(),
    });
    return docToUsage(updated);
  }

  return getTokenUsage(userId);
};
