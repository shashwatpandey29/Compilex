import { NextResponse } from "next/server";

import { createWorkspaceFolder } from "@/lib/workspace/fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FolderBody = {
  path: string;
};

export async function POST(request: Request) {
  let body: FolderBody;

  try {
    body = (await request.json()) as FolderBody;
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
        error: "Missing folder path.",
      },
      { status: 400 }
    );
  }

  try {
    await createWorkspaceFolder(body.path);

    return NextResponse.json({
      ok: true,
      path: body.path,
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Failed to create folder.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
