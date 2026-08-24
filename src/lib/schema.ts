import { z } from "zod";

// ── Money ──────────────────────────────────────────────────────────────────────

export const CurrencyCodeSchema = z.enum(["USD", "EUR", "GBP", "CAD", "AUD", "XAF"]);

export const MoneySchema = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
});

// ── Enumerations ───────────────────────────────────────────────────────────────

export const ChargeStatusSchema = z.enum([
  "succeeded", "pending", "failed", "refunded", "partially_refunded",
]);

export const RefundRequestStatusSchema = z.enum([
  "requested", "under_review", "approved", "processing",
  "succeeded", "declined", "failed",
]);

export const RefundReasonCodeSchema = z.enum([
  "duplicate", "fraudulent", "customer_request", "product_not_received",
  "product_unacceptable", "subscription_canceled", "order_change", "other",
]);

export const DeclineReasonCodeSchema = z.enum([
  "outside_refund_window", "already_refunded", "policy_violation",
  "insufficient_evidence", "other",
]);

export const TicketStatusSchema = z.enum([
  "open", "pending_merchant", "pending_customer", "resolved", "closed",
]);

export const TicketPrioritySchema = z.enum(["low", "normal", "high", "urgent"]);

export const ActorTypeSchema = z.enum(["merchant", "system", "customer", "provider"]);

// ── Entities ───────────────────────────────────────────────────────────────────

export const MerchantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  currency: CurrencyCodeSchema,
  createdAt: z.string().datetime({ offset: true }),
});

export const CustomerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  createdAt: z.string().datetime({ offset: true }),
});

export const LineItemSchema = z.object({
  sku: z.string(),
  name: z.string(),
  quantity: z.number().int().positive(),
  unitPriceMinor: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
});

export const OrderSchema = z.object({
  id: z.string().min(1),
  customerId: z.string().min(1),
  description: z.string(),
  lineItems: z.array(LineItemSchema),
  createdAt: z.string().datetime({ offset: true }),
});

export const ChargeSchema = z.object({
  id: z.string().min(1),
  orderId: z.string().min(1),
  customerId: z.string().min(1),
  amount: MoneySchema,
  status: ChargeStatusSchema,
  description: z.string(),
  providerReference: z.string(),
  createdAt: z.string().datetime({ offset: true }),
  settledAt: z.string().datetime({ offset: true }).nullable(),
});

export const RefundRequestSchema = z.object({
  id: z.string().min(1),
  chargeId: z.string().min(1),
  customerId: z.string().min(1),
  requestedAmount: MoneySchema,
  approvedAmount: MoneySchema.nullable(),
  reason: RefundReasonCodeSchema,
  customerNote: z.string(),
  status: RefundRequestStatusSchema,
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
  linkedTicketId: z.string().nullable(),
});

export const RefundTransactionSchema = z.object({
  id: z.string().min(1),
  refundRequestId: z.string().min(1),
  chargeId: z.string().min(1),
  amount: MoneySchema,
  providerReference: z.string(),
  createdAt: z.string().datetime({ offset: true }),
  settledAt: z.string().datetime({ offset: true }).nullable(),
});

export const ActivityLogEntrySchema = z.object({
  id: z.string().min(1),
  entityType: z.enum(["refund_request", "charge", "ticket", "settings"]),
  entityId: z.string().min(1),
  actor: z.object({
    type: ActorTypeSchema,
    name: z.string().min(1),
  }),
  fromStatus: z.string().nullable(),
  toStatus: z.string(),
  note: z.string().nullable(),
  createdAt: z.string().datetime({ offset: true }),
});

export const TicketMessageSchema = z.object({
  id: z.string().min(1),
  ticketId: z.string().min(1),
  authorType: ActorTypeSchema,
  authorName: z.string(),
  body: z.string(),
  createdAt: z.string().datetime({ offset: true }),
});

export const SupportTicketSchema = z.object({
  id: z.string().min(1),
  refundRequestId: z.string().nullable(),
  customerId: z.string().min(1),
  subject: z.string(),
  status: TicketStatusSchema,
  priority: TicketPrioritySchema,
  messages: z.array(TicketMessageSchema),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});

export const BalanceSummarySchema = z.object({
  grossSalesMinor: z.number().int().nonnegative(),
  totalRefundedMinor: z.number().int().nonnegative(),
  netRevenueMinor: z.number().int(),
  refundRatePercent: z.number().nonnegative(),
  pendingRefundCount: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
});

// ── Form schemas ───────────────────────────────────────────────────────────────

export const ApproveRefundFormSchema = z.object({
  amountMinor: z.number().int().positive("Amount must be positive"),
  reason: RefundReasonCodeSchema,
  note: z.string().max(500).optional(),
});

export const DeclineRefundFormSchema = z.object({
  reason: DeclineReasonCodeSchema,
  note: z.string().max(500).optional(),
});

export const SettingsSchema = z.object({
  autoApproveThresholdMinor: z.number().int().nonnegative(),
  refundWindowDays: z.number().int().min(1).max(365),
  requiredReasonCodes: z.array(RefundReasonCodeSchema),
  notifyOnNewRequest: z.boolean(),
  notifyOnStatusChange: z.boolean(),
  notifyOnHighValue: z.boolean(),
  highValueThresholdMinor: z.number().int().nonnegative(),
});

export type Settings = z.infer<typeof SettingsSchema>;
