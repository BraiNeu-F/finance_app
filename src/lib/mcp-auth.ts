import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db, mcpOAuthTokens, users, type Role } from "@/db";

export const DEFAULT_CLIENT_ID = "mcp-default-client";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, mcp-session-id, mcp-protocol-version",
};

export interface McpAuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
}

/**
 * Resolve base URL dynamically from NEXT_PUBLIC_APP_URL or request headers.
 * Always returns URL without trailing slash.
 */
export function getBaseUrl(req?: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }

  if (req) {
    const forwardedHost = req.headers.get("x-forwarded-host");
    const host = forwardedHost || req.headers.get("host");
    if (host) {
      const forwardedProto = req.headers.get("x-forwarded-proto");
      const proto =
        forwardedProto ||
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https");
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }

  return "http://localhost:3000";
}

export function generateAuthCode(): { code: string; expiresAt: Date } {
  return {
    code: crypto.randomBytes(24).toString("hex"),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
  };
}

export function generateTokenPair(): {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
} {
  return {
    accessToken: crypto.randomBytes(32).toString("hex"),
    refreshToken: crypto.randomBytes(32).toString("hex"),
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
  };
}

export function verifyPkceS256(
  codeVerifier: string,
  codeChallenge: string,
): boolean {
  const computed = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  const a = Buffer.from(computed);
  const b = Buffer.from(codeChallenge);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Extract Bearer token from Authorization header and resolve the authenticated user.
 * Returns null if token is missing, invalid, or expired.
 */
export async function resolveMcpUser(
  req: Request,
): Promise<McpAuthenticatedUser | null> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return null;
  }

  const now = new Date();
  const rows = await db
    .select({
      userId: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
    })
    .from(mcpOAuthTokens)
    .innerJoin(users, eq(mcpOAuthTokens.userId, users.id))
    .where(
      and(
        eq(mcpOAuthTokens.accessToken, token),
        gt(mcpOAuthTokens.expiresAt, now),
      ),
    )
    .limit(1);

  if (rows.length === 0) {
    return null;
  }

  return {
    id: rows[0].userId,
    email: rows[0].email,
    name: rows[0].name,
    role: rows[0].role,
  };
}
