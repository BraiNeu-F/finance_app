import { and, eq, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, mcpOAuthTokens } from "@/db";
import {
  CORS_HEADERS,
  generateTokenPair,
  verifyPkceS256,
} from "@/lib/mcp-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json(
    { error, error_description: description },
    { status, headers: CORS_HEADERS },
  );
}

async function parseTokenParams(req: Request): Promise<Record<string, string>> {
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = (await req.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(json)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }

  const text = await req.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    out[k] = v;
  }
  return out;
}

export async function POST(req: Request) {
  try {
    const params = await parseTokenParams(req);
    const grantType = params.grant_type;

    if (grantType === "authorization_code") {
      const code = params.code;
      const codeVerifier = params.code_verifier;
      const redirectUri = params.redirect_uri;

      if (!code || !codeVerifier) {
        return oauthError(
          "invalid_request",
          "code dan code_verifier wajib diisi",
        );
      }

      const now = new Date();
      const tokenRow = await db.query.mcpOAuthTokens.findFirst({
        where: and(
          eq(mcpOAuthTokens.code, code),
          gt(mcpOAuthTokens.expiresAt, now),
        ),
      });

      if (!tokenRow) {
        return oauthError(
          "invalid_grant",
          "Authorization code tidak valid atau sudah kadaluarsa",
        );
      }

      if (tokenRow.redirectUri && redirectUri !== tokenRow.redirectUri) {
        return oauthError(
          "invalid_grant",
          "redirect_uri tidak cocok dengan permintaan otorisasi",
        );
      }

      if (
        !tokenRow.codeChallenge ||
        !verifyPkceS256(codeVerifier, tokenRow.codeChallenge)
      ) {
        return oauthError("invalid_grant", "Verifikasi PKCE S256 gagal");
      }

      const { accessToken, refreshToken, expiresAt } = generateTokenPair();

      await db
        .update(mcpOAuthTokens)
        .set({
          code: null,
          accessToken,
          refreshToken,
          expiresAt,
        })
        .where(eq(mcpOAuthTokens.id, tokenRow.id));

      return NextResponse.json(
        {
          access_token: accessToken,
          token_type: "Bearer",
          expires_in: 30 * 24 * 60 * 60,
          refresh_token: refreshToken,
        },
        { status: 200, headers: CORS_HEADERS },
      );
    }

    if (grantType === "refresh_token") {
      const refreshToken = params.refresh_token;
      if (!refreshToken) {
        return oauthError("invalid_request", "refresh_token wajib diisi");
      }

      const now = new Date();
      const tokenRow = await db.query.mcpOAuthTokens.findFirst({
        where: and(
          eq(mcpOAuthTokens.refreshToken, refreshToken),
          gt(mcpOAuthTokens.expiresAt, now),
        ),
      });

      if (!tokenRow) {
        return oauthError(
          "invalid_grant",
          "Refresh token tidak valid atau sudah kadaluarsa",
        );
      }

      const rotated = generateTokenPair();

      await db
        .update(mcpOAuthTokens)
        .set({
          accessToken: rotated.accessToken,
          refreshToken: rotated.refreshToken,
          expiresAt: rotated.expiresAt,
        })
        .where(eq(mcpOAuthTokens.id, tokenRow.id));

      return NextResponse.json(
        {
          access_token: rotated.accessToken,
          token_type: "Bearer",
          expires_in: 30 * 24 * 60 * 60,
          refresh_token: rotated.refreshToken,
        },
        { status: 200, headers: CORS_HEADERS },
      );
    }

    return oauthError(
      "unsupported_grant_type",
      "Grant type harus authorization_code atau refresh_token",
    );
  } catch (error) {
    console.error("OAuth token error:", error);
    return oauthError("server_error", "Terjadi kesalahan pada token endpoint", 500);
  }
}
