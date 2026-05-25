import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { listUsageLogs } from "@/lib/db/generations";
import { generationStatusSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit") ?? 30)));
    const status = url.searchParams.get("status") || "";
    const parsedStatus = status ? generationStatusSchema.parse(status) : "";
    const data = await listUsageLogs({
      query: url.searchParams.get("q") ?? undefined,
      model: url.searchParams.get("model") ?? undefined,
      status: parsedStatus,
      limit,
      offset: (page - 1) * limit
    });

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
