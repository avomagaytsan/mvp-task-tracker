import { createMiddleware } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
// Authentication stays in the header, never in RPC data.
export const attachTelegramAuth = createMiddleware({ type: 'function' }).client(async ({ next }) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});
