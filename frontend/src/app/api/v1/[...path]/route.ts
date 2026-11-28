import { NextRequest, NextResponse } from "next/server";

const MAX_BODY_BYTES = 65536;
const BACKEND_BASE = process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000";

const ALLOWED_PATH_PREFIXES = [
  "health",
  "session",
  "cities",
  "environment",
  "profile",
  "plans",
  "impact",
  "home/advice",
  "assistant",
  "communities",
  "challenges",
  "logs",
];

function isAllowedPath(segments: string[]): boolean {
  if (segments.length === 0) return false;
  const joined = segments.join("/");
  return ALLOWED_PATH_PREFIXES.some(
    (prefix) => joined === prefix || joined.startsWith(`${prefix}/`)
  );
}

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  if (!isAllowedPath(path)) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Unknown API endpoint.", request_id: "proxy" } },
      { status: 404 }
    );
  }

  const targetUrl = new URL(`/api/v1/${path.join("/")}`, BACKEND_BASE);
  req.nextUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });

  const headers = new Headers();
  const forwardHeaders = ["cookie", "x-csrf-token", "content-type", "origin", "referer"];
  for (const name of forwardHeaders) {
    const val = req.headers.get(name);
    if (val) headers.set(name, val);
  }
  if (!headers.has("origin")) {
    headers.set("origin", req.nextUrl.origin);
  }

  let bodyText: string | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    const buf = await req.arrayBuffer();
    if (buf.byteLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        {
          error: {
            code: "PAYLOAD_TOO_LARGE",
            message: "Request body exceeds maximum allowed size (64 KiB).",
            request_id: "proxy",
          },
        },
        { status: 413 }
      );
    }
    bodyText = new TextDecoder().decode(buf);
  }

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: req.method,
      headers,
      body: bodyText,
      redirect: "manual",
    });

    const responseText = await upstream.text();
    const res = new NextResponse(responseText, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") || "application/json",
      },
    });

    const setCookie = upstream.headers.get("set-cookie");
    if (setCookie) {
      res.headers.set("set-cookie", setCookie);
    }
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) {
      res.headers.set("retry-after", retryAfter);
    }
    return res;
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "BACKEND_UNAVAILABLE",
          message: "Unable to reach the SmogWise AI service.",
          request_id: "proxy",
        },
      },
      { status: 503 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const DELETE = proxyRequest;
