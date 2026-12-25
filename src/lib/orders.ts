export type OrderStatus =
  | "pending_payment"
  | "placed"
  | "confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "payment_failed";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type PaymentMethod = "phonepe" | "cod";
export type ReturnStatus = "none" | "requested" | "approved" | "rejected" | "restocked";
export type RefundStatus = "none" | "pending" | "processed";

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  item_code: string;
  product_name: string;
  qty: number;
  base_unit_price: number;
  unit_price: number;
  line_total: number;
  hsn_code: string | null;
  gst_rate: number | null;
  weight_kg: number;
};

export type OrderRecord = {
  id: string;
  order_number: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: string;
  shipping_pincode: string;
  delivery_zone: string | null;
  delivery_rule_label: string | null;
  subtotal: number;
  delivery_charge: number;
  total_amount: number;
  total_weight_kg: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  stock_reserved: boolean;
  phonepe_merchant_transaction_id: string | null;
  phonepe_transaction_id: string | null;
  paid_at: string | null;
  cancel_reason: string | null;
  cancelled_at: string | null;
  return_status: ReturnStatus;
  return_reason: string | null;
  return_requested_at: string | null;
  return_resolved_at: string | null;
  restocked: boolean;
  restocked_at: string | null;
  refund_status: RefundStatus;
  refund_amount: number;
  refund_reference: string | null;
  refund_notes: string | null;
  refunded_at: string | null;
  customer_notes: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  placed: "Order placed (COD)",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  payment_failed: "Payment failed",
};

export const ORDER_STATUS_BADGE: Record<
  OrderStatus,
  "default" | "success" | "warning" | "danger" | "outline"
> = {
  pending_payment: "warning",
  placed: "default",
  confirmed: "success",
  packed: "default",
  shipped: "warning",
  delivered: "success",
  cancelled: "danger",
  payment_failed: "danger",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
};

export const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = {
  none: "None",
  requested: "Return requested",
  approved: "Return approved",
  rejected: "Return rejected",
  restocked: "Returned & restocked",
};

export const REFUND_STATUS_LABEL: Record<RefundStatus, string> = {
  none: "No refund",
  pending: "Refund pending",
  processed: "Refunded",
};

export const CANCELLABLE_BY_CUSTOMER: OrderStatus[] = [
  "pending_payment",
  "placed",
  "confirmed",
];

export function canCustomerCancel(status: OrderStatus): boolean {
  return CANCELLABLE_BY_CUSTOMER.includes(status);
}

export function canCustomerRequestReturn(order: {
  order_status: OrderStatus;
  return_status: ReturnStatus;
}): boolean {
  return order.order_status === "delivered" && order.return_status === "none";
}

export const ALL_ORDER_STATUSES: OrderStatus[] = [
  "pending_payment",
  "placed",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
  "payment_failed",
];
