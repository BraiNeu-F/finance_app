import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, mcpOAuthTokens, users } from "@/db";
import { DEFAULT_CLIENT_ID, generateAuthCode } from "@/lib/mcp-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      userId?: string;
      clientId?: string;
      redirectUri?: string;
      codeChallenge?: string;
      codeChallengeMethod?: string;
      state?: string;
    };

    const {
      userId,
      clientId,
      redirectUri,
      codeChallenge,
      codeChallengeMethod,
      state,
    } = body;

    if (!userId || !redirectUri) {
      return NextResponse.json(
        { error: "userId dan redirectUri wajib diisi" },
        { status: 400 },
      );
    }

    let parsedRedirect: URL;
    try {
      parsedRedirect = new URL(redirectUri);
    } catch {
      return NextResponse.json(
        { error: "redirectUri tidak valid" },
        { status: 400 },
      );
    }

    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { id: true },
    });

    if (!user) {
      return NextResponse.json(
        { error: "User tidak ditemukan" },
        { status: 404 },
      );
    }

    const { code, expiresAt } = generateAuthCode();

    await db.insert(mcpOAuthTokens).values({
      userId: user.id,
      code,
      codeChallenge: codeChallenge ?? null,
      codeChallengeMethod: codeChallengeMethod ?? (codeChallenge ? "S256" : null),
      clientId: clientId || DEFAULT_CLIENT_ID,
      redirectUri,
      expiresAt,
    });

    parsedRedirect.searchParams.set("code", code);
    if (state) {
      parsedRedirect.searchParams.set("state", state);
    }

    return NextResponse.json({
      code,
      redirectTo: parsedRedirect.toString(),
    });
  } catch (error) {
    console.error("OAuth authorize error:", error);
    return NextResponse.json(
      { error: "Gagal membuat authorization code" },
      { status: 500 },
    );
  }
}
