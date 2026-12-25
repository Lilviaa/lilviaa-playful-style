import smtplib
import os
import logging
from email.message import EmailMessage
from email.utils import formatdate
from datetime import datetime

logger = logging.getLogger(__name__)

# Fallback fonts: we use 'Fraunces' if available, otherwise a serif fallback for headers
HEADER_FONT = "'Fraunces', Georgia, 'Times New Roman', serif"
BODY_FONT = "'Nunito', 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif"

BRAND_COCOA = "#5C3A21"
BRAND_CREAM = "#FFFDF8"
BRAND_SAND = "#FCF8F2"
BRAND_BLUSH = "#FF8FA3"

def get_smtp_config():
    return {
        "host": os.environ.get("SMTP_HOST", "smtp.gmail.com"),
        "port": int(os.environ.get("SMTP_PORT", 587)),
        "user": os.environ.get("SMTP_USERNAME") or os.environ.get("SMTP_USER"),
        "pass": os.environ.get("SMTP_PASSWORD") or os.environ.get("SMTP_PASS"),
        "owner_email": os.environ.get("OWNER_EMAIL", "Lilviaa.byutsav@gmail.com")
    }

def send_mail(to: str, subject: str, html_body: str, plain_body: str = None):
    config = get_smtp_config()
    
    if not config["user"] or not config["pass"]:
        logger.warning("SMTP credentials not configured. Skipping email.")
        return

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Lil Viaa <{config['user']}>"
    msg["To"] = to
    msg["Date"] = formatdate(localtime=True)

    if plain_body:
        msg.set_content(plain_body)
        if html_body:
            msg.add_alternative(html_body, subtype='html')
    else:
        msg.set_content(html_body, subtype='html')

    try:
        kwargs = {}
        # Apply IPv4 force workaround only on Windows local development
        if os.name == 'nt':
            kwargs['source_address'] = ('0.0.0.0', 0)
            
        print(f"[MAILER DEBUG] Attempting SMTP connection to {config['host']}:{config['port']}...")
        with smtplib.SMTP(config["host"], config["port"], **kwargs) as server:
            server.starttls()
            server.login(config["user"], config["pass"])
            server.send_message(msg)
        print(f"[MAILER DEBUG] Email sent successfully to {to}")
        logger.info(f"Email sent successfully to {to}")
    except Exception as e:
        import traceback
        print(f"[MAILER DEBUG] SMTP FAILED: {str(e)}")
        traceback.print_exc()
        logger.error(f"Failed to send email to {to}: {str(e)}")

def format_inr(amount: float) -> str:
    return f"₹{amount:,.2f}"

def send_customer_order_confirmation(order: dict):
    try:
        to_email = order.get("user_email")
        # In case the user email isn't directly on the order dict, fallback to addresses if available
        if not to_email and "addresses" in order and order["addresses"]:
            to_email = order.get("addresses", {}).get("email") # Assuming it might exist
            
        if not to_email:
            logger.warning(f"No customer email found for order {order.get('id')}. Skipping customer confirmation.")
            return

        order_id = str(order.get("id"))
        order_num = order.get("order_number")
        if order_num:
            short_order_id = f"ORD-LIL-{int(order_num):04d}"
        elif order.get("display_id"):
            did = str(order.get("display_id"))
            short_order_id = did.replace("ORD-LV-", "ORD-LIL-") if did.startswith("ORD-LV-") else did
        else:
            hex_prefix = order_id.replace("-", "")[:6]
            try:
                numeric_hash = str(int(hex_prefix, 16)).zfill(6)
                short_order_id = f"ORD-LIL-{numeric_hash}"
            except ValueError:
                short_order_id = f"ORD-LIL-{order_id[:6].upper()}"
        created_at = order.get("created_at")
        date_str = datetime.fromisoformat(created_at.replace("Z", "+00:00")).strftime("%d %b %Y") if created_at else datetime.now().strftime("%d %b %Y")
        
        items = order.get("items", []) or order.get("order_items", [])
        
        address_info = order.get("addresses", {})
        if not address_info:
            address_info = {
                "full_name": order.get("full_name", ""),
                "address": order.get("address", ""),
                "city": order.get("city", ""),
                "state": order.get("state", ""),
                "zip": order.get("zip", ""),
                "phone": order.get("phone", "")
            }

        address_html = f"""
        <p style="margin: 0; padding: 0; line-height: 1.5; color: {BRAND_COCOA}; font-size: 14px;">
            <strong>{address_info.get("full_name", "")}</strong><br>
            {address_info.get("address", "")}<br>
            {address_info.get("city", "")}, {address_info.get("state", "")} {address_info.get("zip", "")}<br>
            Phone: {address_info.get("phone", "")}
        </p>
        """

        items_html = ""
        for item in items:
            product = item.get("product_variants", {}).get("products", {}) or item
            variant = item.get("product_variants", {})
            name = product.get("name", item.get("name", "Product"))
            size = variant.get("size", item.get("size", ""))
            
            qty = item.get("quantity", item.get("qty", 1))
            price = item.get("unit_price", item.get("price", 0))
            is_freebie = bool(item.get("is_freebie", False)) or float(price or 0) == 0
            total = qty * price
            
            size_html = f"<span style='color: #8C6D56; font-size: 12px;'>Size: {size}</span>" if size else ""
            freebie_badge = "<span style='display:inline-block;margin-left:6px;padding:2px 6px;border-radius:999px;background:#D1FAE5;color:#065F46;font-size:10px;font-weight:700;'>FREE GIFT</span>" if is_freebie else ""
            price_display = "<span style='color:#065F46;font-weight:700;'>FREE</span>" if is_freebie else format_inr(total)
            
            items_html += f"""
            <tr>
                <td style="padding: 15px 12px; border-bottom: 1px solid #E5DFD5; vertical-align: top;">
                    <div style="font-weight: 700; color: {BRAND_COCOA};">{name}{freebie_badge}</div>
                    {size_html}
                </td>
                <td style="padding: 15px 12px; border-bottom: 1px solid #E5DFD5; text-align: center; color: {BRAND_COCOA};">{qty}</td>
                <td style="padding: 15px 12px; border-bottom: 1px solid #E5DFD5; text-align: right; font-weight: 700; color: {BRAND_COCOA};">{price_display}</td>
            </tr>
            """

        subtotal = float(order.get("subtotal", 0))
        shipping = float(order.get("shipping_amount", 0))
        discount = float(order.get("discount_amount", 0))
        grand_total = float(order.get("total_amount", order.get("grand_total", 0)))

        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Order Confirmed</title>
            <link rel="preconnect" href="https://fonts.googleapis.com">
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
            <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,100..900;1,9..144,100..900&family=Nunito:ital,wght@0,200..1000;1,200..1000&display=swap" rel="stylesheet">
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,100..900;1,9..144,100..900&family=Nunito:ital,wght@0,200..1000;1,200..1000&display=swap');
            </style>
        </head>
        <body style="margin: 0; padding: 0; background-color: #f9f9f9; font-family: {BODY_FONT};">
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9f9f9; padding: 20px;">
                <tr>
                    <td align="center">
                        <table width="600" cellpadding="0" cellspacing="0" style="background-color: {BRAND_CREAM}; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.05); margin: 0 auto;">
                            <!-- HEADER -->
                            <tr>
                                <td style="padding: 40px 30px; text-align: center; border-bottom: 2px solid {BRAND_SAND};">
                                    <h1 style="margin: 0; font-family: {HEADER_FONT}; color: {BRAND_BLUSH}; font-size: 32px; letter-spacing: -0.5px;">Lil Viaa</h1>
                                    <h2 style="margin: 15px 0 0 0; font-family: {HEADER_FONT}; color: {BRAND_COCOA}; font-size: 24px;">Order Confirmed!</h2>
                                    <p style="margin: 10px 0 0 0; color: #8C6D56; font-size: 14px;">Thank you for your purchase. Your order has been received.</p>
                                </td>
                            </tr>

                            <!-- ORDER META -->
                            <tr>
                                <td style="padding: 30px;">
                                    <table width="100%" cellpadding="0" cellspacing="0">
                                        <tr>
                                            <td width="50%" style="color: #8C6D56; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Order ID</td>
                                            <td width="50%" style="text-align: right; color: #8C6D56; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Order Date</td>
                                        </tr>
                                        <tr>
                                            <td style="font-weight: bold; color: {BRAND_COCOA}; font-size: 16px; padding-top: 5px;">#{short_order_id}</td>
                                            <td style="text-align: right; font-weight: bold; color: {BRAND_COCOA}; font-size: 14px; padding-top: 5px;">{date_str}</td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>

                            <!-- ITEMS TABLE -->
                            <tr>
                                <td style="padding: 0 30px;">
                                    <table width="100%" cellpadding="0" cellspacing="0" style="background-color: {BRAND_SAND}; border-radius: 8px;">
                                        <thead>
                                            <tr>
                                                <th style="padding: 15px 12px; text-align: left; color: #8C6D56; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; border-bottom: 1px solid #E5DFD5;">Product</th>
                                                <th style="padding: 15px 12px; text-align: center; color: #8C6D56; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; border-bottom: 1px solid #E5DFD5;">Qty</th>
                                                <th style="padding: 15px 12px; text-align: right; color: #8C6D56; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; border-bottom: 1px solid #E5DFD5;">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items_html}
                                        </tbody>
                                    </table>
                                </td>
                            </tr>

                            <!-- SUMMARY -->
                            <tr>
                                <td style="padding: 20px 30px;">
                                    <table width="100%" cellpadding="0" cellspacing="0">
                                        <tr>
                                            <td style="padding: 5px 0; color: #8C6D56; font-size: 14px;">Subtotal</td>
                                            <td style="padding: 5px 0; text-align: right; color: {BRAND_COCOA}; font-size: 14px; font-weight: bold;">{format_inr(subtotal)}</td>
                                        </tr>
                                        {f'''<tr>
                                            <td style="padding: 5px 0; color: {BRAND_BLUSH}; font-size: 14px;">Discount</td>
                                            <td style="padding: 5px 0; text-align: right; color: {BRAND_BLUSH}; font-size: 14px; font-weight: bold;">-{format_inr(discount)}</td>
                                        </tr>''' if discount > 0 else ''}
                                        <tr>
                                            <td style="padding: 5px 0; color: #8C6D56; font-size: 14px;">Shipping</td>
                                            <td style="padding: 5px 0; text-align: right; color: {BRAND_COCOA}; font-size: 14px; font-weight: bold;">{format_inr(shipping)}</td>
                                        </tr>
                                        <tr>
                                            <td colspan="2" style="padding-top: 15px; border-bottom: 1px solid {BRAND_SAND};"></td>
                                        </tr>
                                        <tr>
                                            <td style="padding-top: 15px; color: {BRAND_COCOA}; font-size: 18px; font-weight: 900; text-transform: uppercase;">Grand Total</td>
                                            <td style="padding-top: 15px; text-align: right; color: {BRAND_COCOA}; font-size: 20px; font-weight: 900;">{format_inr(grand_total)}</td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>

                            <!-- SHIPPING DETAILS & DELIVERY -->
                            <tr>
                                <td style="padding: 30px;">
                                    <table width="100%" cellpadding="0" cellspacing="0">
                                        <tr>
                                            <td width="50%" valign="top">
                                                <h3 style="margin: 0 0 10px 0; color: {BRAND_COCOA}; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Shipping Address</h3>
                                                {address_html}
                                            </td>
                                            <td width="50%" valign="top" style="text-align: right;">
                                                <h3 style="margin: 0 0 10px 0; color: {BRAND_COCOA}; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Delivery</h3>
                                                <p style="margin: 0; color: #8C6D56; font-size: 13px; line-height: 1.5;">
                                                    Your order will be shipped via our delivery partners soon.<br>
                                                    We will send you the tracking link once it is dispatched!
                                                </p>
                                            </td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>

                            <!-- FOOTER -->
                            <tr>
                                <td style="padding: 30px; background-color: {BRAND_SAND}; text-align: center; border-top: 1px solid #E5DFD5;">
                                    <h4 style="margin: 0 0 10px 0; font-family: {HEADER_FONT}; color: {BRAND_COCOA}; font-size: 18px; font-style: italic;">Lil Viaa</h4>
                                    <p style="margin: 0 0 15px 0; color: #8C6D56; font-size: 12px;">
                                        Mettupalayam Bus Stop, P.N. Road,<br>
                                        Tiruppur, Tamil Nadu - 644604<br>
                                        Lilviaa.byutsav@gmail.com
                                    </p>
                                    <p style="margin: 0; font-size: 12px;">
                                        <a href="{os.environ.get('FRONTEND_URL', 'https://lilviaa-playful-style.vercel.app')}/shipping" style="color: {BRAND_BLUSH}; text-decoration: none; margin: 0 10px;">Shipping Policy</a> |
                                        <a href="{os.environ.get('FRONTEND_URL', 'https://lilviaa-playful-style.vercel.app')}/returns" style="color: {BRAND_BLUSH}; text-decoration: none; margin: 0 10px;">Return Policy</a>
                                    </p>
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>
        </body>
        </html>
        """

        send_mail(
            to=to_email,
            subject=f"Order Confirmed - #{short_order_id} - Lil Viaa",
            html_body=html
        )
    except Exception as e:
        logger.error(f"Error in send_customer_order_confirmation for order {order.get('id')}: {str(e)}")


def send_owner_order_notification(order: dict):
    try:
        config = get_smtp_config()
        to_email = config["owner_email"]
        
        if not to_email:
            logger.warning("No OWNER_EMAIL configured. Skipping owner notification.")
            return

        order_id = str(order.get("id"))
        order_num = order.get("order_number")
        if order_num:
            short_order_id = f"ORD-LIL-{int(order_num):04d}"
        elif order.get("display_id"):
            did = str(order.get("display_id"))
            short_order_id = did.replace("ORD-LV-", "ORD-LIL-") if did.startswith("ORD-LV-") else did
        else:
            hex_prefix = order_id.replace("-", "")[:6]
            try:
                numeric_hash = str(int(hex_prefix, 16)).zfill(6)
                short_order_id = f"ORD-LIL-{numeric_hash}"
            except ValueError:
                short_order_id = f"ORD-LIL-{order_id[:6].upper()}"
        grand_total = float(order.get("total_amount", order.get("grand_total", 0)))
        
        address_info = order.get("addresses", {})
        if not address_info:
            address_info = {
                "full_name": order.get("full_name", ""),
                "phone": order.get("phone", "")
            }
            
        customer_name = address_info.get("full_name", "Unknown")
        customer_phone = address_info.get("phone", "Unknown")
        
        payment_method = str(order.get("payment_method", "unknown")).upper()
        
        items = order.get("items", []) or order.get("order_items", [])
        num_items = sum(int(item.get("quantity", item.get("qty", 1))) for item in items)
        
        # Link to admin dashboard
        frontend_url = os.environ.get("FRONTEND_URL", "https://lilviaa-playful-style.vercel.app")
        admin_link = f"{frontend_url}/admin/orders"

        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>New Order Received</title>
            <link rel="preconnect" href="https://fonts.googleapis.com">
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
            <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,100..900;1,9..144,100..900&family=Nunito:ital,wght@0,200..1000;1,200..1000&display=swap" rel="stylesheet">
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,100..900;1,9..144,100..900&family=Nunito:ital,wght@0,200..1000;1,200..1000&display=swap');
            </style>
        </head>
        <body style="margin: 0; padding: 0; background-color: #f9f9f9; font-family: {BODY_FONT};">
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9f9f9; padding: 20px;">
                <tr>
                    <td align="center">
                        <table width="600" cellpadding="0" cellspacing="0" style="background-color: {BRAND_CREAM}; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.05); margin: 0 auto;">
                            <!-- HEADER -->
                            <tr>
                                <td style="padding: 40px 30px; text-align: center; border-bottom: 2px solid {BRAND_SAND};">
                                    <h1 style="margin: 0; font-family: {HEADER_FONT}; color: {BRAND_BLUSH}; font-size: 32px; letter-spacing: -0.5px;">Lil Viaa</h1>
                                    <h2 style="margin: 15px 0 0 0; font-family: {HEADER_FONT}; color: {BRAND_COCOA}; font-size: 24px;">New Order Received!</h2>
                                    <p style="margin: 10px 0 0 0; color: #8C6D56; font-size: 14px;">A customer has just placed a new order.</p>
                                </td>
                            </tr>

                            <!-- ORDER META -->
                            <tr>
                                <td style="padding: 30px;">
                                    <table width="100%" cellpadding="0" cellspacing="0">
                                        <tr>
                                            <td width="50%" style="color: #8C6D56; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Order ID</td>
                                            <td width="50%" style="text-align: right; color: #8C6D56; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Customer</td>
                                        </tr>
                                        <tr>
                                            <td style="font-weight: bold; color: {BRAND_COCOA}; font-size: 16px; padding-top: 5px;">#{short_order_id}</td>
                                            <td style="text-align: right; font-weight: bold; color: {BRAND_COCOA}; font-size: 14px; padding-top: 5px;">{customer_name}</td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>

                            <!-- SUMMARY -->
                            <tr>
                                <td style="padding: 20px 30px; background-color: {BRAND_SAND};">
                                    <table width="100%" cellpadding="0" cellspacing="0">
                                        <tr>
                                            <td style="padding: 5px 0; color: #8C6D56; font-size: 14px;">Total Items</td>
                                            <td style="padding: 5px 0; text-align: right; color: {BRAND_COCOA}; font-size: 14px; font-weight: bold;">{num_items}</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 5px 0; color: #8C6D56; font-size: 14px;">Payment Method</td>
                                            <td style="padding: 5px 0; text-align: right; color: {BRAND_COCOA}; font-size: 14px; font-weight: bold;">{payment_method}</td>
                                        </tr>
                                        <tr>
                                            <td colspan="2" style="padding-top: 15px; border-bottom: 1px solid #E5DFD5;"></td>
                                        </tr>
                                        <tr>
                                            <td style="padding-top: 15px; color: {BRAND_COCOA}; font-size: 18px; font-weight: 900; text-transform: uppercase;">Revenue</td>
                                            <td style="padding-top: 15px; text-align: right; color: {BRAND_COCOA}; font-size: 20px; font-weight: 900;">{format_inr(grand_total)}</td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>

                            <!-- ACTIONS -->
                            <tr>
                                <td style="padding: 30px; text-align: center;">
                                    <a href="{admin_link}" style="display: inline-block; padding: 14px 28px; background-color: {BRAND_BLUSH}; color: white; text-decoration: none; font-weight: bold; border-radius: 8px; font-size: 14px; text-transform: uppercase; letter-spacing: 1px;">View Dashboard</a>
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>
        </body>
        </html>
        """

        send_mail(
            to=to_email,
            subject=f"New Order #{short_order_id} — ₹{grand_total:,.2f}",
            plain_body=None,
            html_body=html
        )
    except Exception as e:
        logger.error(f"Error in send_owner_order_notification for order {order.get('id')}: {str(e)}")
