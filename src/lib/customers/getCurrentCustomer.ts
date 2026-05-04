import { supabase } from "@/lib/supabaseClient";
import type { Customer } from "@/lib/customers/types";

export async function getCurrentCustomer(): Promise<Customer | null> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data, error } = await supabase
    .from("customers")
    .select(
      `
      id,
      user_id,
      auth_user_id,
      name,
      phone,
      location,
      credit_limit,
      current_outstanding,
      is_blocked,
      created_at
      `
    )
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  if (data.is_blocked) {
    return null;
  }

  return data as Customer;
}