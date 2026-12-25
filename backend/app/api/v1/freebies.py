from typing import List
from fastapi import APIRouter, Depends, Request, Response

from app.api.dependencies import require_admin
from app.api.v1.products import map_product
from app.core.limiter import PreAuthRateLimit, get_admin_id, limiter
from app.db.supabase import get_supabase
from app.models.freebies import (
    FreebiesSettingsResponse,
    FreebiesSettingsUpdate,
    ValidateFreebiesRequest,
    ValidateFreebiesResponse,
)
from app.models.public_product import PublicProductResponse
from app.services.freebies_service import (
    get_freebies_settings,
    get_reward_category_id,
    update_freebies_settings,
    validate_and_prune_freebies,
)

router = APIRouter()


@router.get(
    "/settings",
    response_model=FreebiesSettingsResponse,
    dependencies=[Depends(PreAuthRateLimit("120/minute"))],
)
@limiter.limit("120/minute")
def read_freebies_settings(request: Request, response: Response):
    """Fetch current Buy 2, Get 1 Free offer configuration."""
    supabase = get_supabase()
    settings = get_freebies_settings(supabase)
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=30"
    return settings


@router.put(
    "/settings",
    response_model=FreebiesSettingsResponse,
    dependencies=[Depends(PreAuthRateLimit("30/minute")), Depends(require_admin)],
)
@limiter.limit("30/minute", key_func=get_admin_id)
def save_freebies_settings(
    body: FreebiesSettingsUpdate,
    request: Request,
    response: Response,
    admin_user: dict = Depends(require_admin),
):
    """Admin/Owner: Update Freebies offer enabled state and eligible category."""
    supabase = get_supabase()
    updated = update_freebies_settings(
        supabase,
        enabled=body.enabled,
        eligible_category_id=body.eligible_category_id,
        eligible_category_slug=body.eligible_category_slug,
        allow_duplicate_freebies=body.allow_duplicate_freebies,
        updated_by=admin_user.get("sub"),
    )
    response.headers["Cache-Control"] = "private, no-store"
    return updated


@router.get(
    "/products",
    response_model=List[PublicProductResponse],
    dependencies=[Depends(PreAuthRateLimit("120/minute"))],
)
@limiter.limit("120/minute")
def get_freebies_products(request: Request, response: Response):
    """Fetch only published products belonging to the dedicated Freebies reward category."""
    supabase = get_supabase()
    reward_category_id = get_reward_category_id(supabase)
    if not reward_category_id:
        response.headers["Cache-Control"] = "public, max-age=60, stale-while-revalidate=30"
        return []

    result = (
        supabase.table("products")
        .select(
            "id, slug, name, base_price, sale_price, sale_start, sale_end, "
            "gender, age_range, description, fabric, wash_care, tag, category_id, "
            "category:categories(slug), product_images(url, sort_order), "
            "product_variants(id, size, sku, stock, reserved_stock, price_override)"
        )
        .eq("status", "published")
        .eq("category_id", reward_category_id)
        .order("created_at", desc=True)
        .execute()
    )

    response.headers["Cache-Control"] = "public, max-age=60, stale-while-revalidate=30"
    return [map_product(row) for row in (result.data or [])]


@router.post(
    "/validate",
    response_model=ValidateFreebiesResponse,
    dependencies=[Depends(PreAuthRateLimit("120/minute"))],
)
@limiter.limit("60/minute")
def validate_freebies_cart(body: ValidateFreebiesRequest, request: Request, response: Response):
    """Validate eligible cart/buy-now quantities and prune excess or out-of-stock gifts (FIFO)."""
    supabase = get_supabase()
    result = validate_and_prune_freebies(
        supabase,
        paid_items=[it.model_dump() for it in body.items],
        freebie_items=[fi.model_dump() for fi in body.freebie_items],
    )
    response.headers["Cache-Control"] = "private, no-store"
    return result
