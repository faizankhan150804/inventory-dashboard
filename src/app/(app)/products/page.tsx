import Link from "next/link";
import AIReorderSuggestions from "@/components/products/AIReorderSuggestions";

function Card({
  href,
  title,
  desc,
  badge,
}: {
  href: string;
  title: string;
  desc: string;
  badge: string;
}) {
  return (
    <Link
      href={href}
      className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
    >
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-900 via-slate-600 to-slate-300 opacity-80" />

      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-lg font-semibold text-slate-900">{title}</div>
          <div className="mt-2 text-sm text-slate-600">{desc}</div>
        </div>

        <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
          {badge}
        </span>
      </div>

      <div className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
        Open
        <span className="transition group-hover:translate-x-1">→</span>
      </div>
    </Link>
  );
}

export default function ProductsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Products</h1>
        <p className="mt-1 text-sm text-slate-600">
          Add items, update stock, and manage your inventory catalog.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card
          href="/products/add"
          title="Add Product"
          desc="Create a new item with stock, price, and thresholds."
          badge="Create"
        />
        <Card
          href="/products/view"
          title="View Products"
          desc="Browse, edit, and delete products from your inventory."
          badge="Manage"
        />
      </div>

      <AIReorderSuggestions />
    </div>
  );
}