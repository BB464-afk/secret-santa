import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

const drawBodySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("generateAll") }),
  z.object({
    mode: z.literal("individualRandom"),
    giverEmployeeId: z.string().min(1),
  }),
  z.object({
    mode: z.literal("reset"),
    confirmReset: z.literal(true),
  }),
]);

export async function POST(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const limit = checkRateLimit(`draw:${admin.uid}`, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many draw requests. Please wait a moment.", code: "RATE_LIMITED" },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = drawBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid draw operation.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const actor = { email: admin.email, uid: admin.uid, role: admin.role };

    if (parsed.data.mode === "generateAll") {
      const result = await repo.generateAllAssignments({ actor });
      return NextResponse.json(result);
    }

    if (parsed.data.mode === "individualRandom") {
      const assignment = await repo.assignIndividualRandom({
        giverEmployeeId: parsed.data.giverEmployeeId,
        actor,
      });
      return NextResponse.json({ assignment });
    }

    const resetResult = await repo.resetDraw({ actor });
    return NextResponse.json(resetResult);
  } catch (err) {
    return handleApiError(err);
  }
}
