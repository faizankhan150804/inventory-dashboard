import type { ShopProduct } from "@/lib/products/types";

type Props = {
  products: ShopProduct[];
};

export default function CustomerShopProducts({ products }: Props) {
  if (products.length === 0) {
    return (
      <div className="mt-6 rounded-2xl border bg-white p-6 shadow-sm">
        <p className="text-sm text-gray-600">
          No products available right now.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {products.map((product) => (
        <div
          key={product.id}
          className="rounded-2xl border bg-white p-5 shadow-sm transition hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                {product.name}
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                {product.size_lot_grade || "Standard grade"}
              </p>
            </div>

            <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
              {product.product_type || "Product"}
            </span>
          </div>

          <div className="mt-4 space-y-2 text-sm text-gray-700">
            <p>
              <span className="font-medium">Price:</span>{" "}
              ₹{product.price_per_kg ?? 0}/kg
            </p>

            <p>
              <span className="font-medium">Available Stock:</span>{" "}
              {product.stock_kg ?? 0} kg
            </p>

            <p>
              <span className="font-medium">Unit Type:</span>{" "}
              {product.unit_type || "kg"}
            </p>
          </div>

          <div className="mt-5">
            <button
              className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
              type="button"
            >
              Order This Product
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}