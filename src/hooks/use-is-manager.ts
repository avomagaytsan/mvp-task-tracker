import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "manager" | "employee" | "tester" | "none";

export function useMyRole(userId?: string | null) {
  return useQuery({
    queryKey: ["my-role", userId ?? "me"],
    queryFn: async (): Promise<AppRole> => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return "none";
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", u.user.id).maybeSingle();
      if (error) throw error;
      return (data?.role as AppRole | undefined) ?? "none";
    },
  });
}

export function useIsTester() {
  return useMyRole().data === "tester";
}

export function useIsManager() {
  return useMyRole().data === "manager";
}
