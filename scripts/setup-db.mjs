/**
 * setup-db.mjs
 *
 * Creates the multi-app usage tracking schema in Appwrite.
 * Run once (or re-run safely — it skips existing collections).
 *
 * Usage:
 *   node scripts/setup-db.mjs
 *
 * Env vars required (copy from your .env):
 *   APPWRITE_ENDPOINT       e.g. https://cloud.appwrite.io/v1
 *   APPWRITE_PROJECT_ID
 *   APPWRITE_API_KEY        Server key with databases.write scope
 *   APPWRITE_DATABASE_ID
 */

import { Client, Databases, Permission, Role } from "node-appwrite";
import * as dotenv from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../.env") });

// ── Bootstrap ──────────────────────────────────────────────────────────────
const client = new Client()
  .setEndpoint(process.env.APPWRITE_ENDPOINT)
  .setProject(process.env.APPWRITE_PROJECT_ID)
  .setKey(process.env.APPWRITE_API_KEY);

const db = new Databases(client);
const DB_ID = process.env.APPWRITE_DATABASE_ID;

// ── Helpers ────────────────────────────────────────────────────────────────
const serverPerms = [
  Permission.read(Role.any()),
  Permission.create(Role.users()),
  Permission.update(Role.users()),
  Permission.delete(Role.users()),
];

async function ensureCollection(collectionId, name, permissions = serverPerms) {
  try {
    const existing = await db.getCollection(DB_ID, collectionId);
    console.log(`  ✓ Collection already exists: ${collectionId}`);
    return existing;
  } catch (e) {
    if (e.code === 404 || e.message?.includes("not found")) {
      try {
        const col = await db.createCollection(DB_ID, collectionId, name, permissions);
        console.log(`  + Created collection: ${collectionId}`);
        return col;
      } catch (createErr) {
        if (createErr.code === 409 || createErr.message?.includes("already exists")) {
          console.log(`  ✓ Collection already exists (detected during create): ${collectionId}`);
          return await db.getCollection(DB_ID, collectionId);
        }
        throw createErr;
      }
    }
    throw e;
  }
}

async function ensureAttr(fn, collectionId, key, label = "") {
  try {
    await fn();
    console.log(`    + attr: ${key}${label ? " (" + label + ")" : ""}`);
  } catch (e) {
    if (e?.code === 409 || e?.message?.includes("already exists")) {
      console.log(`    ✓ attr exists: ${key}`);
    } else {
      throw e;
    }
  }
}

// ── Collection definitions ─────────────────────────────────────────────────

/**
 * APPS
 * Registry of every app that plugs into this usage-tracking DB.
 * One row per product (tapsy, app2, …).
 */
async function createApps() {
  console.log("\n[1/4] apps");
  await ensureCollection("apps", "Apps");

  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "apps", "slug", 64, true),
    "apps", "slug", "unique identifier e.g. 'tapsy'"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "apps", "name", 128, true),
    "apps", "name", "display name"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "apps", "description", 512, false, ""),
    "apps", "description"
  );
  await ensureAttr(
    () => db.createBooleanAttribute(DB_ID, "apps", "active", false, true),
    "apps", "active", "soft-disable an app"
  );
  await ensureAttr(
    () => db.createDatetimeAttribute(DB_ID, "apps", "createdAt", true),
    "apps", "createdAt"
  );

  // Index for fast lookup by slug
  try {
    await db.createIndex(DB_ID, "apps", "idx_slug", "unique", ["slug"]);
    console.log("    + index: idx_slug");
  } catch { console.log("    ✓ index exists: idx_slug"); }
}

/**
 * APP_TIERS
 * Defines every tier for every app and its token allowance.
 * Tier limits are stored here — not hardcoded in the app.
 *
 * Examples rows:
 *   appId=tapsy, tier=free,      tokensLimit=50000,  resetPeriod=monthly
 *   appId=tapsy, tier=pro,       tokensLimit=500000, resetPeriod=monthly
 *   appId=tapsy, tier=unlimited, tokensLimit=-1,     resetPeriod=monthly
 */
async function createAppTiers() {
  console.log("\n[2/4] app_tiers");
  await ensureCollection("app_tiers", "App Tiers");

  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "app_tiers", "appSlug", 64, true),
    "app_tiers", "appSlug", "FK → apps.slug"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "app_tiers", "tier", 64, true),
    "app_tiers", "tier", "e.g. free | pro | unlimited"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "app_tiers", "label", 128, false, ""),
    "app_tiers", "label", "human-readable e.g. 'Pro Plan'"
  );
  // -1 = unlimited; optional so a default can be set
  await ensureAttr(
    () => db.createIntegerAttribute(DB_ID, "app_tiers", "tokensLimit", false, -1, 999_000_000, 50000),
    "app_tiers", "tokensLimit", "-1 = unlimited"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "app_tiers", "resetPeriod", 32, false, "monthly"),
    "app_tiers", "resetPeriod", "monthly | weekly | never"
  );
  // Extra feature flags / metadata per tier (stored as JSON string)
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "app_tiers", "features", 4096, false, "{}"),
    "app_tiers", "features", "JSON blob of feature flags"
  );
  await ensureAttr(
    () => db.createBooleanAttribute(DB_ID, "app_tiers", "active", false, true),  // optional, default true
    "app_tiers", "active"
  );
  await ensureAttr(
    () => db.createDatetimeAttribute(DB_ID, "app_tiers", "createdAt", true),
    "app_tiers", "createdAt"
  );

  try {
    await db.createIndex(DB_ID, "app_tiers", "idx_app_tier", "unique", ["appSlug", "tier"]);
    console.log("    + index: idx_app_tier");
  } catch { console.log("    ✓ index exists: idx_app_tier"); }

  try {
    await db.createIndex(DB_ID, "app_tiers", "idx_app_slug", "key", ["appSlug"]);
    console.log("    + index: idx_app_slug");
  } catch { console.log("    ✓ index exists: idx_app_slug"); }
}

/**
 * USER_APP_ACCESS
 * Maps users → apps → tier.
 * One row per (userId, appSlug) pair.
 * This is the source of truth for "does user X have access to app Y, and at what tier?"
 */
async function createUserAppAccess() {
  console.log("\n[3/4] user_app_access");
  await ensureCollection("user_app_access", "User App Access");

  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "user_app_access", "userId", 128, true),
    "user_app_access", "userId", "Appwrite account $id"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "user_app_access", "appSlug", 64, true),
    "user_app_access", "appSlug", "FK → apps.slug"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "user_app_access", "tier", 64, true),
    "user_app_access", "tier", "FK → app_tiers.tier for this app"
  );
  await ensureAttr(
    () => db.createBooleanAttribute(DB_ID, "user_app_access", "active", false, true),
    "user_app_access", "active", "revoke access without deleting the row"
  );
  await ensureAttr(
    () => db.createDatetimeAttribute(DB_ID, "user_app_access", "grantedAt", true),
    "user_app_access", "grantedAt"
  );
  await ensureAttr(
    () => db.createDatetimeAttribute(DB_ID, "user_app_access", "expiresAt", false),
    "user_app_access", "expiresAt", "null = never expires"
  );
  // Optional: note for admins (e.g. "gifted 3-month pro")
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "user_app_access", "note", 512, false, ""),
    "user_app_access", "note"
  );

  try {
    await db.createIndex(DB_ID, "user_app_access", "idx_user_app", "unique", ["userId", "appSlug"]);
    console.log("    + index: idx_user_app");
  } catch { console.log("    ✓ index exists: idx_user_app"); }

  try {
    await db.createIndex(DB_ID, "user_app_access", "idx_user_id", "key", ["userId"]);
    console.log("    + index: idx_user_id");
  } catch { console.log("    ✓ index exists: idx_user_id"); }

  try {
    await db.createIndex(DB_ID, "user_app_access", "idx_app_slug", "key", ["appSlug"]);
    console.log("    + index: idx_app_slug");
  } catch { console.log("    ✓ index exists: idx_app_slug"); }
}

/**
 * TOKEN_USAGE
 * Actual rolling usage counters.
 * One row per (userId, appSlug) — auto-reset when resetAt is passed.
 *
 * Replaces the old `user_tokens` collection.
 * The limit comes from app_tiers, not stored here — but we cache
 * tokensLimit here to avoid a join on every request.
 */
async function createTokenUsage() {
  console.log("\n[4/4] token_usage");
  await ensureCollection("token_usage", "Token Usage");

  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "token_usage", "userId", 128, true),
    "token_usage", "userId"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "token_usage", "appSlug", 64, true),
    "token_usage", "appSlug"
  );
  await ensureAttr(
    () => db.createStringAttribute(DB_ID, "token_usage", "tier", 64, true),
    "token_usage", "tier", "denormalised for quick reads"
  );
  await ensureAttr(
    () => db.createIntegerAttribute(DB_ID, "token_usage", "tokensUsed", false, 0, 999_000_000, 0),
    "token_usage", "tokensUsed"
  );
  // Cached from app_tiers — optional so default (-1) is valid
  await ensureAttr(
    () => db.createIntegerAttribute(DB_ID, "token_usage", "tokensLimit", false, -1, 999_000_000, 50000),
    "token_usage", "tokensLimit", "-1 = unlimited"
  );
  await ensureAttr(
    () => db.createDatetimeAttribute(DB_ID, "token_usage", "resetAt", true),
    "token_usage", "resetAt", "when to zero out tokensUsed"
  );
  await ensureAttr(
    () => db.createDatetimeAttribute(DB_ID, "token_usage", "lastUpdatedAt", true),
    "token_usage", "lastUpdatedAt"
  );

  try {
    await db.createIndex(DB_ID, "token_usage", "idx_user_app_usage", "unique", ["userId", "appSlug"]);
    console.log("    + index: idx_user_app_usage");
  } catch { console.log("    ✓ index exists: idx_user_app_usage"); }

  try {
    await db.createIndex(DB_ID, "token_usage", "idx_user_usage", "key", ["userId"]);
    console.log("    + index: idx_user_usage");
  } catch { console.log("    ✓ index exists: idx_user_usage"); }

  try {
    await db.createIndex(DB_ID, "token_usage", "idx_app_slug", "key", ["appSlug"]);
    console.log("    + index: idx_app_slug");
  } catch { console.log("    ✓ index exists: idx_app_slug"); }
}

// ── Seed initial data ──────────────────────────────────────────────────────

async function seedAppsAndTiers() {
  console.log("\n[seed] apps + app_tiers for tapsy");

  // Seed apps
  const { documents: existingApps } = await db.listDocuments(DB_ID, "apps");
  const tapsyExists = existingApps.some((d) => d.slug === "tapsy");

  if (!tapsyExists) {
    await db.createDocument(DB_ID, "apps", "tapsy", {
      slug: "tapsy",
      name: "Tapsy",
      description: "AI-powered microlearning course creator",
      active: true,
      createdAt: new Date().toISOString(),
    });
    console.log("  + seeded app: tapsy");
  } else {
    console.log("  ✓ app already seeded: tapsy");
  }

  // Seed tiers
  const tiers = [
    { id: "tapsy_free", tier: "free", label: "Free", tokensLimit: 50_000, features: JSON.stringify({ maxCourses: 5 }) },
    { id: "tapsy_pro", tier: "pro", label: "Pro", tokensLimit: 500_000, features: JSON.stringify({ maxCourses: -1 }) },
    { id: "tapsy_unlimited", tier: "unlimited", label: "Unlimited", tokensLimit: -1, features: JSON.stringify({ maxCourses: -1 }) },
  ];

  const { documents: existingTiers } = await db.listDocuments(DB_ID, "app_tiers");
  const existingSlugs = new Set(existingTiers.map((d) => `${d.appSlug}:${d.tier}`));

  for (const t of tiers) {
    if (existingSlugs.has(`tapsy:${t.tier}`)) {
      console.log(`  ✓ tier already seeded: tapsy/${t.tier}`);
      continue;
    }
    await db.createDocument(DB_ID, "app_tiers", t.id, {
      appSlug: "tapsy",
      tier: t.tier,
      label: t.label,
      tokensLimit: t.tokensLimit,
      resetPeriod: "monthly",
      features: t.features,
      active: true,
      createdAt: new Date().toISOString(),
    });
    console.log(`  + seeded tier: tapsy/${t.tier} (limit: ${t.tokensLimit === -1 ? "unlimited" : t.tokensLimit.toLocaleString()})`);
  }
}

// ── Main ───────────────────────────────────────────────────────────────────
async function main() {
  console.log("=== Tapsy DB Setup ===");
  console.log(`DB: ${DB_ID}`);

  await createApps();
  await createAppTiers();
  await createUserAppAccess();
  await createTokenUsage();
  await seedAppsAndTiers();

  console.log("\n✅ Done. Collections are ready.");
  console.log("\nNext steps:");
  console.log("  1. Update tokenService.ts to point at token_usage + user_app_access");
  console.log("  2. Remove or migrate the old user_tokens collection");
}

main().catch((e) => {
  console.error("\n❌ Setup failed:", e.message ?? e);
  process.exit(1);
});
