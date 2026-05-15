import { cookies, headers } from "next/headers";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

export const SESSION_COOKIE = "planflow_session";

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (!sessionToken) return null;

  const user = await db
    .select()
    .from(users)
    .where(eq(users.id, sessionToken))
    .limit(1);

  if (user.length === 0) return null;

  return {
    id: user[0].id,
    email: user[0].email,
    name: user[0].name,
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("未登录");
  }
  return user;
}

export async function createSession(userId: string) {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const forwardedProto = headerStore.get("x-forwarded-proto");
  const isSecure = forwardedProto ? forwardedProto.includes("https") : process.env.NODE_ENV === "production";

  cookieStore.set(SESSION_COOKIE, userId, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}