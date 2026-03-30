import { NextResponse } from "next/server";

import { listWorkspaceTree } from "@/lib/workspace/fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tree = await listWorkspaceTree();

    return NextResponse.json({
      ok: true,
      tree,
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Failed to load workspace tree.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
