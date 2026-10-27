import os
import re
import logging
import httpx

logger = logging.getLogger(__name__)


def _get_config():
    """Reads WhatsApp Cloud API config from environment variables."""
    return {
        "access_token": os.environ.get("WHATSAPP_ACCESS_TOKEN", ""),
        "phone_number_id": os.environ.get("WHATSAPP_PHONE_NUMBER_ID", ""),
        "api_version": os.environ.get("WHATSAPP_API_VERSION", "v21.0"),
        "owner_number": os.environ.get("OWNER_WHATSAPP_NUMBER", ""),
    }


def _normalize_phone(raw: str) -> str | None:
    """
    Validate and normalize a phone number to the format required by
    the WhatsApp Cloud API: country-code + number, no '+' prefix,
    no leading zero after country code.  e.g. '91XXXXXXXXXX'.

    Returns None (and logs a warning) if the number is malformed.
    """
    if not raw:
        return None

    # Strip whitespace, dashes, parentheses, and leading '+'
    cleaned = re.sub(r"[\s\-\(\)\+]", "", str(raw))

    # Must be all digits after cleaning
    if not cleaned.isdigit():
        logger.warning(f"WhatsApp phone number contains non-digit characters after cleaning: {raw}")
        return None

    # Indian numbers: if it starts with '0', strip the leading zero
    if cleaned.startswith("0"):
        cleaned = cleaned[1:]

    # If it looks like a bare 10-digit Indian number, prepend '91'
    if len(cleaned) == 10:
        cleaned = "91" + cleaned

    # Sanity: must be between 10 and 15 digits (E.164 range)
    if not (10 <= len(cleaned) <= 15):
        logger.warning(f"WhatsApp phone number has unexpected length ({len(cleaned)}): {raw}")
        return None

    return cleaned


def send_template_message(
    to: str,
    template_name: str,
    language_code: str = "en",
    components: list | None = None,
) -> dict | None:
    """
    Send a WhatsApp template message via Meta's Cloud API.

    POST https://graph.facebook.com/{version}/{phone_id}/messages

    Returns the API response dict on success, or None on failure.
    Never raises — failures are logged only.
    """
    config = _get_config()

    if not config["access_token"] or config["access_token"].startswith("YOUR_"):
        logger.warning("WHATSAPP_ACCESS_TOKEN is not configured. Skipping WhatsApp message.")
        return None

    if not config["phone_number_id"] or config["phone_number_id"].startswith("YOUR_"):
        logger.warning("WHATSAPP_PHONE_NUMBER_ID is not configured. Skipping WhatsApp message.")
        return None

    phone = _normalize_phone(to)
    if not phone:
        logger.warning(f"Skipping WhatsApp message — invalid phone: {to}")
        return None

    url = (
        f"https://graph.facebook.com/{config['api_version']}"
        f"/{config['phone_number_id']}/messages"
    )

    headers = {
        "Authorization": f"Bearer {config['access_token']}",
        "Content-Type": "application/json",
    }

    payload = {
        "messaging_product": "whatsapp",
        "to": phone,
        "type": "template",
        "template": {
            "name": template_name,
            "language": {"code": language_code},
        },
    }

    if components:
        payload["template"]["components"] = components

    # ── Log exactly what we're about to send ────────────────────────────────
    import json as _json
    logger.info(
        f"[WA] Sending template='{template_name}' to={phone} | "
        f"payload={_json.dumps(payload)}"
    )

    print(f">>> ABOUT TO POST TO META: url={url}, payload={_json.dumps(payload)}")
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(url, json=payload, headers=headers)

        # ── Log full Meta response regardless of status ──────────────────────
        try:
            resp_body = resp.json()
        except Exception:
            resp_body = resp.text

        print(f">>> META RESPONDED: status={resp.status_code}, body={resp_body}")

        if resp.status_code in (200, 201):
            # resp_body should contain {"messaging_product":"whatsapp","contacts":[...],"messages":[{"id":"wamid...","message_status":"accepted"}]}
            logger.info(
                f"[WA] SUCCESS template='{template_name}' to={phone} "
                f"status={resp.status_code} | meta_response={_json.dumps(resp_body)}"
            )
            return resp_body
        else:
            # Meta returned a non-2xx — this is an API-level rejection (bad token, bad template name, wrong param count, etc.)
            logger.error(
                f"[WA] API ERROR template='{template_name}' to={phone} "
                f"status={resp.status_code} | meta_response={_json.dumps(resp_body)}"
            )
            return None

    except httpx.TimeoutException as e:
        print(f">>> EXCEPTION IN send_template_message (TIMEOUT): {str(e)}")
        import traceback; traceback.print_exc()
        # HTTP call timed out — never reached Meta (or Meta never replied in time)
        logger.error(
            f"[WA] TIMEOUT before Meta responded — template='{template_name}' to={phone}: {str(e)}"
        )
        return None
    except httpx.RequestError as e:
        print(f">>> EXCEPTION IN send_template_message (NETWORK ERROR): {str(e)}")
        import traceback; traceback.print_exc()
        # Network-level error (DNS, connection refused, etc.) — never reached Meta
        logger.error(
            f"[WA] NETWORK ERROR (never reached Meta) — template='{template_name}' to={phone}: {str(e)}"
        )
        return None
    except Exception as e:
        print(f">>> EXCEPTION IN send_template_message (UNEXPECTED): {str(e)}")
        import traceback; traceback.print_exc()
        # Unexpected error
        logger.error(
            f"[WA] UNEXPECTED ERROR — template='{template_name}' to={phone}: {str(e)}",
            exc_info=True,
        )
        return None


def _format_inr(amount) -> str:
    """Format a number as ₹X,XXX.XX"""
    try:
        return f"₹{float(amount):,.2f}"
    except (ValueError, TypeError):
        return f"₹{amount}"


def _build_item_summary(order_data: dict) -> str:
    """Build a short text summary of order items, e.g. 'Mock T-Shirt x2, Mock Jacket x1'."""
    items = order_data.get("items") or order_data.get("order_items") or []
    parts = []
    for item in items:
        variants = item.get("product_variants") if isinstance(item.get("product_variants"), dict) else {}
        product = variants.get("products") if isinstance(variants.get("products"), dict) else {}
        name = product.get("name") or item.get("product_name_snapshot") or item.get("name") or "Item"
        qty = item.get("quantity") or item.get("qty") or 1
        parts.append(f"{name} x{qty}")
    return ", ".join(parts) if parts else "Order items"



def format_order_id(order_id: str, order: dict = None) -> str:
    """Format UUID to a short readable order ID, preferring order_number or display_id if available."""
    if order:
        order_num = order.get("order_number")
        if order_num:
            return f"ORD-LIL-{int(order_num):04d}"
        if order.get("display_id"):
            did = str(order["display_id"])
            return did.replace("ORD-LV-", "ORD-LIL-") if did.startswith("ORD-LV-") else did
    try:
        numeric_hash = str(int(order_id.replace('-', '')[:6], 16)).zfill(6)
        return f"ORD-LIL-{numeric_hash}"
    except:
        return f"ORD-LIL-{order_id[:6].upper()}"


def _get_order_short_id(order_data: dict) -> str:
    """Helper to extract and format the short ID consistently."""
    if not order_data:
        return "Order"
    return format_order_id(str(order_data.get("id", "")), order_data)


def send_customer_order_confirmation(order_data: dict):
    """
    Send the 'order_confirmation_customer' WhatsApp template to the customer.

    Template variables (body):
      {{1}} = Customer name
      {{2}} = Order ID
      {{3}} = Total amount
      {{4}} = Item summary
    """
    logger.info(f"[WA-DIAG] send_customer_order_confirmation CALLED for order={order_data.get('id')}")
    try:
        # Extract customer phone from the order's address snapshot
        address = order_data.get("addresses") or order_data.get("shipping_address") or {}
        if isinstance(address, list):
            address = address[0] if address else {}

        customer_phone = address.get("phone") or order_data.get("phone")
        print(f">>> send_customer_order_confirmation CALLED for order={order_data.get('id')}, phone={customer_phone}")
        if not customer_phone:
            logger.warning(
                f"No customer phone for order {order_data.get('id')}. "
                "Skipping WhatsApp customer confirmation."
            )
            return

        customer_name = address.get("full_name", order_data.get("full_name", "Customer"))
        short_id = _get_order_short_id(order_data)
        total = _format_inr(order_data.get("total_amount", order_data.get("grand_total", 0)))
        item_summary = _build_item_summary(order_data)

        components = [
            {
                "type": "body",
                "parameters": [
                    {"type": "text", "text": str(customer_name)},
                    {"type": "text", "text": short_id},
                    {"type": "text", "text": total},
                    {"type": "text", "text": item_summary},
                ],
            }
        ]

        send_template_message(
            to=customer_phone,
            template_name="order_confirmation_customer",
            language_code="en",
            components=components,
        )
    except Exception as e:
        logger.error(
            f"Error in WhatsApp send_customer_order_confirmation "
            f"for order {order_data.get('id')}: {str(e)}"
        )


def send_owner_order_alert(order_data: dict):
    """
    Send the 'order_alert_owner' WhatsApp template to the store owner.

    Template variables (body) — must match approved template exactly:
      {{1}} = Order ID       (e.g. ORD-LV-810ACE)
      {{2}} = Invoice ID     (e.g. INV-LV-810ACE, derived from order UUID)
      {{3}} = Customer name
      {{4}} = Order Value    (e.g. ₹2,247)
      {{5}} = Payment Method (e.g. RAZORPAY)

    Invoice IDs are not stored in the DB; they are computed deterministically
    from the order UUID using the same formula as the frontend invoice page.
    """
    logger.info(f"[WA-DIAG] send_owner_order_alert CALLED for order={order_data.get('id')}")
    try:
        config = _get_config()
        owner_number = config.get("owner_number")
        print(f">>> send_owner_order_alert CALLED for order={order_data.get('id')}, owner_number={owner_number}")
        if not owner_number:
            logger.warning("OWNER_WHATSAPP_NUMBER not configured. Skipping owner alert.")
            return

        address = order_data.get("addresses") or order_data.get("shipping_address") or {}
        if isinstance(address, list):
            address = address[0] if address else {}

        customer_name = address.get("full_name", order_data.get("full_name", "Unknown"))
        short_id = _get_order_short_id(order_data)
        total = _format_inr(order_data.get("total_amount", order_data.get("grand_total", 0)))
        payment_method = str(order_data.get("payment_method", "unknown")).upper()

        # Derive invoice ID from order UUID using the same deterministic formula
        # as the frontend (/invoice/$orderId page): INV-LV-{first 6 hex chars as decimal}
        raw_order_id = str(order_data.get("id", ""))
        numeric_hash = str(int(raw_order_id.replace("-", "")[:6], 16)).zfill(6) if raw_order_id else "000000"
        invoice_id = f"INV-LV-{numeric_hash}"

        components = [
            {
                "type": "body",
                "parameters": [
                    {"type": "text", "text": short_id},          # {{1}} Order ID
                    {"type": "text", "text": invoice_id},         # {{2}} Invoice ID
                    {"type": "text", "text": str(customer_name)}, # {{3}} Customer name
                    {"type": "text", "text": total},              # {{4}} Order Value
                    {"type": "text", "text": payment_method},     # {{5}} Payment Method
                ],
            }
        ]

        send_template_message(
            to=owner_number,
            template_name="order_alert_owner",
            language_code="en",
            components=components,
        )
    except Exception as e:
        logger.error(
            f"Error in WhatsApp send_owner_order_alert "
            f"for order {order_data.get('id')}: {str(e)}"
        )


def send_order_status_update(order_data: dict, current_status: str, expected_delivery: str):
    """
    Send the 'order_status_update_customer' WhatsApp template.
    Template variables:
      {{1}} = Customer name
      {{2}} = Order ID
      {{3}} = Current Status (e.g. Out for Delivery)
      {{4}} = Expected Delivery Date
    """
    try:
        address = order_data.get("addresses") or order_data.get("shipping_address") or {}
        if isinstance(address, list):
            address = address[0] if address else {}

        customer_phone = address.get("phone") or order_data.get("phone")
        if not customer_phone:
            return

        customer_name = address.get("full_name", order_data.get("full_name", "Customer"))
        short_id = _get_order_short_id(order_data)

        components = [
            {
                "type": "body",
                "parameters": [
                    {"type": "text", "text": str(customer_name)},
                    {"type": "text", "text": short_id},
                    {"type": "text", "text": current_status},
                    {"type": "text", "text": expected_delivery or "Soon"},
                ],
            }
        ]

        send_template_message(
            to=customer_phone,
            template_name="order_status_update_customer",
            language_code="en",
            components=components,
        )
    except Exception as e:
        logger.error(f"Error in WA status update for order {order_data.get('id')}: {str(e)}")


def send_order_delivered(order_data: dict):
    """
    Send the 'order_delivered_customer_1' WhatsApp template.
    Template variables:
      {{1}} = Customer name
      {{2}} = Order ID
      {{3}} = Order Amount (Raw number without currency symbol)
    """
    try:
        address = order_data.get("addresses") or order_data.get("shipping_address") or {}
        if isinstance(address, list):
            address = address[0] if address else {}

        customer_phone = address.get("phone") or order_data.get("phone")
        if not customer_phone:
            return

        customer_name = address.get("full_name", order_data.get("full_name", "Customer"))
        short_id = _get_order_short_id(order_data)
        
        # Template has ₹ hardcoded, so just format the number
        amount = float(order_data.get("total_amount", order_data.get("grand_total", 0)))
        total_formatted = f"{amount:,.2f}"

        components = [
            {
                "type": "body",
                "parameters": [
                    {"type": "text", "text": str(customer_name)},
                    {"type": "text", "text": short_id},
                    {"type": "text", "text": total_formatted},
                ],
            }
        ]

        send_template_message(
            to=customer_phone,
            template_name="order_delivered_customer_1",
            language_code="en",
            components=components,
        )
    except Exception as e:
        logger.error(f"Error in WA order delivered for order {order_data.get('id')}: {str(e)}")


def send_order_shipped_update(order_data: dict):
    """
    Send the 'order_shipped_update_v2' WhatsApp template (Option 1 - 5 parameters).
    Template variables:
      {{1}} = Customer name
      {{2}} = Order ID (e.g. ORD-LIL-0001)
      {{3}} = Product Details (e.g. Cotton Kurti Set x2, Printed Dupatta x1)
      {{4}} = Courier Partner (e.g. ST Courier or DTDC)
      {{5}} = Tracking Number
    """
    logger.info(f"[WA-DIAG] send_order_shipped_update CALLED for order={order_data.get('id')}")
    try:
        address = order_data.get("addresses") or order_data.get("shipping_address") or {}
        if isinstance(address, list):
            address = address[0] if address else {}

        customer_phone = address.get("phone") or order_data.get("phone")
        if not customer_phone:
            logger.warning(
                f"No customer phone for order {order_data.get('id')}. "
                "Skipping WhatsApp shipped update."
            )
            return

        customer_name = address.get("full_name", order_data.get("full_name", "Customer"))
        short_id = _get_order_short_id(order_data)
        item_summary = _build_item_summary(order_data)
        courier_partner = order_data.get("courier_name") or "ST Courier"
        tracking_number = order_data.get("tracking_number") or order_data.get("awb_code") or "N/A"

        components = [
            {
                "type": "body",
                "parameters": [
                    {"type": "text", "text": str(customer_name)},
                    {"type": "text", "text": str(short_id)},
                    {"type": "text", "text": str(item_summary)},
                    {"type": "text", "text": str(courier_partner)},
                    {"type": "text", "text": str(tracking_number)},
                ],
            }
        ]

        template_name = os.environ.get("WHATSAPP_SHIPPED_TEMPLATE", "order_shipped_update_v2")
        res = send_template_message(
            to=customer_phone,
            template_name=template_name,
            language_code="en",
            components=components,
        )
        if not res and template_name == "order_shipped_update_v2":
            logger.info("Retrying with template name 'order_shipped_update'...")
            send_template_message(
                to=customer_phone,
                template_name="order_shipped_update",
                language_code="en",
                components=components,
            )
    except Exception as e:
        logger.error(f"Error in WA order shipped for order {order_data.get('id')}: {str(e)}")

