import { supabase } from "@/lib/supabaseClient";
import type { Order, Customer, OrderItem, Product } from "@/types/order";

export async function fetchOrdersWithDetails(): Promise<Order[]> {
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (ordersError) {
    throw ordersError;
  }

  const typedOrders = (orders ?? []) as Order[];

  if (typedOrders.length === 0) {
    return [];
  }

  const customerIds = Array.from(
    new Set(typedOrders.map((order) => order.customer_id).filter(Boolean))
  );

  const { data: customers, error: customersError } = await supabase
    .from("customers")
    .select("id, name, phone, location")
    .in("id", customerIds);

  if (customersError) {
    throw customersError;
  }

  const typedCustomers = (customers ?? []) as Customer[];
  const customerMap = new Map(
    typedCustomers.map((customer) => [customer.id, customer])
  );

  const orderIds = Array.from(
    new Set(typedOrders.map((order) => order.id).filter(Boolean))
  );

  const { data: orderItems, error: orderItemsError } = await supabase
    .from("order_items")
    .select("id, order_id, product_id, quantity, price, subtotal")
    .in("order_id", orderIds);

  if (orderItemsError) {
    throw orderItemsError;
  }

  const typedOrderItems = ((orderItems ?? []) as any[]).map((item) => ({
    id: item.id,
    order_id: item.order_id,
    product_id: item.product_id,
    quantity: item.quantity,
    price: item.price,
    subtotal: item.subtotal,
  })) as OrderItem[];

  const productIds = Array.from(
    new Set(typedOrderItems.map((item) => item.product_id).filter(Boolean))
  );

  let typedProducts: Product[] = [];

  if (productIds.length > 0) {
    const { data: products, error: productsError } = await supabase
      .from("products")
      .select("id, name")
      .in("id", productIds);

    if (productsError) {
      throw productsError;
    }

    typedProducts = (products ?? []) as Product[];
  }

  const productMap = new Map(
    typedProducts.map((product) => [product.id, product])
  );

  const orderItemsWithProduct: OrderItem[] = typedOrderItems.map((item) => ({
    ...item,
    product:
      productMap.get(item.product_id) ?? {
        id: item.product_id,
        name: "Unknown product",
      },
  }));

  const itemsByOrder = new Map<string, OrderItem[]>();

  for (const item of orderItemsWithProduct) {
    const arr = itemsByOrder.get(item.order_id) ?? [];
    arr.push(item);
    itemsByOrder.set(item.order_id, arr);
  }

  return typedOrders.map((order) => ({
    ...order,
    customer: customerMap.get(order.customer_id) ?? {
      id: order.customer_id,
      name: null,
      phone: null,
      location: null,
    },
    order_items: itemsByOrder.get(order.id) ?? [],
  }));
}