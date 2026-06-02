import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { createApplication, listApplications } from "@/lib/db/applications";
import { adminApplicationSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    return NextResponse.json({ applications: await listApplications({ includeExamples: true }) });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const body = adminApplicationSchema.parse(await request.json());
    const application = await createApplication({
      name: body.name,
      slug: body.slug,
      description: body.description,
      iconKey: body.iconKey,
      mode: body.mode,
      sortOrder: body.sortOrder,
      isPublished: body.isPublished,
      adminId: user.id
    });

    return NextResponse.json({ application });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
