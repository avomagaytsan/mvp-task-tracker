import { supabase } from "@/integrations/supabase/client";
import { assertOnline } from "@/lib/mutation-errors";
import type { Json } from "@/integrations/supabase/types";

/** Fire-and-forget event log; failures never break the main action. */
export function logEvent(event_type: string, opts: { letter_id?: string | null; payload?: Record<string, Json>; is_demo?: boolean } = {}) {
  void (async () => {
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      await assertOnline();
      const { error } = await (supabase.from as any)("events").insert({ event_type, user_id: data.user.id, letter_id: opts.letter_id ?? null, payload: opts.payload ?? {}, is_demo: opts.is_demo ?? false });
      if (error) console.warn("event not logged", error.message);
    } catch (e) { console.warn("event not logged", e); }
  })();
}
