import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { employeeCreateSchema } from "@/lib/validation";

const bulkToggleSchema = z.object({
  employeeIds: z.array(z.string().min(1)).min(1),
  active: z.boolean(),
});

export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const activeFilter = searchParams.get("active") || "all";
    const invitedFilter = searchParams.get("invited") || "all";
    const department = searchParams.get("department") || "all";

    const repo = getRepository();
    const employees = await repo.listEmployees();

    const filtered = employees.filter((e) => {
      if (
        search &&
        !e.name.toLowerCase().includes(search) &&
        !e.email.toLowerCase().includes(search) &&
        !e.employeeCode.toLowerCase().includes(search) &&
        !(e.department || "").toLowerCase().includes(search)
      ) {
        return false;
      }
      if (activeFilter === "active" && !e.active) return false;
      if (activeFilter === "inactive" && e.active) return false;
      if (invitedFilter === "invited" && !e.invited) return false;
      if (invitedFilter === "uninvited" && e.invited) return false;
      if (
        department !== "all" &&
        (e.department || "Unassigned") !== department
      ) {
        return false;
      }
      return true;
    });

    const departments = Array.from(
      new Set(employees.map((e) => e.department || "Unassigned"))
    ).sort();

    return NextResponse.json({ employees: filtered, departments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await request.json().catch(() => null);
    const parsed = employeeCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid employee data.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const employee = await repo.createEmployee({
      ...parsed.data,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });

    return NextResponse.json({ employee }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await request.json().catch(() => null);
    const parsed = bulkToggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid bulk update payload.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const updatedCount = await repo.bulkUpdateEmployeeActive({
      employeeIds: parsed.data.employeeIds,
      active: parsed.data.active,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });

    return NextResponse.json({ updatedCount });
  } catch (err) {
    return handleApiError(err);
  }
}
