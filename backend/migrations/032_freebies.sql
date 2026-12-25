-- 032: Freebies (Buy 2, Get 1 Free — Unlimited Pairs) Schema, RPC, & Guards

-- ─────────────────────────────────────────────────────────────────
-- 1. CATEGORIES: Mark and ensure canonical Freebies reward category
-- ─────────────────────────────────────────────────────────────────

ALTER TABLE public.categories
    ADD COLUMN IF NOT EXISTS is_reward_only BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_categories_is_reward_only
    ON public.categories(is_reward_only)
    WHERE is_reward_only = true;

INSERT INTO public.categories (
    name,
    slug,
    description,
    sort_order,
    emoji,
    applicable_genders,
    is_reward_only
)
VALUES (
    'Freebies',
    'freebies',
    'Dedicated reward category for Buy 2, Get 1 Free gifts',
    999,
    '🎁',
    ARRAY['boys', 'girls', 'unisex'],
    true
)
ON CONFLICT (slug) DO UPDATE
SET is_reward_only = true;

-- ─────────────────────────────────────────────────────────────────
-- 2. FREEBIES SETTINGS TABLE (Singleton)
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.freebies_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    singleton_key BOOLEAN NOT NULL DEFAULT true UNIQUE CHECK (singleton_key = true),
    enabled BOOLEAN NOT NULL DEFAULT false,
    eligible_category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    required_quantity INTEGER NOT NULL DEFAULT 2 CHECK (required_quantity = 2),
    reward_category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
    reward_quantity INTEGER NOT NULL DEFAULT 1 CHECK (reward_quantity = 1),
    allow_duplicate_freebies BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT chk_freebies_distinct_categories CHECK (
        eligible_category_id IS NULL OR eligible_category_id <> reward_category_id
    )
);

ALTER TABLE public.freebies_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view freebies settings" ON public.freebies_settings;
CREATE POLICY "Public can view freebies settings"
    ON public.freebies_settings
    FOR SELECT
    USING (true);

-- Seed singleton config row if missing
INSERT INTO public.freebies_settings (
    singleton_key,
    enabled,
    eligible_category_id,
    required_quantity,
    reward_category_id,
    reward_quantity,
    allow_duplicate_freebies
)
SELECT
    true,
    false,
    NULL,
    2,
    c.id,
    1,
    true
FROM public.categories c
WHERE c.slug = 'freebies'
LIMIT 1
ON CONFLICT (singleton_key) DO NOTHING;

-- Prevent deleting or changing the slug of any reward category referenced by freebies_settings
CREATE OR REPLACE FUNCTION public.protect_reward_category()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.is_reward_only = true OR EXISTS (
            SELECT 1 FROM public.freebies_settings fs WHERE fs.reward_category_id = OLD.id
        ) THEN
            RAISE EXCEPTION 'Cannot delete the Freebies reward category while it is active in settings.';
        END IF;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.is_reward_only = true AND NEW.slug IS DISTINCT FROM OLD.slug THEN
            RAISE EXCEPTION 'Cannot rename slug of the Freebies reward category.';
        END IF;
        IF OLD.is_reward_only = true AND NEW.is_reward_only = false THEN
            RAISE EXCEPTION 'Cannot unset is_reward_only on the Freebies reward category.';
        END IF;
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_reward_category ON public.categories;
CREATE TRIGGER trg_protect_reward_category
    BEFORE UPDATE OR DELETE ON public.categories
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_reward_category();

-- ─────────────────────────────────────────────────────────────────
-- 3. ORDER ITEMS: Freebie tracking flag & performance index
-- ─────────────────────────────────────────────────────────────────

ALTER TABLE public.order_items
    ADD COLUMN IF NOT EXISTS is_freebie BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_order_items_is_freebie
    ON public.order_items(order_id)
    WHERE is_freebie = true;

-- ─────────────────────────────────────────────────────────────────
-- 4. UPDATE CREATE_ONLINE_ORDER RPC (Support paid + ₹0 freebie items)
-- ─────────────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.create_online_order(
    UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC,
    TEXT, UUID, JSONB, UUID, TEXT, NUMERIC, public.offline_order_item[]
);
DROP FUNCTION IF EXISTS public.create_online_order(
    UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC,
    TEXT, UUID, JSONB, UUID, TEXT, NUMERIC, public.offline_order_item[], public.offline_order_item[]
);

CREATE OR REPLACE FUNCTION public.create_online_order(
    p_user_id UUID,
    p_status TEXT,
    p_total_amount NUMERIC(10, 2),
    p_subtotal NUMERIC(10, 2),
    p_taxable_amount NUMERIC(10, 2),
    p_gst_percentage NUMERIC(5, 2),
    p_gst_amount NUMERIC(10, 2),
    p_shipping_amount NUMERIC(10, 2),
    p_payment_method TEXT,
    p_shipping_address_id UUID,
    p_shipping_address JSONB,
    p_coupon_id UUID,
    p_coupon_code TEXT,
    p_discount_amount NUMERIC(10, 2),
    p_items public.offline_order_item[],
    p_freebie_items public.offline_order_item[] DEFAULT '{}'::public.offline_order_item[]
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_order_id UUID;
    v_item public.offline_order_item;
    v_current_stock INTEGER;
    v_reserved INTEGER;
BEGIN
    -- 1a. Verify and reserve stock for paid items
    FOREACH v_item IN ARRAY p_items
    LOOP
        SELECT stock, COALESCE(reserved_stock, 0) INTO v_current_stock, v_reserved
        FROM public.product_variants
        WHERE id = v_item.product_variant_id
        FOR UPDATE;

        IF v_current_stock IS NULL THEN
            RAISE EXCEPTION 'Product variant % not found', v_item.product_variant_id;
        END IF;

        IF (v_current_stock - v_reserved) < v_item.quantity THEN
            RAISE EXCEPTION 'Insufficient stock. Only % left.', (v_current_stock - v_reserved);
        END IF;

        UPDATE public.product_variants
        SET reserved_stock = v_reserved + v_item.quantity,
            reserved_until = now() + interval '15 minutes',
            updated_at = now()
        WHERE id = v_item.product_variant_id;
    END LOOP;

    -- 1b. Verify and reserve stock for freebie items atomically
    IF p_freebie_items IS NOT NULL AND array_length(p_freebie_items, 1) > 0 THEN
        FOREACH v_item IN ARRAY p_freebie_items
        LOOP
            SELECT stock, COALESCE(reserved_stock, 0) INTO v_current_stock, v_reserved
            FROM public.product_variants
            WHERE id = v_item.product_variant_id
            FOR UPDATE;

            IF v_current_stock IS NULL THEN
                RAISE EXCEPTION 'Freebie variant % not found', v_item.product_variant_id;
            END IF;

            IF (v_current_stock - v_reserved) < v_item.quantity THEN
                RAISE EXCEPTION 'Insufficient stock for selected free gift. Only % left.', (v_current_stock - v_reserved);
            END IF;

            UPDATE public.product_variants
            SET reserved_stock = v_reserved + v_item.quantity,
                reserved_until = now() + interval '15 minutes',
                updated_at = now()
            WHERE id = v_item.product_variant_id;
        END LOOP;
    END IF;

    -- 2. Create the order
    INSERT INTO public.orders (
        user_id,
        status,
        total_amount,
        subtotal,
        taxable_amount,
        gst_percentage,
        gst_amount,
        shipping_amount,
        payment_method,
        shipping_address_id,
        shipping_address,
        order_source,
        coupon_id,
        coupon_code,
        discount_amount
    ) VALUES (
        p_user_id,
        p_status,
        p_total_amount,
        p_subtotal,
        p_taxable_amount,
        p_gst_percentage,
        p_gst_amount,
        p_shipping_amount,
        p_payment_method,
        p_shipping_address_id,
        p_shipping_address,
        'online',
        p_coupon_id,
        p_coupon_code,
        p_discount_amount
    )
    RETURNING id INTO v_order_id;

    -- 3a. Insert paid order items
    FOREACH v_item IN ARRAY p_items
    LOOP
        INSERT INTO public.order_items (
            order_id,
            product_variant_id,
            quantity,
            unit_price,
            total_price,
            is_freebie
        ) VALUES (
            v_order_id,
            v_item.product_variant_id,
            v_item.quantity,
            v_item.unit_price,
            v_item.total_price,
            false
        );
    END LOOP;

    -- 3b. Insert ₹0 freebie order items
    IF p_freebie_items IS NOT NULL AND array_length(p_freebie_items, 1) > 0 THEN
        FOREACH v_item IN ARRAY p_freebie_items
        LOOP
            INSERT INTO public.order_items (
                order_id,
                product_variant_id,
                quantity,
                unit_price,
                total_price,
                is_freebie
            ) VALUES (
                v_order_id,
                v_item.product_variant_id,
                v_item.quantity,
                0,
                0,
                true
            );
        END LOOP;
    END IF;

    -- 4. Apply coupon usage if present
    IF p_coupon_id IS NOT NULL THEN
        INSERT INTO public.coupon_usages (
            coupon_id,
            user_id,
            order_id,
            discount_applied
        ) VALUES (
            p_coupon_id,
            p_user_id,
            v_order_id,
            p_discount_amount
        );
    END IF;

    RETURN jsonb_build_object('id', v_order_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_online_order(
    UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC,
    TEXT, UUID, JSONB, UUID, TEXT, NUMERIC, public.offline_order_item[], public.offline_order_item[]
) FROM public, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.create_online_order(
    UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC,
    TEXT, UUID, JSONB, UUID, TEXT, NUMERIC, public.offline_order_item[], public.offline_order_item[]
) TO service_role;

-- ─────────────────────────────────────────────────────────────────
-- 5. SAFE STOCK RELEASE FOR MULTI-ROW / FREEBIE ORDERS
-- ─────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.release_expired_stock_reservations()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    expired_order RECORD;
BEGIN
    FOR expired_order IN
        SELECT id
        FROM public.orders
        WHERE status = 'pending'
          AND created_at < now() - interval '15 minutes'
    LOOP
        UPDATE public.product_variants pv
        SET reserved_stock = GREATEST(0, pv.reserved_stock - agg.total_qty)
        FROM (
            SELECT product_variant_id, SUM(quantity) AS total_qty
            FROM public.order_items
            WHERE order_id = expired_order.id
            GROUP BY product_variant_id
        ) agg
        WHERE agg.product_variant_id = pv.id;

        UPDATE public.orders
        SET status = 'cancelled'
        WHERE id = expired_order.id;

        UPDATE public.payment_transactions
        SET status = 'failed',
            error_details = '{"reason": "payment_timeout", "message": "15-minute hold expired"}'::jsonb
        WHERE order_id = expired_order.id
          AND status = 'pending';
    END LOOP;
END;
$$;

-- ─────────────────────────────────────────────────────────────────
-- 6. EXCLUDE ₹0 FREEBIES FROM TOP PAID PRODUCTS ANALYTICS
-- ─────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_top_products(limit_count INT DEFAULT 5)
RETURNS TABLE (
    product_id UUID,
    total_units BIGINT,
    total_revenue NUMERIC
)
LANGUAGE sql
SET search_path = public
AS $$
    SELECT
        v.product_id,
        SUM(i.quantity) as total_units,
        SUM(i.total_price) as total_revenue
    FROM order_items i
    JOIN orders o ON i.order_id = o.id
    JOIN product_variants v ON i.product_variant_id = v.id
    WHERE o.status NOT IN ('cancelled', 'returned')
      AND COALESCE(i.is_freebie, false) = false
    GROUP BY v.product_id
    ORDER BY total_units DESC
    LIMIT limit_count;
$$;

REVOKE EXECUTE ON FUNCTION public.get_top_products(INT) FROM public, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.get_top_products(INT) TO service_role;

NOTIFY pgrst, 'reload schema';
