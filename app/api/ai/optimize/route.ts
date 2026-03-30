import { handleAiTask } from "@/app/api/ai/_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleAiTask(request, "optimize");
}
