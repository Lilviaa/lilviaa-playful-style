import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Order, OrderStatus } from "@/lib/admin/orders-api";
import { OrderStatusStepper } from "./order-status-stepper";
import { formatINR } from "@/lib/cart";
import { formatOrderId, cn } from "@/lib/utils";
import { OrderStatusBadge } from "./order-status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Printer, RefreshCcw, XCircle, RotateCcw, Loader2, Truck, Send } from "lucide-react";
import {
  useUpdateOrderStatus,
  useUpdateTracking,
  useUpdateCallConfirmed,
} from "@/lib/admin/orders-api";
import { useCreateReturn, ReturnReason, RefundMethod } from "@/lib/admin/returns-api";
import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox as CheckboxUI } from "@/components/ui/checkbox";

interface OrderDetailDrawerProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onPrint: () => void;
}

export function OrderDetailDrawer({ order, isOpen, onClose, onPrint }: OrderDetailDrawerProps) {
  const { mutate: updateStatus, isPending: updatingStatus } = useUpdateOrderStatus();
  const { mutate: updateTracking } = useUpdateTracking();
  const { mutate: updateCallConfirmed } = useUpdateCallConfirmed();
  const { mutate: createReturn, isPending: creatingReturn } = useCreateReturn();

  const [trackingNumber, setTrackingNumber] = useState(order?.tracking_number || "");
  const [courierName, setCourierName] = useState(order?.courier_name || "ST Courier");
  const [customCourier, setCustomCourier] = useState("");
  const [showShipModal, setShowShipModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnReason, setReturnReason] = useState<ReturnReason>("size_issue");
  const [returnNote, setReturnNote] = useState("");
  const [hasVideo, setHasVideo] = useState(false);

  // Sync state when order changes
  useEffect(() => {
    if (order) {
      setTrackingNumber(order.tracking_number || "");
      const cName = order.courier_name || "ST Courier";
      if (cName === "ST Courier" || cName === "DTDC") {
        setCourierName(cName);
        setCustomCourier("");
      } else {
        setCourierName("Other");
        setCustomCourier(cName);
      }
    }
  }, [order?.id, order?.tracking_number, order?.courier_name]);

  if (!order) return null;

  const handleUpdateStatus = (newStatus: OrderStatus) => {
    if (newStatus === "shipped") {
      setShowShipModal(true);
      return;
    }
    updateStatus({ orderId: order.id, status: newStatus });
  };

  const handleConfirmShip = () => {
    const finalCourier = courierName === "Other" ? customCourier.trim() : courierName;
    if (!finalCourier) {
      toast.error("Please select or enter a Courier Partner.");
      return;
    }
    if (!trackingNumber.trim()) {
      toast.error("Please enter a Tracking Number before marking as shipped.");
      return;
    }

    updateStatus(
      {
        orderId: order.id,
        status: "shipped",
        courierName: finalCourier,
        trackingNumber: trackingNumber.trim(),
      },
      {
        onSuccess: () => {
          setShowShipModal(false);
        },
      }
    );
  };

  const handleSaveTracking = () => {
    const finalCourier = courierName === "Other" ? customCourier.trim() : courierName;
    updateTracking({
      orderId: order.id,
      trackingNumber: trackingNumber.trim(),
      courierName: finalCourier || undefined,
    });
  };


  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full sm:max-w-xl bg-white overflow-y-auto p-6 z-50 shadow-2xl">
        {updatingStatus && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/50 backdrop-blur-sm">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        )}
        <SheetHeader className="p-6 sm:p-0 pb-0">
          <div className="flex items-center justify-between">
            <SheetTitle className="font-display text-2xl text-cocoa">Order {formatOrderId(order.id, order.display_id)}</SheetTitle>
          </div>
          <SheetDescription>
            Placed on {new Date(order.created_at).toLocaleString()}
          </SheetDescription>
        </SheetHeader>

        <div className="px-6 sm:px-0 py-6 space-y-8">
          {/* Status Stepper */}
          {order.order_source !== "offline" && (
            <section className="bg-white rounded-2xl p-6 border border-cocoa/10 shadow-sm">
              <h3 className="font-semibold text-cocoa mb-2">Order Status</h3>
              <OrderStatusStepper order={order} onUpdateStatus={handleUpdateStatus} />
            </section>
          )}

          {/* Customer & Shipping */}
          <section className="grid grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-cocoa/10 shadow-sm">
              <h3 className="font-semibold text-cocoa text-sm mb-3">Customer</h3>
              <p className="font-medium text-cocoa">{order.shipping_address.fullName}</p>
              <p className="text-sm text-muted-foreground mt-1">{order.shipping_address.email}</p>
              <p className="text-sm text-muted-foreground">{order.shipping_address.phone}</p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-cocoa/10 shadow-sm">
              <h3 className="font-semibold text-cocoa text-sm mb-3">Shipping Address</h3>
              <p className="text-sm text-cocoa leading-relaxed">
                {order.shipping_address.address}
                <br />
                {order.shipping_address.city}, {order.shipping_address.state}
                <br />
                {order.shipping_address.zip}
              </p>
            </div>
          </section>

          {/* Line Items */}
          <section className="bg-white rounded-2xl border border-cocoa/10 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-cocoa/10 bg-sand/30">
              <h3 className="font-semibold text-cocoa">Order Items</h3>
            </div>
            <div className="divide-y divide-cocoa/5">
              {order.items?.map((item) => (
                <div key={item.id} className="p-4 flex gap-4">
                  <div className="h-16 w-16 shrink-0 rounded-lg overflow-hidden bg-slate-100 border border-cocoa/10">
                    <img
                      src={(item as any).product_variants?.products?.image_urls?.[0] || item.product_image_snapshot || "https://placehold.co/100"}
                      alt={item.product_name_snapshot}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-cocoa truncate">{item.product_name_snapshot}</p>
                      {((item as any).is_freebie || item.price_at_purchase === 0) && (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                          Free Gift
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {item.color} • {item.size}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Qty: {item.quantity} × {((item as any).is_freebie || item.price_at_purchase === 0) ? "FREE" : formatINR(item.price_at_purchase)}
                    </p>
                  </div>
                  <div className="text-right font-semibold text-cocoa shrink-0">
                    {((item as any).is_freebie || item.price_at_purchase === 0) ? (
                      <span className="text-emerald-700">FREE</span>
                    ) : (
                      formatINR(item.price_at_purchase * item.quantity)
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Payment & Tracking */}
          <section className="bg-white rounded-2xl p-6 border border-cocoa/10 shadow-sm space-y-6">
            <div>
              <h3 className="font-semibold text-cocoa mb-4">Payment Summary</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{formatINR(order.subtotal)}</span>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount</span>
                    <span>-{formatINR(order.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-muted-foreground">
                  <span>Shipping</span>
                  <span>{order.shipping_fee === 0 ? "Free" : formatINR(order.shipping_fee)}</span>
                </div>
                <div className="flex justify-between font-bold text-base text-cocoa pt-2 border-t border-cocoa/10 mt-2">
                  <span>Total</span>
                  <span>{formatINR(order.total)}</span>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase border ${order.payment_method === 'razorpay'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-800 border-slate-200'
                  }`}>
                  {order.payment_method === 'razorpay' ? 'Razorpay (Pending Confirm)' : order.payment_method}
                </span>
                <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 capitalize border border-emerald-200">
                  {order.payment_status}
                </span>
              </div>
            </div>

            {order.order_source !== "offline" && (
              <div className="pt-6 border-t border-cocoa/10">
                <div className="mb-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-cocoa">Shipping & Tracking</h3>
                    {order.status === "shipped" && (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        Shipped
                      </span>
                    )}
                  </div>

                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Courier Partner</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {["ST Courier", "DTDC", "Other"].map((partner) => (
                        <button
                          key={partner}
                          type="button"
                          onClick={() => setCourierName(partner)}
                          className={cn(
                            "py-1.5 px-2 text-xs font-medium rounded-lg border transition-all text-center",
                            courierName === partner
                              ? "border-emerald-600 bg-emerald-50 text-emerald-700 font-semibold shadow-xs"
                              : "border-cocoa/15 bg-white text-cocoa/80 hover:bg-sand/30"
                          )}
                        >
                          {partner}
                        </button>
                      ))}
                    </div>
                    {courierName === "Other" && (
                      <Input
                        placeholder="Courier name"
                        value={customCourier}
                        onChange={(e) => setCustomCourier(e.target.value)}
                        className="mt-2 text-xs bg-sand/30 border-cocoa/20"
                      />
                    )}
                  </div>

                  <div>
                    <Label className="text-xs text-muted-foreground mb-1.5 block">Tracking Number / AWB</Label>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Enter tracking number"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        className="bg-sand/30 border-cocoa/20 font-mono text-sm"
                      />
                      <Button onClick={handleSaveTracking} variant="secondary" className="rounded-lg shrink-0">
                        Save
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Danger Zone */}
          {order.order_source !== "offline" && order.status !== "cancelled" && order.status !== "returned" && (
            <section className="flex flex-wrap gap-3 pt-4 border-t border-cocoa/10">
              <Button
                variant="outline"
                className="flex-1 gap-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                onClick={() => handleUpdateStatus("cancelled")}
              >
                <XCircle className="h-4 w-4" />
                Cancel Order
              </Button>
              {order.status === "shipped" && (
                <Button
                  variant="outline"
                  className="flex-1 gap-2 text-amber-600 hover:text-amber-700 hover:bg-amber-50 border-amber-200"
                  onClick={() => handleUpdateStatus("returned")}
                >
                  <RefreshCcw className="h-4 w-4" />
                  Mark Returned
                </Button>
              )}
              <Button
                variant="outline"
                className="flex-1 gap-2 text-purple-600 hover:text-purple-700 hover:bg-purple-50 border-purple-200"
                onClick={() => setShowReturnModal(true)}
              >
                <RotateCcw className="h-4 w-4" />
                New Return
              </Button>
            </section>
          )}

          {/* New Return Modal */}
          <Dialog open={showReturnModal} onOpenChange={setShowReturnModal}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Create Return Request</DialogTitle>
                <DialogDescription>
                  Manually create a return for <strong>{formatOrderId(order.id, order.display_id)}</strong>. Use this for phone or WhatsApp requests.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label>Reason</Label>
                  <Select value={returnReason} onValueChange={(v) => setReturnReason(v as ReturnReason)}>
                    <SelectTrigger className="rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="size_issue">Size Issue</SelectItem>
                      <SelectItem value="damaged">Damaged / Defective</SelectItem>
                      <SelectItem value="wrong_item">Wrong Item</SelectItem>
                      <SelectItem value="quality">Quality Issue</SelectItem>
                      <SelectItem value="changed_mind">Changed Mind</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Note (Optional)</Label>
                  <Textarea
                    placeholder="Customer's description of the issue..."
                    value={returnNote}
                    onChange={(e) => setReturnNote(e.target.value)}
                    className="rounded-xl"
                    rows={3}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <CheckboxUI
                    id="hasVideo"
                    checked={hasVideo}
                    onCheckedChange={(v) => setHasVideo(Boolean(v))}
                  />
                  <Label htmlFor="hasVideo">Customer provided unboxing video</Label>
                </div>
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800">
                  Items for return will default to all items in this order. Refund amount defaults to order total.
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setShowReturnModal(false)}>Cancel</Button>
                <Button
                  disabled={creatingReturn}
                  onClick={() => {
                    createReturn({
                      order_id: order.id,
                      customer_name: order.shipping_address.fullName,
                      customer_email: order.shipping_address.email,
                      status: "requested",
                      reason: returnReason,
                      reason_note: returnNote,
                      unboxing_video_provided: hasVideo,
                      refund_method: "original_payment",
                      refund_amount: order.total,
                      items: (order.items || []).map((item, i) => ({
                        id: `RI-new-${i}`,
                        return_id: "",
                        order_item_id: item.id,
                        quantity: item.quantity,
                      })),
                    }, { onSuccess: () => setShowReturnModal(false) });
                  }}
                >
                  {creatingReturn ? "Creating..." : "Create Return"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Mark as Shipped Modal with Courier & Tracking */}
          <Dialog open={showShipModal} onOpenChange={setShowShipModal}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <div className="flex items-center gap-3 mb-1">
                  <div className="h-10 w-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                    <Truck className="h-5 w-5" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-bold text-cocoa">
                      Ship Order {formatOrderId(order.id, order.display_id)}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      Enter tracking details before marking as shipped. A WhatsApp alert will be sent immediately.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 py-2">
                {/* Courier Partner Selection */}
                <div>
                  <Label className="text-xs font-semibold text-cocoa mb-1.5 block">
                    Courier Partner <span className="text-rose-500">*</span>
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {["ST Courier", "DTDC", "Other"].map((partner) => (
                      <button
                        key={partner}
                        type="button"
                        onClick={() => setCourierName(partner)}
                        className={cn(
                          "py-2 px-3 text-xs font-semibold rounded-lg border transition-all text-center",
                          courierName === partner
                            ? "border-emerald-600 bg-emerald-50 text-emerald-700 shadow-sm ring-1 ring-emerald-600"
                            : "border-cocoa/15 bg-white text-cocoa/80 hover:bg-sand/30"
                        )}
                      >
                        {partner}
                      </button>
                    ))}
                  </div>
                  {courierName === "Other" && (
                    <Input
                      placeholder="Enter courier name (e.g. Professional Courier, India Post)"
                      value={customCourier}
                      onChange={(e) => setCustomCourier(e.target.value)}
                      className="mt-2 text-xs bg-sand/30 border-cocoa/20"
                    />
                  )}
                </div>

                {/* Tracking Number Input */}
                <div>
                  <Label className="text-xs font-semibold text-cocoa mb-1.5 block">
                    Tracking / AWB Number <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    placeholder="e.g. ST12345678 or 2314567981"
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    className="bg-sand/30 border-cocoa/20 text-sm font-mono font-medium"
                    autoFocus
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    This number will be delivered directly to the customer's WhatsApp.
                  </p>
                </div>

                {/* WhatsApp Notification Badge */}
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                    <Send className="h-3.5 w-3.5" />
                    <span>WhatsApp Shipped Notification</span>
                  </div>
                  <p className="text-emerald-700 text-[11px] leading-relaxed">
                    Will send template message to <strong>{order.shipping_address.fullName}</strong> (+{order.shipping_address.phone}) via <strong>{courierName === "Other" ? (customCourier || "Courier") : courierName}</strong>.
                  </p>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  variant="outline"
                  onClick={() => setShowShipModal(false)}
                  className="rounded-lg"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleConfirmShip}
                  disabled={updatingStatus || !trackingNumber.trim() || (courierName === "Other" && !customCourier.trim())}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg gap-2"
                >
                  {updatingStatus ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Shipping...
                    </>
                  ) : (
                    <>
                      <Truck className="h-4 w-4" />
                      Confirm & Ship Order
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </SheetContent>
    </Sheet>
  );
}

