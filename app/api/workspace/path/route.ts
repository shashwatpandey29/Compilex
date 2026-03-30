import { NextResponse } from "next/server";

import { deleteWorkspacePath } from "@/lib/workspace/fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const pathFromRoot = searchParams.get("path") ?? "";

  if (!pathFromRoot.trim()) {
    return NextResponse.json(
      {
        ok: false,
        error: "Missing path.",
      },
      { status: 400 }
    );
  }

  try {
    await deleteWorkspacePath(pathFromRoot);

    return NextResponse.json({
      ok: true,
      path: pathFromRoot,
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Failed to delete path.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
