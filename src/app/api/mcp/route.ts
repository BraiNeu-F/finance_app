import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextResponse } from "next/server";
import { CORS_HEADERS, getBaseUrl, resolveMcpUser } from "@/lib/mcp-auth";
import { createFinanceMcpServer, isProtectedTool } from "@/lib/mcp-logic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function withMcpHeaders(
  response: Response,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Accel-Buffering", "no");
  headers.set("Cache-Control", "no-cache, no-transform");
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      headers.set(key, value);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function findProtectedToolCall(
  body: unknown,
): { id: string | number | null; toolName: string } | null {
  const messages = Array.isArray(body) ? body : [body];
  for (const msg of messages) {
    if (
      msg &&
      typeof msg === "object" &&
      (msg as Record<string, unknown>).method === "tools/call"
    ) {
      const params = (msg as Record<string, unknown>).params as
        | Record<string, unknown>
        | undefined;
      const toolName = typeof params?.name === "string" ? params.name : "";
      if (toolName && isProtectedTool(toolName)) {
        const rawId = (msg as Record<string, unknown>).id;
        const id =
          typeof rawId === "string" || typeof rawId === "number" ? rawId : null;
        return { id, toolName };
      }
    }
  }
  return null;
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function GET(req: Request) {
  const accept = req.headers.get("accept") || "";
  const baseUrl = getBaseUrl(req);
  const resourceMetadataUrl = `${baseUrl}/.well-known/oauth-protected-resource`;

  if (!accept.includes("text/event-stream")) {
    return new NextResponse(
      "Finance Reporting MCP Server (Stateless) is active.",
      {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Accel-Buffering": "no",
          "Cache-Control": "no-cache, no-transform",
          ...CORS_HEADERS,
        },
      },
    );
  }

  const user = await resolveMcpUser(req);
  const server = createFinanceMcpServer(user);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  await server.connect(transport);
  const response = await transport.handleRequest(req);

  return withMcpHeaders(response, {
    Link: `<${resourceMetadataUrl}>; rel="oauth-protected-resource"`,
  });
}

export async function POST(req: Request) {
  const baseUrl = getBaseUrl(req);
  const resourceMetadataUrl = `${baseUrl}/.well-known/oauth-protected-resource`;

  let parsedBody: unknown;
  try {
    parsedBody = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32700,
          message: "Parse error: Invalid JSON body",
        },
      },
      {
        status: 400,
        headers: {
          "X-Accel-Buffering": "no",
          "Cache-Control": "no-cache, no-transform",
          ...CORS_HEADERS,
        },
      },
    );
  }

  const user = await resolveMcpUser(req);
  const protectedCall = findProtectedToolCall(parsedBody);

  if (protectedCall && !user) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: protectedCall.id,
        error: {
          code: -32001,
          message: `Autentikasi diperlukan untuk memanggil tool '${protectedCall.toolName}'.`,
          data: {
            login_url: `${baseUrl}/oauth/authorize`,
            oauth_metadata: {
              issuer: `${baseUrl}/`,
              authorization_endpoint: `${baseUrl}/oauth/authorize`,
              token_endpoint: `${baseUrl}/api/oauth/token`,
            },
          },
        },
      },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": `Bearer realm="Finance Reporting", resource_metadata="${resourceMetadataUrl}"`,
          "X-Accel-Buffering": "no",
          "Cache-Control": "no-cache, no-transform",
          ...CORS_HEADERS,
        },
      },
    );
  }

  const server = createFinanceMcpServer(user);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  await server.connect(transport);
  const response = await transport.handleRequest(req, { parsedBody });

  return withMcpHeaders(response);
}

export async function DELETE(req: Request) {
  const user = await resolveMcpUser(req);
  const server = createFinanceMcpServer(user);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  await server.connect(transport);
  const response = await transport.handleRequest(req);
  return withMcpHeaders(response);
}
