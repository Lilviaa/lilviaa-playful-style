-- One-off backfill script for products.gender NULLs (run manually in Supabase SQL Editor)

-- 1. Preview affected products before modifying
SELECT id, name FROM public.products WHERE gender IS NULL;

-- 2. Backfill existing NULLs to 'unisex'
UPDATE public.products SET gender = 'unisex' WHERE gender IS NULL;

-- 3. Set column default so direct SQL inserts don't write NULL
ALTER TABLE public.products ALTER COLUMN gender SET DEFAULT 'unisex';

-- Optional (run only after confirming zero NULL rows remain):
-- ALTER TABLE public.products ALTER COLUMN gender SET NOT NULL;
