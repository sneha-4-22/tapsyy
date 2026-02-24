import { Client, Account, ID } from "appwrite";

const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);

const account = new Account(client);

// ─── Sign Up ──────────────────────────────────────────────
export const signUp = async (email: string, password: string, name?: string) => {
  // If session already active, delete it first
  try {
    await account.deleteSession("current");
  } catch {
    // No active session, that's fine
  }
  await account.create(ID.unique(), email, password, name);
  const session = await account.createEmailPasswordSession(email, password);
  return session;
};

// ─── Sign In ──────────────────────────────────────────────
export const signIn = async (email: string, password: string) => {
  // If session already active, just return existing user
  try {
    const existing = await account.get();
    if (existing) return existing;
  } catch {
    // No active session, proceed with login
  }
  const session = await account.createEmailPasswordSession(email, password);
  return session;
};

// ─── Sign Out ─────────────────────────────────────────────
export const signOut = async () => {
  try {
    await account.deleteSession("current");
  } catch {
    // Session already gone
  }
  return true;
};

// ─── Get Current User ─────────────────────────────────────
export const getCurrentUser = async () => {
  try {
    const user = await account.get();
    return user;
  } catch {
    return null;
  }
};