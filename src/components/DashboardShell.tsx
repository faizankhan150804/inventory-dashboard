"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const nav = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/products", label: "Products" },
  { href: "/vendors", label: "Vendors" },
  { href: "/analytics", label: "Analytics" },
  { href: "/settings", label: "Settings" },
];

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr]">

          <aside className="rounded-2xl bg-white p-4 shadow-sm">

            <div className="mb-4">
              <div className="text-lg font-semibold">Inventory Dashboard</div>
              <div className="text-sm text-slate-500">Stock & Vendors</div>
            </div>

            <nav className="space-y-1">
              {nav.map((item) => {
                const active = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={[
                      "block rounded-xl px-3 py-2 text-sm",
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-700 hover:bg-slate-100",
                    ].join(" ")}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

          </aside>

          <main className="rounded-2xl bg-slate-50 p-6 shadow-sm border border-slate-200">
  {children}
</main>

        </div>
      </div>
    </div>
  );
}