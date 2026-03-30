import { NextResponse } from "next/server";

import {
  createWorkspaceFile,
  inferLanguageFromPath,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "@/lib/workspace/fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FileBody = {
  path: string;
  content?: string;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pathFromRoot = searchParams.get("path") ?? "";

  if (!pathFromRoot.trim()) {
    return NextResponse.json(
      {
        ok: false,
        error: "Missing file path.",
      },
      { status: 400 }
    );
  }

  try {
    const content = await readWorkspaceFile(pathFromRoot);

    return NextResponse.json({
      ok: true,
      path: pathFromRoot,
      language: inferLanguageFromPath(pathFromRoot),
      content,
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Failed to read file.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let body: FileBody;

  try {
    body = (await request.json()) as FileBody;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid request body.",
      },
      { status: 400 }
    );
  }

  if (!body.path?.trim()) {
    return NextResponse.json(
      {
        ok: false,
        error: "Missing file path.",
      },
      { status: 400 }
    );
  }

  try {
    await createWorkspaceFile(body.path, body.content ?? "");

    return NextResponse.json({
      ok: true,
      path: body.path,
      language: inferLanguageFromPath(body.path),
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Failed to create file.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  let body: FileBody;

  try {
    body = (await request.json()) as FileBody;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid request body.",
      },
      { status: 400 }
    );
  }

  if (!body.path?.trim()) {
    return NextResponse.json(
      {
        ok: false,
        error: "Missing file path.",
      },
      { status: 400 }
    );
  }

  try {
    await writeWorkspaceFile(body.path, body.content ?? "");

    return NextResponse.json({
      ok: true,
      path: body.path,
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Failed to save file.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
