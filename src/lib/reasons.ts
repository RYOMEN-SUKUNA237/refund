import type { DeclineReasonCode, RefundReasonCode } from "./providers/types";

/**
 * The single source of truth for how reason codes are worded in the UI.
 *
 * Two registers, one map each: prose for detail views and filters, and a
 * clipped variant for chart axes and legends where horizontal room is scarce.
 * Both are exhaustive over the union, so adding a code is a compile error until
 * it is worded here.
 */
export const REASON_LABELS: Record<RefundReasonCode, string> = {
  duplicate: "Duplicate charge",
  fraudulent: "Fraudulent transaction",
  customer_request: "Customer request",
  product_not_received: "Product not received",
  product_unacceptable: "Product unacceptable",
  subscription_canceled: "Subscription canceled",
  order_change: "Order change",
  other: "Other",
};

/** Chart-length wording — same codes, fewer characters. */
export const REASON_SHORT_LABELS: Record<RefundReasonCode, string> = {
  duplicate: "Duplicate",
  fraudulent: "Fraudulent",
  customer_request: "Customer request",
  product_not_received: "Not received",
  product_unacceptable: "Unacceptable",
  subscription_canceled: "Subscription canceled",
  order_change: "Order change",
  other: "Other",
};

export const DECLINE_REASON_LABELS: Record<DeclineReasonCode, string> = {
  outside_refund_window: "Outside refund window",
  already_refunded: "Already refunded",
  policy_violation: "Policy violation",
  insufficient_evidence: "Insufficient evidence",
  other: "Other",
};

/** Ordered pairs for <select> and radio groups, in the union's own order. */
export const REASON_OPTIONS = (Object.keys(REASON_LABELS) as RefundReasonCode[]).map((value) => ({
  value,
  label: REASON_LABELS[value],
}));

export const DECLINE_REASON_OPTIONS = (
  Object.keys(DECLINE_REASON_LABELS) as DeclineReasonCode[]
).map((value) => ({ value, label: DECLINE_REASON_LABELS[value] }));
