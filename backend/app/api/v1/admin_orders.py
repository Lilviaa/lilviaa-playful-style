from fastapi import APIRouter, Depends, Query, Request, BackgroundTasks
from pydantic import BaseModel
from typing import Optional, List
from app.api.dependencies import require_admin
from app.db.supabase import get_supabase
from app.core.exceptions import AppError
from app.core.limiter import limiter, PreAuthRateLimit, get_admin_id

router = APIRouter()


class StatusUpdate(BaseModel):
    status: str
    courier_name: Optional[str] = None
    tracking_number: Optional[str] = None

class TrackingUpdate(BaseModel):
    tracking_number: str
    courier_name: Optional[str] = None

class CallConfirmedUpdate(BaseModel):
    call_confirmed: bool


@router.get("", dependencies=[Depends(PreAuthRateLimit("60/minute")), Depends(require_admin)])
@limiter.limit("60/minute", key_func=get_admin_id)
def list_orders(
    request: Request,
    status: Optional[str] = Query(None),
    payment_method: Optional[str] = Query(None, alias="paymentMethod"),
    source: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    timeframe: Optional[str] = Query(None),
    date: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100)
):
    supabase = get_supabase()

    query = supabase.table("orders") \
        .select("*, order_items(*, product_variants(size, sku, products(name, slug, product_images(url)))), addresses(*), payment_transactions(status, razorpay_payment_id)", count="exact") \
        .order("created_at", desc=True)

    if status and status != "all":
        query = query.eq("status", status)
    if payment_method and payment_method != "all":
        query = query.eq("payment_method", payment_method)
    if source and source != "all":
        query = query.eq("order_source", source)

    from datetime import datetime, timedelta, timezone
    
    # Date overrides timeframe
    if date:
        try:
            # Assumes YYYY-MM-DD
            dt = datetime.strptime(date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            start_of_day = dt.isoformat()
            end_of_day = (dt + timedelta(days=1)).isoformat()
            query = query.gte("created_at", start_of_day).lt("created_at", end_of_day)
        except ValueError:
            pass
    elif timeframe == "in_process":
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
        query = query.lt("created_at", cutoff).in_("status", ["processing", "confirmed", "packed", "shipped"])
    elif timeframe == "recent":
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
        query = query.gte("created_at", cutoff)
    # if timeframe == "all" or None, do nothing

        
    if search:
        import uuid
        is_uuid = False
        try:
            uuid.UUID(search)
            is_uuid = True
        except ValueError:
            pass
            
        if is_uuid:
            query = query.eq("id", search)
        elif search.upper().startswith("ORD-LIL-") or search.upper().startswith("ORD-LV-"):
            clean_term = search.upper().replace("ORD-LIL-", "").replace("ORD-LV-", "")
            query = query.or_(f"display_id.ilike.%{search.upper()}%,display_id.ilike.%{clean_term}%")
        elif search.isdigit():
            # Could be searching for the numeric part of display_id or a phone number
            query = query.or_(f"display_id.ilike.%{search}%,shipping_address->>full_name.ilike.%{search}%,shipping_address->>phone.ilike.%{search}%")
        else:
            # Search by customer name or phone instead of ID
            query = query.or_(f"shipping_address->>full_name.ilike.%{search}%,shipping_address->>phone.ilike.%{search}%")

    start_idx = (page - 1) * limit
    end_idx = start_idx + limit - 1
    
    query = query.range(start_idx, end_idx)

    res = query.execute()
    orders = res.data or []
    total_count = res.count or 0

    # Transform to match frontend Order interface
    result = []
    for o in orders:
        addr = o.get("addresses") or {}
        items_raw = o.get("order_items") or []
        txns = o.get("payment_transactions") or []

        # Determine payment status from transactions
        payment_status = "pending"
        for tx in txns:
            if tx.get("status") == "successful":
                payment_status = "paid"
                break
            elif tx.get("status") == "failed":
                payment_status = "failed"

        # Build items
        items = []
        for oi in items_raw:
            variant = oi.get("product_variants") or {}
            product = variant.get("products") or {}
            images = product.get("product_images") or []
            image_url = images[0].get("url") if images and isinstance(images, list) and len(images) > 0 else ""
            
            items.append({
                "id": oi["id"],
                "order_id": oi["order_id"],
                "product_id": variant.get("product_id", ""),
                "variant_id": oi["product_variant_id"],
                "product_name_snapshot": product.get("name", "Unknown"),
                "product_image_snapshot": image_url,
                "size": variant.get("size", ""),
                "sku": variant.get("sku", ""),
                "quantity": oi["quantity"],
                "price_at_purchase": float(oi["unit_price"]),
                "is_freebie": bool(oi.get("is_freebie", False)),
            })

        addr_snap = o.get("shipping_address") or {}
        
        order_num = o.get("order_number")
        raw_did = o.get("display_id")
        if order_num:
            formatted_did = f"ORD-LIL-{int(order_num):04d}"
        elif raw_did and str(raw_did).startswith("ORD-LV-"):
            formatted_did = str(raw_did).replace("ORD-LV-", "ORD-LIL-")
        else:
            formatted_did = raw_did

        order_obj = {
            "id": o["id"],
            "display_id": formatted_did,
            "order_number": order_num,
            "customer_id": o.get("user_id"),
            "status": o["status"],
            "payment_method": o["payment_method"],
            "payment_status": payment_status,
            "subtotal": float(o["total_amount"]) - float(o.get("shipping_amount", 0)) + float(o.get("discount_amount", 0)),
            "discount": float(o.get("discount_amount", 0)),
            "shipping_fee": float(o.get("shipping_amount", 0)),
            "total": float(o["total_amount"]),
            "shipping_address": {
                "fullName": addr_snap.get("full_name") or addr.get("full_name") or o.get("offline_customer_name") or "Customer",
                "email": addr_snap.get("email") or "",
                "phone": addr_snap.get("phone") or addr.get("phone") or o.get("offline_customer_phone") or "",
                "address": addr_snap.get("address") or addr.get("address", ""),
                "city": addr_snap.get("city") or addr.get("city", ""),
                "state": addr_snap.get("state") or addr.get("state", ""),
                "zip": addr_snap.get("zip") or addr.get("zip", ""),
            },
            "tracking_number": o.get("tracking_number"),
            "courier_name": o.get("courier_name"),
            "awb_code": o.get("awb_code"),
            "call_confirmed": o.get("call_confirmed", False),
            "order_source": o.get("order_source", "online"),
            "created_at": o["created_at"],
            "items": items,
        }

        result.append(order_obj)

    return {
        "orders": result,
        "total": total_count,
        "page": page,
        "limit": limit
    }


@router.patch("/{order_id}/status", dependencies=[Depends(PreAuthRateLimit("30/minute")), Depends(require_admin)])
@limiter.limit("30/minute", key_func=get_admin_id)
def update_order_status(order_id: str, body: StatusUpdate, request: Request, background_tasks: BackgroundTasks):
    supabase = get_supabase()

    # "Delivered" is no longer a valid status — use Shipped as final step
    if body.status == "delivered":
        raise AppError("'Delivered' is no longer a valid order status. Use 'shipped' as the final step.", status_code=400)

    # Verify order exists
    order_res = supabase.table("orders").select("id, status, payment_method, call_confirmed, courier_name, tracking_number").eq("id", order_id).execute()
    if not order_res.data:
        raise AppError("Order not found", status_code=404)

    order = order_res.data[0]
    old_status = order["status"]

    # COD orders must be call-confirmed before packing
    if body.status == "packed" and order["payment_method"] == "cod" and not order.get("call_confirmed", False):
        raise AppError("COD orders require call confirmation before packing.", status_code=400)

    # When marking as shipped, Courier Partner and Tracking Number are required
    if body.status == "shipped" and old_status != "shipped":
        effective_courier = body.courier_name or order.get("courier_name")
        effective_tracking = body.tracking_number or order.get("tracking_number")
        if not effective_courier or not str(effective_courier).strip():
            raise AppError("Courier Partner (e.g. ST Courier, DTDC) is required before marking as shipped.", status_code=400)
        if not effective_tracking or not str(effective_tracking).strip():
            raise AppError("Tracking Number is required before marking as shipped.", status_code=400)

    update_fields = {"status": body.status}
    if body.courier_name:
        update_fields["courier_name"] = str(body.courier_name).strip()
    if body.tracking_number:
        update_fields["tracking_number"] = str(body.tracking_number).strip()

    supabase.table("orders").update(update_fields).eq("id", order_id).execute()

    # WhatsApp: notify customer when status transitions TO "shipped" (duplicate guard)
    if body.status == "shipped" and old_status != "shipped":
        try:
            from app.services.whatsapp import send_order_shipped_update
            full_order_res = supabase.table("orders").select(
                "*, addresses(*), order_items(*, product_variants(*, products(*)))"
            ).eq("id", order_id).execute()
            if full_order_res.data:
                background_tasks.add_task(send_order_shipped_update, full_order_res.data[0])
        except Exception as e:
            import logging
            logging.getLogger(__name__).error(f"Failed to send shipped WA for {order_id}: {e}")

    return {
        "id": order_id, 
        "status": body.status,
        "courier_name": update_fields.get("courier_name") or order.get("courier_name"),
        "tracking_number": update_fields.get("tracking_number") or order.get("tracking_number"),
    }


@router.patch("/{order_id}/tracking", dependencies=[Depends(PreAuthRateLimit("30/minute")), Depends(require_admin)])
@limiter.limit("30/minute", key_func=get_admin_id)
def update_tracking(order_id: str, body: TrackingUpdate, request: Request):
    supabase = get_supabase()
    order_res = supabase.table("orders").select("id").eq("id", order_id).execute()
    if not order_res.data:
        raise AppError("Order not found", status_code=404)

    update_data = {"tracking_number": body.tracking_number}
    if body.courier_name:
        update_data["courier_name"] = body.courier_name

    supabase.table("orders").update(update_data).eq("id", order_id).execute()
    return {"id": order_id, "tracking_number": body.tracking_number, "courier_name": body.courier_name}


@router.patch("/{order_id}/call-confirmed", dependencies=[Depends(PreAuthRateLimit("30/minute")), Depends(require_admin)])
@limiter.limit("30/minute", key_func=get_admin_id)
def update_call_confirmed(order_id: str, body: CallConfirmedUpdate, request: Request):
    supabase = get_supabase()
    order_res = supabase.table("orders").select("id").eq("id", order_id).execute()
    if not order_res.data:
        raise AppError("Order not found", status_code=404)

    supabase.table("orders").update({"call_confirmed": body.call_confirmed}).eq("id", order_id).execute()
    return {"id": order_id, "call_confirmed": body.call_confirmed}


# ---------------------------------------------------------------------------
# Shiprocket Integration Endpoints
# ---------------------------------------------------------------------------

@router.post("/{order_id}/push-shiprocket", dependencies=[Depends(PreAuthRateLimit("20/minute")), Depends(require_admin)])
@limiter.limit("20/minute", key_func=get_admin_id)
async def push_order_to_shiprocket(order_id: str, request: Request, background_tasks: BackgroundTasks):
    """Manually push/retry an order to Shiprocket."""
    # Shiprocket disabled — see SHIPROCKET_ENABLED flag. Re-enable by setting to true.
    from app.services.shiprocket import is_shiprocket_enabled
    if not is_shiprocket_enabled():
        return {"message": "Shiprocket is disabled. Set SHIPROCKET_ENABLED=true to re-enable."}

    try:
        from app.services.shiprocket import automate_shiprocket_fulfillment
    except ImportError:
        raise AppError("Shiprocket automation is not yet available. The automate_shiprocket_fulfillment function has not been deployed.", 501)

    supabase = get_supabase()
    
    # 1. Fetch Order Details
    order_res = supabase.table("orders").select("*").eq("id", order_id).execute()
    
    if not order_res.data:
        raise AppError("Order not found", 404)
        
    order = order_res.data[0]
    
    # 2. Reset error state if any, and trigger task
    supabase.table("orders").update({
        "tracking_status": "PROCESSING",
        "shiprocket_error": None
    }).eq("id", order_id).execute()
    
    background_tasks.add_task(automate_shiprocket_fulfillment, order_id)
    
    return {"message": "Shiprocket automated fulfillment triggered.", "shiprocket_order_id": order.get("shiprocket_order_id")}


@router.post("/{order_id}/generate-awb", dependencies=[Depends(PreAuthRateLimit("20/minute")), Depends(require_admin)])
@limiter.limit("20/minute", key_func=get_admin_id)
async def generate_order_awb(order_id: str, request: Request):
    """Manually generate AWB/assign courier for an order pushed to Shiprocket."""
    # Shiprocket disabled — see SHIPROCKET_ENABLED flag. Re-enable by setting to true.
    from app.services.shiprocket import is_shiprocket_enabled
    if not is_shiprocket_enabled():
        return {"message": "Shiprocket is disabled. Set SHIPROCKET_ENABLED=true to re-enable."}

    from app.services.shiprocket import generate_awb
    supabase = get_supabase()
    
    order_res = supabase.table("orders").select("shiprocket_shipment_id, awb_code").eq("id", order_id).execute()
    if not order_res.data:
        raise AppError("Order not found", 404)
        
    order = order_res.data[0]
    shipment_id = order.get("shiprocket_shipment_id")
    
    if not shipment_id:
        raise AppError("Order has not been pushed to Shiprocket yet.", 400)
    if order.get("awb_code"):
        raise AppError("AWB already generated for this order.", 400)
        
    res_data = await generate_awb(shipment_id)
    
    response_payload = res_data.get("response", {})
    data_payload = response_payload.get("data", {})
    awb_code = data_payload.get("awb_code") or response_payload.get("awb_code") or res_data.get("awb_code")
    courier_name = data_payload.get("courier_name") or response_payload.get("courier_name") or res_data.get("courier_name")
    
    if not awb_code:
        raise AppError(f"Shiprocket did not return AWB. Full response: {res_data}", 500)
        
    # Update DB
    supabase.table("orders").update({
        "awb_code": awb_code,
        "courier_name": courier_name,
        "tracking_status": "AWB_GENERATED"
    }).eq("id", order_id).execute()
    
    return {"message": "AWB generated successfully", "awb_code": awb_code, "courier": courier_name}


@router.post("/{order_id}/refresh-tracking", dependencies=[Depends(PreAuthRateLimit("30/minute")), Depends(require_admin)])
@limiter.limit("30/minute", key_func=get_admin_id)
async def refresh_tracking_status(order_id: str, request: Request, background_tasks: BackgroundTasks):
    """Fetches latest tracking from Shiprocket based on TTL."""
    # Shiprocket disabled — see SHIPROCKET_ENABLED flag. Re-enable by setting to true.
    from app.services.shiprocket import is_shiprocket_enabled
    if not is_shiprocket_enabled():
        return {"message": "Shiprocket is disabled. Set SHIPROCKET_ENABLED=true to re-enable."}

    from app.services.shiprocket import track_awb
    from datetime import datetime, timezone, timedelta
    
    supabase = get_supabase()
    order_res = supabase.table("orders").select("awb_code, tracking_last_updated, tracking_status, tracking_history").eq("id", order_id).execute()
    
    if not order_res.data:
        raise AppError("Order not found", 404)
        
    order = order_res.data[0]
    awb = order.get("awb_code")
    
    if not awb:
        raise AppError("No AWB code generated for this order yet.", 400)
        
    # TTL Check: 1 hour
    last_updated = order.get("tracking_last_updated")
    if last_updated:
        # Assuming last_updated is ISO format
        try:
            last_dt = datetime.fromisoformat(last_updated.replace("Z", "+00:00"))
            if datetime.now(timezone.utc) < last_dt + timedelta(hours=1):
                return {
                    "message": "Tracking returned from cache", 
                    "status": order.get("tracking_status"), 
                    "history": order.get("tracking_history")
                }
        except:
            pass
            
    # Fetch Live
    res_data = await track_awb(awb)
    
    # Process tracking response
    tracking_data = res_data.get("tracking_data", {})
    if not tracking_data:
        # Handle cases where Shiprocket returns tracking differently
        tracking_data = res_data.get(awb, {}).get("tracking_data", {})
        
    status = tracking_data.get("shipment_status") or tracking_data.get("track_status", "UNKNOWN")
    history = tracking_data.get("shipment_track_activities") or tracking_data.get("shipment_track") or []
    
    now = datetime.now(timezone.utc).isoformat()
    
    old_status = order.get("tracking_status")
    
    if status != old_status:
        status_upper = status.upper()
        if status_upper in ["SHIPPED", "OUT FOR DELIVERY"]:
            etd = tracking_data.get("etd", "")
            if etd:
                try:
                    dt = datetime.fromisoformat(etd.replace("Z", "+00:00"))
                    etd = dt.strftime("%A, %d %B %Y")
                except Exception:
                    pass
            from app.services.whatsapp import send_order_status_update
            # We need the full order data for WA. 
            # The current order dict only has awb, tracking_last_updated, tracking_status, tracking_history.
            # So we must fetch the full order.
            full_order_res = supabase.table("orders").select("*, addresses(*)").eq("id", order_id).execute()
            if full_order_res.data:
                background_tasks.add_task(send_order_status_update, full_order_res.data[0], status, etd)
                
        # "Delivered" WA notification disabled — status no longer used.
        # The send_order_delivered function is kept dormant in whatsapp.py.
        # elif status_upper == "DELIVERED":
        #     from app.services.whatsapp import send_order_delivered
        #     full_order_res = supabase.table("orders").select("*, addresses(*)").eq("id", order_id).execute()
        #     if full_order_res.data:
        #         background_tasks.add_task(send_order_delivered, full_order_res.data[0])
    
    supabase.table("orders").update({
        "tracking_status": status,
        "tracking_history": history,
        "tracking_last_updated": now
    }).eq("id", order_id).execute()
    
    return {"message": "Tracking updated from Shiprocket", "status": status, "history": history}

class BulkDeleteRequest(BaseModel):
    order_ids: List[str]

@router.post("/bulk-delete", dependencies=[Depends(PreAuthRateLimit("20/minute")), Depends(require_admin)])
@limiter.limit("20/minute", key_func=get_admin_id)
def bulk_delete_orders(
    request: Request,
    payload: BulkDeleteRequest
):
    supabase = get_supabase()
    if not payload.order_ids:
        return {"success": True, "deleted": 0}
        
    try:
        # Delete dependent records first to avoid foreign key violations
        try:
            supabase.table("order_items").delete().in_("order_id", payload.order_ids).execute()
        except Exception:
            pass
            
        try:
            supabase.table("payment_transactions").delete().in_("order_id", payload.order_ids).execute()
        except Exception:
            pass
            
        try:
            supabase.table("returns").delete().in_("order_id", payload.order_ids).execute()
        except Exception:
            pass
        
        res = supabase.table("orders").delete().in_("id", payload.order_ids).execute()
        return {"success": True, "deleted": len(res.data) if res.data else 0}
    except Exception as e:
        raise AppError(f"Failed to delete orders: {str(e)}", 500)


class BulkStatusUpdateRequest(BaseModel):
    order_ids: List[str]
    status: str

@router.post("/bulk-status", dependencies=[Depends(PreAuthRateLimit("20/minute")), Depends(require_admin)])
@limiter.limit("20/minute", key_func=get_admin_id)
def bulk_update_order_status(
    request: Request,
    payload: BulkStatusUpdateRequest,
    background_tasks: BackgroundTasks
):
    """
    Bulk update status for multiple orders. Fires WhatsApp notification
    for each order that transitions TO 'shipped' (duplicate guard per-order).
    """
    # "Delivered" is no longer a valid status
    if payload.status == "delivered":
        raise AppError("'Delivered' is no longer a valid order status.", status_code=400)

    if not payload.order_ids:
        return {"success": True, "updated": 0, "notified": 0}

    supabase = get_supabase()
    updated = 0
    notified = 0

    for order_id in payload.order_ids:
        try:
            # Fetch current status for duplicate guard
            order_res = supabase.table("orders").select("id, status, payment_method, call_confirmed").eq("id", order_id).execute()
            if not order_res.data:
                continue

            order = order_res.data[0]
            old_status = order["status"]

            # Skip if already at or beyond the target status, or cancelled/returned
            if old_status == payload.status or old_status in ("cancelled", "returned"):
                continue

            # COD call-confirm check for packing
            if payload.status == "packed" and order["payment_method"] == "cod" and not order.get("call_confirmed", False):
                continue  # Silently skip in bulk — don't block the whole batch

            supabase.table("orders").update({"status": payload.status}).eq("id", order_id).execute()
            updated += 1

            # WhatsApp: notify customer when transitioning TO "shipped" (duplicate guard)
            if payload.status == "shipped" and old_status != "shipped":
                try:
                    from app.services.whatsapp import send_order_shipped_update
                    full_order_res = supabase.table("orders").select("*, addresses(*)").eq("id", order_id).execute()
                    if full_order_res.data:
                        background_tasks.add_task(send_order_shipped_update, full_order_res.data[0])
                        notified += 1
                except Exception as e:
                    import logging
                    logging.getLogger(__name__).error(f"Bulk WA shipped failed for {order_id}: {e}")

        except Exception as e:
            import logging
            logging.getLogger(__name__).error(f"Bulk status update failed for {order_id}: {e}")
            continue

    return {"success": True, "updated": updated, "notified": notified}
