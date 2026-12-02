import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useIsManager() {
  const q = useQuery({
    queryKey: ["is-manager"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return false;
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", u.user.id).eq("role", "manager");
      if (error) throw error;
      return (data ?? []).length > 0;
    },
  });
  return q.data ?? false;
}
