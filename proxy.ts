import { NextResponse, type NextRequest } from "next/server";

import { getServiceBoundaryDecision, normalizeAuraArtService } from "@/lib/service-boundary";

export function proxy(request: NextRequest) {
  const service = normalizeAuraArtService(process.env.AURAART_SERVICE);
  const decision = getServiceBoundaryDecision(service, request.nextUrl.pathname);

  if (decision.action === "allow") {
    return NextResponse.next();
  }

  if (decision.action === "redirect") {
    return NextResponse.redirect(new URL(decision.destination, request.url));
  }

  return new NextResponse(null, { status: 404 });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]
};
