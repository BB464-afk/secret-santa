import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { WishlistPortal } from "@/components/employee/WishlistPortal";

export const dynamic = "force-dynamic";

export default async function WishlistPage() {
  const session = await getServerSession();
  if (!session || !session.employee) {
    redirect("/");
  }

  const repo = getRepository();
  const [event, categories, existingResponse] = await Promise.all([
    repo.getEventConfig(),
    repo.listGiftCategories(undefined, true),
    repo.getEmployeeResponse(session.employee.id),
  ]);

  return (
    <WishlistPortal
      user={{
        name: session.name,
        email: session.email,
        role: session.role,
      }}
      employee={session.employee}
      event={{
        id: event.id,
        name: event.name,
        tagline: event.tagline,
        eventDate: event.eventDate,
        timezone: event.timezone,
        giftBudgetInr: event.giftBudgetInr,
        submissionDeadline: event.submissionDeadline,
        registrationOpen: event.registrationOpen,
        editingOpen: event.editingOpen,
        instructions: event.instructions,
      }}
      categories={categories}
      initialResponse={existingResponse}
    />
  );
}
