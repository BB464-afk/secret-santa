"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import {
  ClipboardList,
  Download,
  Gift,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  Settings,
  Shuffle,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase-client";
import { HiddenBrainsMark } from "@/components/festive/HiddenBrainsMark";

export type AdminSectionId =
  | "overview"
  | "employees"
  | "responses"
  | "draw"
  | "assignments"
  | "messages"
  | "reports"
  | "settings"
  | "audit";

export const ADMIN_NAV_ITEMS: Array<{
  id: AdminSectionId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "employees", label: "Employee Master", icon: Users },
  { id: "responses", label: "Employee Responses", icon: ClipboardList },
  { id: "draw", label: "Secret Santa Draw", icon: Shuffle },
  { id: "assignments", label: "Assignment Management", icon: Gift },
  { id: "messages", label: "Message Center", icon: MessageSquareHeart },
  { id: "reports", label: "Reports and Exports", icon: Download },
  { id: "settings", label: "Event Settings", icon: Settings },
  { id: "audit", label: "Audit History", icon: History },
];

interface AdminShellProps {
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  adminEmail: string;
  adminName: string;
  alertCount: number;
  children: ReactNode;
}

export function AdminShell({
  activeSection,
  onSelectSection,
  adminEmail,
  adminName,
  alertCount,
  children,
}: AdminShellProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      if (isFirebaseClientConfigured()) {
        await signOut(getFirebaseClientAuth()).catch(() => undefined);
      }
      router.push("/");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  };

  const renderNavItems = () => (
    <nav aria-label="Admin sections" className="space-y-1">
      {ADMIN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectSection(item.id);
              setMobileMenuOpen(false);
            }}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
              active
                ? "bg-[#D4AF37] font-semibold text-[#10221C] shadow-sm"
                : "text-[#FFF8ED]/85 hover:bg-[#123C2D] hover:text-[#FFF8ED]"
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </span>
            {item.id === "overview" && alertCount > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  active
                    ? "bg-[#A61B29] text-white"
                    : "bg-[#A61B29] text-white"
                }`}
              >
                {alertCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#FFF8ED] text-[#10221C]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-[#D4AF37]/30 bg-[#10221C] text-[#FFF8ED] lg:flex">
        <div className="border-b border-[#D4AF37]/20 px-5 py-5">
          <HiddenBrainsMark variant="light" />
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#123C2D]/70 px-3 py-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#FFF8ED]">
                Santa&apos;s Control Room
              </p>
              <p className="truncate text-[11px] text-[#A8BDAE]">
                Super Admin Console
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">{renderNavItems()}</div>

        <div className="space-y-2 border-t border-[#D4AF37]/20 p-4">
          <div className="rounded-xl bg-[#123C2D]/60 px-3 py-2 text-xs">
            <p className="font-semibold text-[#FFF8ED]">{adminName}</p>
            <p className="truncate text-[11px] text-[#A8BDAE]">{adminEmail}</p>
          </div>
          <Link
            href="/wishlist"
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/40 px-3 py-2 text-xs font-semibold text-[#FFF8ED] transition-colors hover:bg-[#123C2D]"
          >
            <Gift className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span>My Employee Wishlist</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-[#FFF8ED] transition-colors hover:bg-[#A61B29] disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{loggingOut ? "Signing out..." : "Logout"}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#D4AF37]/30 bg-[#10221C] px-4 py-3 text-[#FFF8ED] lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#123C2D]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div>
            <p className="font-display text-base font-bold text-[#FFF8ED]">
              Santa&apos;s Control Room
            </p>
            <p className="text-[11px] text-[#A8BDAE]">
              {ADMIN_NAV_ITEMS.find((i) => i.id === activeSection)?.label}
            </p>
          </div>
        </div>
        <Link
          href="/wishlist"
          className="rounded-xl border border-[#D4AF37]/40 px-3 py-1.5 text-xs font-semibold text-[#FFF8ED]"
        >
          My Wishlist
        </Link>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#10221C] p-4 text-[#FFF8ED] shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
              <HiddenBrainsMark variant="light" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg hover:bg-[#123C2D]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderNavItems()}</div>
            <div className="mt-4 border-t border-[#D4AF37]/20 pt-3">
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#A61B29] text-xs font-semibold text-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main id="main-content" className="min-h-screen lg:pl-72">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
