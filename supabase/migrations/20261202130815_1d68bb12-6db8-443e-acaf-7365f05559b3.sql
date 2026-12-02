ALTER TABLE public.letters ADD COLUMN vlast_rf boolean;
UPDATE public.letters SET vlast_rf = (substring(comment from 'Власть РФ: (Да|Нет)') = 'Да') WHERE comment ~ 'Власть РФ: (Да|Нет)';
UPDATE public.letters SET comment = btrim(regexp_replace(regexp_replace(comment, '\s*Власть РФ: (Да|Нет)\.?\s*', ' '), '^\s*\.\s*', ''), E' \n') WHERE comment ~ 'Власть РФ: (Да|Нет)';