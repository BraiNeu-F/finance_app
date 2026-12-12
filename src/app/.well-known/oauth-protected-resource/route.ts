import { NextResponse } from "next/server";
import { CORS_HEADERS, getBaseUrl } from "@/lib/mcp-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: Request) {
  const baseUrl = getBaseUrl(req);
  return NextResponse.json(
    {
      resource: `${baseUrl}/`,
      authorization_servers: [`${baseUrl}/`],
      resource_name: "Finance Reporting MCP",
    },
    { status: 200, headers: CORS_HEADERS },
  );
}
