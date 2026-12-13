CREATE POLICY "Service manages link codes" ON public.telegram_link_codes FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX telegram_link_codes_profile_idx ON public.telegram_link_codes(profile_id);
CREATE INDEX digests_profile_idx ON public.digests(profile_id);