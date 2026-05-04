export type Customer = {
  id: string;
  user_id: string | null;
  auth_user_id: string | null;
  name: string;
  phone: string | null;
  location: string | null;
  credit_limit: number | null;
  current_outstanding: number | null;
  is_blocked: boolean | null;
  created_at: string;
};