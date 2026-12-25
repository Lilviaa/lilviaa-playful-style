import threading
import time
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.core.exceptions import AppError

DEFAULT_FREEBIES_SLUG = "freebies"
DEFAULT_FREEBIES_NAME = "Freebies"
REQUIRED_QUANTITY = 2
REWARD_QUANTITY = 1

_CACHE_LOCK = threading.Lock()
_REWARD_CATEGORY_TTL_SECONDS = 300.0
_SETTINGS_TTL_SECONDS = 30.0

_reward_category_cache: Dict[str, Any] = {"expires_at": 0.0, "data": None}
_settings_cache: Dict[str, Any] = {"expires_at": 0.0, "data": None}


def invalidate_freebies_cache() -> None:
    """Clear in-memory Freebies caches after admin updates or category mutations."""
    with _CACHE_LOCK:
        _reward_category_cache["expires_at"] = 0.0
        _reward_category_cache["data"] = None
        _settings_cache["expires_at"] = 0.0
        _settings_cache["data"] = None


def get_reward_category(supabase) -> Optional[Dict[str, Any]]:
    """
    Return the canonical Freebies reward category (`id`, `name`, `slug`).
    Cached in-memory for 5 minutes to minimize redundant Supabase reads.
    """
    now = time.monotonic()
    with _CACHE_LOCK:
        if _reward_category_cache["expires_at"] > now:
            return _reward_category_cache["data"]

    cat_row: Optional[Dict[str, Any]] = None
    try:
        res = (
            supabase.table("categories")
            .select("id, name, slug, is_reward_only")
            .eq("is_reward_only", True)
            .limit(1)
            .execute()
        )
        if res.data:
            cat_row = res.data[0]
    except Exception:
        # Fallback if migration 032 hasn't been applied yet
        pass

    if not cat_row:
        try:
            res = (
                supabase.table("categories")
                .select("id, name, slug")
                .eq("slug", DEFAULT_FREEBIES_SLUG)
                .limit(1)
                .execute()
            )
            if res.data:
                cat_row = res.data[0]
        except Exception:
            cat_row = None

    with _CACHE_LOCK:
        _reward_category_cache["data"] = cat_row
        _reward_category_cache["expires_at"] = time.monotonic() + _REWARD_CATEGORY_TTL_SECONDS

    return cat_row


def get_reward_category_id(supabase) -> Optional[str]:
    cat = get_reward_category(supabase)
    return cat.get("id") if cat else None


def get_freebies_settings(supabase, bypass_cache: bool = False) -> Dict[str, Any]:
    """
    Fetch the singleton Freebies offer settings joined with category metadata.
    Gracefully returns a disabled default if migration 032 has not run yet.
    """
    now = time.monotonic()
    if not bypass_cache:
        with _CACHE_LOCK:
            if _settings_cache["expires_at"] > now and _settings_cache["data"] is not None:
                return _settings_cache["data"]

    reward_cat = get_reward_category(supabase)
    default_payload: Dict[str, Any] = {
        "enabled": False,
        "eligible_category_id": None,
        "eligible_category_slug": "",
        "eligible_category_name": "",
        "required_quantity": REQUIRED_QUANTITY,
        "reward_category_id": reward_cat.get("id") if reward_cat else None,
        "reward_category_slug": reward_cat.get("slug", DEFAULT_FREEBIES_SLUG) if reward_cat else DEFAULT_FREEBIES_SLUG,
        "reward_category_name": reward_cat.get("name", DEFAULT_FREEBIES_NAME) if reward_cat else DEFAULT_FREEBIES_NAME,
        "reward_quantity": REWARD_QUANTITY,
        "allow_duplicate_freebies": True,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }

    try:
        res = (
            supabase.table("freebies_settings")
            .select(
                "id, enabled, eligible_category_id, required_quantity, reward_category_id, "
                "reward_quantity, allow_duplicate_freebies, updated_at, "
                "eligible_category:categories!eligible_category_id(id, name, slug), "
                "reward_category:categories!reward_category_id(id, name, slug)"
            )
            .limit(1)
            .execute()
        )
        if res.data:
            row = res.data[0]
            eligible_cat = row.get("eligible_category") or {}
            reward_joined = row.get("reward_category") or reward_cat or {}
            payload = {
                "enabled": bool(row.get("enabled", False)),
                "eligible_category_id": row.get("eligible_category_id"),
                "eligible_category_slug": eligible_cat.get("slug") or "",
                "eligible_category_name": eligible_cat.get("name") or "",
                "required_quantity": int(row.get("required_quantity") or REQUIRED_QUANTITY),
                "reward_category_id": row.get("reward_category_id") or (reward_cat.get("id") if reward_cat else None),
                "reward_category_slug": reward_joined.get("slug") or DEFAULT_FREEBIES_SLUG,
                "reward_category_name": reward_joined.get("name") or DEFAULT_FREEBIES_NAME,
                "reward_quantity": int(row.get("reward_quantity") or REWARD_QUANTITY),
                "allow_duplicate_freebies": bool(
                    True if row.get("allow_duplicate_freebies") is None else row.get("allow_duplicate_freebies")
                ),
                "updated_at": row.get("updated_at") or default_payload["updated_at"],
            }
        else:
            payload = default_payload
    except Exception:
        payload = default_payload

    with _CACHE_LOCK:
        _settings_cache["data"] = payload
        _settings_cache["expires_at"] = time.monotonic() + _SETTINGS_TTL_SECONDS

    return payload


def update_freebies_settings(
    supabase,
    *,
    enabled: bool,
    eligible_category_id: Optional[str],
    eligible_category_slug: Optional[str],
    allow_duplicate_freebies: Optional[bool],
    updated_by: Optional[str],
) -> Dict[str, Any]:
    """Persist singleton Freebies settings after validating category constraints."""
    reward_cat = get_reward_category(supabase)
    if not reward_cat:
        raise AppError(
            "Default 'Freebies' category does not exist in database. Run migration 032_freebies.sql first.",
            status_code=500,
        )

    reward_cat_id = reward_cat["id"]
    resolved_eligible_id = eligible_category_id

    if not resolved_eligible_id and eligible_category_slug:
        cat_res = (
            supabase.table("categories")
            .select("id, slug, is_reward_only")
            .eq("slug", eligible_category_slug.strip().lower())
            .limit(1)
            .execute()
        )
        if not cat_res.data:
            raise AppError("Selected eligible category was not found.", status_code=400)
        resolved_eligible_id = cat_res.data[0]["id"]

    if enabled and not resolved_eligible_id:
        raise AppError("An eligible category must be selected when enabling Freebies.", status_code=400)

    if resolved_eligible_id:
        cat_check = (
            supabase.table("categories")
            .select("id, slug, is_reward_only")
            .eq("id", resolved_eligible_id)
            .limit(1)
            .execute()
        )
        if not cat_check.data:
            raise AppError("Selected eligible category was not found.", status_code=400)
        cat_row = cat_check.data[0]
        if (
            resolved_eligible_id == reward_cat_id
            or cat_row.get("is_reward_only") is True
            or (cat_row.get("slug") or "").strip().lower() == DEFAULT_FREEBIES_SLUG
        ):
            raise AppError(
                "The Freebies reward category cannot be selected as the eligible purchase category.",
                status_code=400,
            )

    upsert_payload: Dict[str, Any] = {
        "singleton_key": True,
        "enabled": enabled,
        "eligible_category_id": resolved_eligible_id,
        "required_quantity": REQUIRED_QUANTITY,
        "reward_category_id": reward_cat_id,
        "reward_quantity": REWARD_QUANTITY,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if allow_duplicate_freebies is not None:
        upsert_payload["allow_duplicate_freebies"] = allow_duplicate_freebies
    if updated_by:
        upsert_payload["updated_by"] = updated_by

    try:
        supabase.table("freebies_settings").upsert(upsert_payload, on_conflict="singleton_key").execute()
    except Exception as e:
        raise AppError(f"Failed to save Freebies settings: {str(e)}", status_code=500)

    invalidate_freebies_cache()
    return get_freebies_settings(supabase, bypass_cache=True)


def _compute_variant_effective_price(variant: Dict[str, Any], now: datetime) -> float:
    prod = variant.get("products") or {}
    base_price = float(prod.get("base_price") or 0)
    sale_price = prod.get("sale_price")
    is_sale_active = False

    if sale_price is not None and float(sale_price) > 0:
        is_sale_active = True
        sale_start_str = prod.get("sale_start")
        sale_end_str = prod.get("sale_end")
        if sale_start_str:
            sale_start = datetime.fromisoformat(sale_start_str.replace("Z", "+00:00"))
            if now < sale_start:
                is_sale_active = False
        if sale_end_str:
            sale_end = datetime.fromisoformat(sale_end_str.replace("Z", "+00:00"))
            if now > sale_end:
                is_sale_active = False

    price_override = variant.get("price_override")
    if price_override is not None:
        if is_sale_active and base_price > 0:
            return float(int(float(price_override) * (float(sale_price) / base_price)))
        return float(price_override)

    return float(sale_price) if is_sale_active else base_price


def is_freebies_product_row(prod: Optional[Dict[str, Any]], reward_category_id: Optional[str]) -> bool:
    if not prod:
        return False
    if reward_category_id and prod.get("category_id") == reward_category_id:
        return True
    cat = prod.get("category") or {}
    if isinstance(cat, dict):
        if cat.get("is_reward_only") is True:
            return True
        if (cat.get("slug") or "").strip().lower() == DEFAULT_FREEBIES_SLUG:
            return True
    return False


def calculate_allowed_freebies(eligible_quantity: int) -> int:
    if eligible_quantity <= 0:
        return 0
    return (eligible_quantity // REQUIRED_QUANTITY) * REWARD_QUANTITY


def validate_and_prune_freebies(
    supabase,
    paid_items: List[Dict[str, Any]],
    freebie_items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Reconcile cart paid items and requested freebies using FIFO pruning & live stock.
    Used by POST /api/v1/freebies/validate.
    """
    settings = get_freebies_settings(supabase)
    enabled = bool(settings.get("enabled"))
    eligible_category_id = settings.get("eligible_category_id")
    reward_category_id = settings.get("reward_category_id")
    allow_duplicates = bool(settings.get("allow_duplicate_freebies", True))

    if not enabled or not eligible_category_id or not reward_category_id:
        removed = [
            {
                "id": fi.get("id"),
                "product_variant_id": fi["product_variant_id"],
                "quantity": int(fi.get("quantity") or 1),
                "unit_price": 0.0,
                "reason": "offer_disabled",
            }
            for fi in freebie_items
        ]
        return {
            "enabled": False,
            "eligible_quantity": 0,
            "allowed_freebies": 0,
            "selected_freebies_quantity": 0,
            "remaining_freebies": 0,
            "valid_freebie_items": [],
            "removed_freebie_items": removed,
            "message": "Your free gifts have been updated based on your cart." if removed else None,
        }

    all_variant_ids = list(
        {
            *(it["product_variant_id"] for it in paid_items if it.get("product_variant_id")),
            *(fi["product_variant_id"] for fi in freebie_items if fi.get("product_variant_id")),
        }
    )
    variant_map: Dict[str, Dict[str, Any]] = {}
    if all_variant_ids:
        v_res = (
            supabase.table("product_variants")
            .select(
                "id, product_id, stock, reserved_stock, price_override, "
                "products(id, status, category_id, base_price, sale_price, sale_start, sale_end)"
            )
            .in_("id", all_variant_ids)
            .execute()
        )
        variant_map = {v["id"]: v for v in (v_res.data or [])}

    now = datetime.now(timezone.utc)
    eligible_quantity = 0
    for it in paid_items:
        qty = int(it.get("quantity") or 0)
        if qty <= 0:
            continue
        v = variant_map.get(it.get("product_variant_id", ""))
        if not v:
            continue
        prod = v.get("products") or {}
        if prod.get("status") != "published":
            continue
        if prod.get("category_id") == reward_category_id:
            continue
        if prod.get("category_id") != eligible_category_id:
            continue
        if _compute_variant_effective_price(v, now) <= 0:
            continue
        eligible_quantity += qty

    allowed_freebies = calculate_allowed_freebies(eligible_quantity)

    valid_items: List[Dict[str, Any]] = []
    removed_items: List[Dict[str, Any]] = []
    used_qty = 0
    used_stock_by_variant: Dict[str, int] = defaultdict(int)
    used_products: set[str] = set()

    for fi in freebie_items:
        vid = fi.get("product_variant_id", "")
        qty = max(1, int(fi.get("quantity") or 1))
        v = variant_map.get(vid)
        prod = (v or {}).get("products") or {}

        reason: Optional[str] = None
        if not v or prod.get("status") != "published" or prod.get("category_id") != reward_category_id:
            reason = "invalid_selection"
        elif not allow_duplicates and prod.get("id") in used_products:
            reason = "duplicate_not_allowed"
        elif used_qty + qty > allowed_freebies:
            reason = "eligibility_lost"
        else:
            available = max(0, int(v.get("stock") or 0) - int(v.get("reserved_stock") or 0))
            if used_stock_by_variant[vid] + qty > available:
                reason = "out_of_stock"

        if reason:
            removed_items.append(
                {
                    "id": fi.get("id"),
                    "product_variant_id": vid,
                    "quantity": qty,
                    "unit_price": 0.0,
                    "reason": reason,
                }
            )
            continue

        used_qty += qty
        used_stock_by_variant[vid] += qty
        if prod.get("id"):
            used_products.add(prod["id"])
        valid_items.append(
            {
                "id": fi.get("id"),
                "product_variant_id": vid,
                "quantity": qty,
                "unit_price": 0.0,
                "reason": None,
            }
        )

    return {
        "enabled": True,
        "eligible_quantity": eligible_quantity,
        "allowed_freebies": allowed_freebies,
        "selected_freebies_quantity": used_qty,
        "remaining_freebies": max(0, allowed_freebies - used_qty),
        "valid_freebie_items": valid_items,
        "removed_freebie_items": removed_items,
        "message": "Your free gifts have been updated based on your cart." if removed_items else None,
    }


def validate_order_freebies(
    supabase,
    paid_variant_map: Dict[str, Dict[str, Any]],
    paid_items: List[Any],
    freebie_items: List[Any],
    now: datetime,
) -> List[Dict[str, Any]]:
    """
    Strictly validate freebie selections during POST /api/v1/orders/.
    Returns aggregated freebie items ready for the create_online_order RPC:
    [{"product_variant_id": ..., "quantity": ..., "unit_price": 0.0, "total_price": 0.0}, ...]
    """
    if not freebie_items:
        return []

    settings = get_freebies_settings(supabase)
    reward_category_id = settings.get("reward_category_id")
    eligible_category_id = settings.get("eligible_category_id")

    if not settings.get("enabled") or not eligible_category_id or not reward_category_id:
        raise AppError("The Freebies offer is not currently active.", status_code=400)

    # Calculate eligible paid quantity strictly from server-verified variant/product records
    eligible_quantity = 0
    for item in paid_items:
        v_data = paid_variant_map.get(item.product_variant_id)
        if not v_data:
            continue
        prod = v_data.get("products") or {}
        if prod.get("status") != "published":
            continue
        if prod.get("category_id") == reward_category_id:
            continue
        if prod.get("category_id") != eligible_category_id:
            continue
        if item.unit_price <= 0:
            continue
        eligible_quantity += item.quantity

    allowed_freebies = calculate_allowed_freebies(eligible_quantity)
    requested_total = sum(fi.quantity for fi in freebie_items)

    if requested_total > allowed_freebies:
        raise AppError(
            f"You are eligible for up to {allowed_freebies} free gift(s), but {requested_total} were requested.",
            status_code=400,
        )

    freebie_variant_ids = list({fi.product_variant_id for fi in freebie_items})
    fb_res = (
        supabase.table("product_variants")
        .select("id, product_id, stock, reserved_stock, products(id, name, status, category_id)")
        .in_("id", freebie_variant_ids)
        .execute()
    )
    fb_map = {v["id"]: v for v in (fb_res.data or [])}

    allow_duplicates = bool(settings.get("allow_duplicate_freebies", True))
    aggregated_qty: Dict[str, int] = defaultdict(int)
    seen_products: set[str] = set()

    for fi in freebie_items:
        if fi.quantity <= 0:
            raise AppError("Free gift quantity must be at least 1.", status_code=400)
        v_data = fb_map.get(fi.product_variant_id)
        if not v_data:
            raise AppError("Selected free gift variant was not found.", status_code=400)
        prod = v_data.get("products") or {}
        if prod.get("status") != "published":
            raise AppError("One of your selected free gifts is no longer available.", status_code=400)
        if prod.get("category_id") != reward_category_id:
            raise AppError("Selected free gift does not belong to the Freebies category.", status_code=400)
        if not allow_duplicates and prod.get("id") in seen_products:
            raise AppError("Duplicate free gift selections are not allowed.", status_code=400)
        if prod.get("id"):
            seen_products.add(prod["id"])
        aggregated_qty[fi.product_variant_id] += fi.quantity

    # Verify combined requested stock per variant against live available stock
    rpc_freebie_items: List[Dict[str, Any]] = []
    for vid, qty in aggregated_qty.items():
        v_data = fb_map[vid]
        available = max(0, int(v_data.get("stock") or 0) - int(v_data.get("reserved_stock") or 0))
        prod_name = (v_data.get("products") or {}).get("name") or "free gift"
        if qty > available:
            raise AppError(
                f"Insufficient stock for selected free gift '{prod_name}'. Only {available} left.",
                status_code=409,
            )
        rpc_freebie_items.append(
            {
                "product_variant_id": vid,
                "quantity": qty,
                "unit_price": 0.0,
                "total_price": 0.0,
            }
        )

    return rpc_freebie_items
