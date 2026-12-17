import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { HiddenBrainsMark } from "@/components/festive/HiddenBrainsMark";

export default function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#10221C] px-4 text-[#FFF8ED]">
      <main
        id="main-content"
        className="w-full max-w-md rounded-3xl border border-[#D4AF37]/40 bg-[#FFF8ED] p-8 text-center text-[#10221C] shadow-2xl"
      >
        <div className="flex justify-center">
          <HiddenBrainsMark variant="dark" />
        </div>

        <div className="mx-auto mt-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#A61B29]/15 text-[#A61B29]">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-4 font-display text-2xl font-bold text-[#123C2D]">
          Access Restricted
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#10221C]/75">
          This area is reserved for authorized Hidden Brains Secret Santa
          organizers or verified{" "}
          <code className="rounded bg-[#123C2D]/10 px-1 py-0.5 font-mono text-xs">
            @hiddenbrains.in
          </code>{" "}
          employees.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/wishlist"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#123C2D] px-5 py-2.5 text-sm font-semibold text-[#FFF8ED] transition-colors hover:bg-[#10221C]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to My Wishlist</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
