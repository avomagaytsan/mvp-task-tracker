DROP FUNCTION public.mark_guide_seen();
ALTER TABLE public.profiles DROP COLUMN guide_seen_at;

CREATE TABLE public.guide_views (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.guide_views TO authenticated;
GRANT ALL ON public.guide_views TO service_role;
ALTER TABLE public.guide_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own guide view" ON public.guide_views FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Users mark own guide view" ON public.guide_views FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));