export type Customer = {
  id: string;
  name: string | null;
  phone?: string | null;
  location?: string | null;
};

export type Product = {
  id: string;
  name: string | null;
};

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number | null;
  price: number | null;
  subtotal: number | null;
  product?: Product | null;
};

export type Order = {
  id: string;
  customer_id: string;
  status: string | null;
  total_amount: number | null;
  delivery_date: string | null;
  payment_method: string | null;
  created_at: string | null;
  order_number: string | null;
  order_date: string | null;
  payment_status: string | null;
  notes: string | null;
  is_seen_by_admin: boolean | null;
  updated_at: string | null;
  customer?: Customer | null;
  order_items?: OrderItem[] | null;
};