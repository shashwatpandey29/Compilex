import { NextResponse } from "next/server";

import { writeToTerminalSession } from "@/lib/terminal/manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type InputPayload = {
  input: string;
};

const MAX_INPUT_LENGTH = 2048;

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await context.params;

  let body: InputPayload;

  try {
    body = (await request.json()) as InputPayload;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid request body.",
      },
      { status: 400 }
    );
  }

  if (typeof body.input !== "string") {
    return NextResponse.json(
      {
        ok: false,
        error: "'input' must be a string.",
      },
      { status: 400 }
    );
  }

  if (body.input.length > MAX_INPUT_LENGTH) {
    return NextResponse.json(
      {
        ok: false,
        error: `Input exceeds ${MAX_INPUT_LENGTH} characters.`,
      },
      { status: 413 }
    );
  }

  const wrote = writeToTerminalSession(sessionId, body.input);
  if (!wrote) {
    return NextResponse.json(
      {
        ok: false,
        error: "Session not found or already closed.",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}
