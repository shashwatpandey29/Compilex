import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function corsOrigin(): string {
  const configured = (process.env.FRONTEND_ORIGIN ?? "").trim();
  return configured || "*";
}

function withCors(response: NextResponse): NextResponse {
  response.headers.set("Access-Control-Allow-Origin", corsOrigin());
  response.headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  response.headers.set("Access-Control-Allow-Headers", "Content-Type, x-api-key");
  response.headers.set("Vary", "Origin");
  return response;
}

export function middleware(request: NextRequest) {
  if (request.method === "OPTIONS") {
    return withCors(new NextResponse(null, { status: 204 }));
  }

  return withCors(NextResponse.next());
}

export const config = {
  matcher: "/api/:path*",
};
