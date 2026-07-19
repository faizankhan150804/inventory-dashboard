"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";

const nav = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/products", label: "Products" },
  { href: "/vendors", label: "Vendors" },
  { href: "/sales", label: "Sales" },
  { href: "/orders", label: "Orders" },
  { href: "/analytics", label: "Analytics" },
  { href: "/settings", label: "Settings" },
  { href: "/market-intelligence", label: "Market Intelligence" },
];

type DashboardShellProps = {
  children: React.ReactNode;
};

export default function DashboardShell({ children }: DashboardShellProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
          <aside className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-6">
              <div className="text-xl font-bold text-slate-900">
                Inventory Dashboard
              </div>
              <div className="text-sm text-slate-500">
                Stock, sales, orders & business overview
              </div>
            </div>

            <nav className="space-y-2">
              {nav.map((item) => {
                const active = isActive(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center rounded-2xl px-4 py-3 text-sm font-medium transition ${
                      active
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-6 rounded-2xl bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-800">
                Business Tip
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Check low stock, today sales, pending orders, and top inventory
                value products daily.
              </p>
            </div>
          </aside>

          <main className="rounded-3xl border border-slate-200 bg-slate-50 p-4 sm:p-6 shadow-sm">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}