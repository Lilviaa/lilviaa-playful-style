from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from typing import List
from app.models.category import CategoryCreate, CategoryUpdate, CategoryResponse
from app.db.supabase import get_supabase
from app.api.dependencies import require_admin
from app.core.exceptions import AppError
from app.core.limiter import limiter, PreAuthRateLimit, get_admin_id
from app.services.freebies_service import DEFAULT_FREEBIES_SLUG, invalidate_freebies_cache

router = APIRouter()

# ──────────────────────────────────────────
# Public Routes
# ──────────────────────────────────────────

@router.get("", response_model=List[CategoryResponse], dependencies=[Depends(PreAuthRateLimit("120/minute"))])
@limiter.limit("120/minute")
def get_categories(
    request: Request,
    response: Response,
    include_reward: bool = Query(False, description="Include reward-only categories such as Freebies"),
):
    """Fetch categories ordered by sort_order (excludes Freebies reward category by default)."""
    supabase = get_supabase()
    query = supabase.table("categories").select("*").order("sort_order")

    if not include_reward:
        try:
            result = query.eq("is_reward_only", False).neq("slug", DEFAULT_FREEBIES_SLUG).execute()
            rows = result.data or []
        except Exception:
            # Fallback if migration 032 hasn't added is_reward_only yet
            result = supabase.table("categories").select("*").neq("slug", DEFAULT_FREEBIES_SLUG).order("sort_order").execute()
            rows = result.data or []
        response.headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=60"
        return rows

    result = query.execute()
    response.headers["Cache-Control"] = "private, no-store"
    return result.data or []


# ──────────────────────────────────────────
# Admin Routes
# ──────────────────────────────────────────

@router.post("", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(PreAuthRateLimit("30/minute")), Depends(require_admin)])
@limiter.limit("30/minute", key_func=get_admin_id)
def create_category(category: CategoryCreate, request: Request):
    """Create a new category (Admin only)."""
    supabase = get_supabase()
    try:
        result = supabase.table("categories").insert(category.model_dump()).execute()
        if not result.data:
            raise AppError("Failed to create category")
        invalidate_freebies_cache()
        return result.data[0]
    except Exception as e:
        if "categories_slug_key" in str(e):
            raise AppError("A category with this slug already exists", status_code=400)
        raise AppError(f"Error creating category: {str(e)}")

@router.put("/{category_id}", response_model=CategoryResponse, dependencies=[Depends(PreAuthRateLimit("30/minute")), Depends(require_admin)])
@limiter.limit("30/minute", key_func=get_admin_id)
def update_category(category_id: str, updates: CategoryUpdate, request: Request):
    """Update a category (Admin only)."""
    supabase = get_supabase()
    update_data = {k: v for k, v in updates.model_dump(exclude_unset=True).items()}
    if not update_data:
        raise AppError("No fields to update", status_code=400)

    existing_res = supabase.table("categories").select("id, slug, is_reward_only").eq("id", category_id).limit(1).execute()
    if not existing_res.data:
        raise AppError("Category not found", status_code=404)
    existing = existing_res.data[0]
    is_reward = existing.get("is_reward_only") is True or (existing.get("slug") or "").strip().lower() == DEFAULT_FREEBIES_SLUG
    if is_reward and "slug" in update_data and update_data["slug"] != existing.get("slug"):
        raise AppError("Cannot change slug of the dedicated Freebies reward category", status_code=400)
        
    try:
        result = supabase.table("categories").update(update_data).eq("id", category_id).execute()
        if not result.data:
            raise AppError("Category not found", status_code=404)
        invalidate_freebies_cache()
        return result.data[0]
    except AppError:
        raise
    except Exception as e:
        if "categories_slug_key" in str(e):
            raise AppError("A category with this slug already exists", status_code=400)
        raise AppError(f"Error updating category: {str(e)}")

@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(PreAuthRateLimit("30/minute")), Depends(require_admin)])
@limiter.limit("30/minute", key_func=get_admin_id)
def delete_category(category_id: str, request: Request):
    """Delete a category (Admin only). Reward-only Freebies category cannot be deleted."""
    supabase = get_supabase()
    existing_res = supabase.table("categories").select("id, slug, is_reward_only").eq("id", category_id).limit(1).execute()
    if existing_res.data:
        existing = existing_res.data[0]
        if existing.get("is_reward_only") is True or (existing.get("slug") or "").strip().lower() == DEFAULT_FREEBIES_SLUG:
            raise AppError("Cannot delete the dedicated Freebies reward category.", status_code=400)
    supabase.table("categories").delete().eq("id", category_id).execute()
    invalidate_freebies_cache()
    return
