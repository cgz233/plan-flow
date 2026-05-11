"use server";

import { db } from "@/db";
import { users, verificationCodes } from "@/db/schema";
import { eq, and, gt } from "drizzle-orm";
import { generateId } from "@/lib/utils";
import { createSession, destroySession } from "@/lib/auth";
import { sendVerificationCode, sendPasswordResetCodeEmail } from "@/lib/email";
import { z } from "zod";
import bcrypt from "bcryptjs";

const VERIFICATION_PURPOSE_REGISTER = "register";
const VERIFICATION_PURPOSE_RESET = "reset_password";

const registerSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  password: z.string().min(6, "密码至少6位"),
  name: z.string().min(1, "请输入昵称").max(50),
  code: z.string().length(6, "验证码为6位数字"),
});

const loginSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  password: z.string().min(1, "请输入密码"),
});

const sendCodeSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
});

const resetPasswordSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  code: z.string().length(6, "验证码为6位数字"),
  newPassword: z.string().min(6, "新密码至少6位"),
  confirmPassword: z.string().min(6, "请再次输入新密码"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "两次输入的新密码不一致",
  path: ["confirmPassword"],
});

export async function sendCode(formData: FormData) {
  const rawData = {
    email: formData.get("email") as string,
  };

  const validated = sendCodeSchema.parse(rawData);

  // Rate limit: check if a code was sent in the last 60 seconds
  const recentCode = await db
    .select()
    .from(verificationCodes)
    .where(
      and(
        eq(verificationCodes.email, validated.email),
        eq(verificationCodes.purpose, VERIFICATION_PURPOSE_REGISTER),
        gt(verificationCodes.createdAt, new Date(Date.now() - 60 * 1000))
      )
    )
    .limit(1);

  if (recentCode.length > 0) {
    return { success: false, error: "请等待60秒后再次发送" };
  }

  // Generate 6-digit code
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

  await db.insert(verificationCodes).values({
    id: generateId(),
    email: validated.email,
    purpose: VERIFICATION_PURPOSE_REGISTER,
    code,
    expiresAt,
  });

  const sent = await sendVerificationCode(validated.email, code);
  if (!sent) {
    await db
      .delete(verificationCodes)
      .where(
        and(
          eq(verificationCodes.email, validated.email),
          eq(verificationCodes.purpose, VERIFICATION_PURPOSE_REGISTER),
          eq(verificationCodes.code, code)
        )
      );
    return { success: false, error: "发送验证码失败，请稍后重试" };
  }

  return { success: true };
}

export async function sendPasswordResetCode(formData: FormData) {
  const rawData = {
    email: formData.get("email") as string,
  };

  const validated = sendCodeSchema.parse(rawData);

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, validated.email))
    .limit(1);

  if (!user) {
    return { success: true };
  }

  const recentCode = await db
    .select()
    .from(verificationCodes)
    .where(
      and(
        eq(verificationCodes.email, validated.email),
        eq(verificationCodes.purpose, VERIFICATION_PURPOSE_RESET),
        gt(verificationCodes.createdAt, new Date(Date.now() - 60 * 1000))
      )
    )
    .limit(1);

  if (recentCode.length > 0) {
    return { success: true };
  }

  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await db.insert(verificationCodes).values({
    id: generateId(),
    email: validated.email,
    purpose: VERIFICATION_PURPOSE_RESET,
    code,
    expiresAt,
  });

  const sent = await sendPasswordResetCodeEmail(validated.email, code);
  if (!sent) {
    await db
      .delete(verificationCodes)
      .where(
        and(
          eq(verificationCodes.email, validated.email),
          eq(verificationCodes.purpose, VERIFICATION_PURPOSE_RESET),
          eq(verificationCodes.code, code)
        )
      );
    return { success: false, error: "发送验证码失败，请稍后重试" };
  }

  return { success: true };
}

export async function register(formData: FormData) {
  const rawData = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
    name: formData.get("name") as string,
    code: formData.get("code") as string,
  };

  const validated = registerSchema.parse(rawData);

  // Check if email already exists
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.email, validated.email))
    .limit(1);

  if (existing.length > 0) {
    return { success: false, error: "该邮箱已被注册" };
  }

  // Verify code
  const validCode = await db
    .select()
    .from(verificationCodes)
    .where(
      and(
        eq(verificationCodes.email, validated.email),
        eq(verificationCodes.purpose, VERIFICATION_PURPOSE_REGISTER),
        eq(verificationCodes.code, validated.code),
        gt(verificationCodes.expiresAt, new Date())
      )
    )
    .limit(1);

  if (validCode.length === 0) {
    return { success: false, error: "验证码无效或已过期" };
  }

  // Delete used codes for this email
  await db
    .delete(verificationCodes)
    .where(
      and(
        eq(verificationCodes.email, validated.email),
        eq(verificationCodes.purpose, VERIFICATION_PURPOSE_REGISTER)
      )
    );

  const passwordHash = await bcrypt.hash(validated.password, 10);
  const userId = generateId();

  await db.insert(users).values({
    id: userId,
    email: validated.email,
    name: validated.name,
    passwordHash,
  });

  await createSession(userId);
  return { success: true };
}

export async function resetPassword(formData: FormData) {
  const rawData = {
    email: formData.get("email") as string,
    code: formData.get("code") as string,
    newPassword: formData.get("newPassword") as string,
    confirmPassword: formData.get("confirmPassword") as string,
  };

  const validated = resetPasswordSchema.parse(rawData);

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, validated.email))
    .limit(1);

  if (!user) {
    return { success: false, error: "验证码无效或已过期" };
  }

  const validCode = await db
    .select()
    .from(verificationCodes)
    .where(
      and(
        eq(verificationCodes.email, validated.email),
        eq(verificationCodes.purpose, VERIFICATION_PURPOSE_RESET),
        eq(verificationCodes.code, validated.code),
        gt(verificationCodes.expiresAt, new Date())
      )
    )
    .limit(1);

  if (validCode.length === 0) {
    return { success: false, error: "验证码无效或已过期" };
  }

  const passwordHash = await bcrypt.hash(validated.newPassword, 10);
  await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));

  await db
    .delete(verificationCodes)
    .where(
      and(
        eq(verificationCodes.email, validated.email),
        eq(verificationCodes.purpose, VERIFICATION_PURPOSE_RESET)
      )
    );

  return { success: true };
}

export async function login(formData: FormData) {
  const rawData = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  };

  const validated = loginSchema.parse(rawData);

  const user = await db
    .select()
    .from(users)
    .where(eq(users.email, validated.email))
    .limit(1);

  if (user.length === 0) {
    return { success: false, error: "邮箱或密码错误" };
  }

  const isValid = await bcrypt.compare(validated.password, user[0].passwordHash);
  if (!isValid) {
    return { success: false, error: "邮箱或密码错误" };
  }

  await createSession(user[0].id);
  return { success: true };
}

export async function logout() {
  await destroySession();
  return { success: true };
}

const updateProfileSchema = z.object({
  name: z.string().min(1, "请输入昵称").max(50),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "请输入当前密码"),
  newPassword: z.string().min(6, "新密码至少6位"),
});

export async function updateProfile(formData: FormData) {
  const { getCurrentUser } = await import("@/lib/auth");
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "未登录" };

  const rawData = { name: formData.get("name") as string };
  const validated = updateProfileSchema.parse(rawData);

  await db.update(users).set({ name: validated.name }).where(eq(users.id, user.id));
  return { success: true };
}

export async function changePassword(formData: FormData) {
  const { getCurrentUser } = await import("@/lib/auth");
  const user = await getCurrentUser();
  if (!user) return { success: false, error: "未登录" };

  const rawData = {
    currentPassword: formData.get("currentPassword") as string,
    newPassword: formData.get("newPassword") as string,
  };
  const validated = changePasswordSchema.parse(rawData);

  const [dbUser] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  if (!dbUser) return { success: false, error: "用户不存在" };

  const isValid = await bcrypt.compare(validated.currentPassword, dbUser.passwordHash);
  if (!isValid) return { success: false, error: "当前密码错误" };

  const passwordHash = await bcrypt.hash(validated.newPassword, 10);
  await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));
  return { success: true };
}
