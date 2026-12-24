import type { OrderStatus } from '../orderStatus'

export const NOTIFICATION_EVENTS = [
  'ORDER_CREATED',
  'ORDER_CONFIRMED',
  'ORDER_PREPARING',
  'ORDER_SHIPPED',
  'ORDER_DELIVERED',
  'ORDER_CANCELLED',
  'ORDER_RETURNED',
  'ORDER_REFUNDED',
  // Stock alerts. Emitted on threshold *crossings* — see lib/notifications/stock.ts.
  'LOW_STOCK',
  'OUT_OF_STOCK',
  'BACK_IN_STOCK',
  // A customer asked for a service appointment — see lib/notifications/booking.ts.
  'BOOKING_REQUESTED',
  // What the customer is told about their own appointment — see
  // lib/notifications/bookingCustomer.ts.
  'BOOKING_RECEIVED',
  'BOOKING_CONFIRMED',
  'BOOKING_CANCELLED',
  'BOOKING_RESCHEDULED',
  'BOOKING_REMINDER',
] as const

export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number]

export const STOCK_EVENTS = ['LOW_STOCK', 'OUT_OF_STOCK', 'BACK_IN_STOCK'] as const
export type StockNotificationEvent = (typeof STOCK_EVENTS)[number]

export const BOOKING_CUSTOMER_EVENTS = [
  'BOOKING_RECEIVED',
  'BOOKING_CONFIRMED',
  'BOOKING_CANCELLED',
  'BOOKING_RESCHEDULED',
  'BOOKING_REMINDER',
] as const
export type BookingCustomerEvent = (typeof BOOKING_CUSTOMER_EVENTS)[number]

/** Order-lifecycle events. Stock alerts, the shop's booking alert and the
 * customer's booking messages carry their own copy (they describe a product
 * or an appointment, not an order) and never go through the order templates. */
export type OrderNotificationEvent = Exclude<
  NotificationEvent,
  StockNotificationEvent | BookingCustomerEvent | 'BOOKING_REQUESTED'
>

export const NOTIFICATION_CHANNELS = ['email', 'whatsapp', 'push', 'internal'] as const
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number]

export const RECIPIENT_TYPES = ['staff', 'customer', 'supplier'] as const
export type RecipientType = (typeof RECIPIENT_TYPES)[number]

/**
 * Who a notification is for.
 *
 * Polymorphic rather than a user relationship: there are no customer
 * accounts and no vendor role, and a supplier is an external contact. `ref`
 * is the address or identifier to reach them — null for `staff`, whose
 * in-app inbox is shared and has no individual addressee.
 */
export type Recipient = { type: RecipientType; ref: string | null }

export const NOTIFICATION_STATUSES = ['pending', 'sent', 'failed', 'read'] as const
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number]

/** Which event a status change announces. Statuses with no customer-facing
 * meaning simply map to nothing and produce no notification. */
export const STATUS_EVENT: Partial<Record<OrderStatus, OrderNotificationEvent>> = {
  cancelled: 'ORDER_CANCELLED',
  confirmed: 'ORDER_CONFIRMED',
  delivered: 'ORDER_DELIVERED',
  preparing: 'ORDER_PREPARING',
  refunded: 'ORDER_REFUNDED',
  returned: 'ORDER_RETURNED',
  shipped: 'ORDER_SHIPPED',
}

/** One line of the order as the customer bought it: name, variant and unit
 * price are the snapshot taken at checkout, not the product's current data. */
export type OrderLine = {
  name: string
  price: number
  quantity: number
  variant?: string | null
}

/** The data every template and provider receives. Amounts are snapshots from
 * the order row — no pricing is ever recomputed here. */
export type NotificationContext = {
  orderId: number
  orderNumber: string
  customerName: string
  customerEmail: string
  customerPhone?: string | null
  total: number
  itemCount: number
  status: OrderStatus
  event: OrderNotificationEvent
  /** What was bought, for the email's recap. Absent when the order was not
   * loaded with its items; the email then shows the totals only. */
  lines?: OrderLine[]
  subtotal?: number
  discount?: number
  shipping?: number
}

export type DeliveryResult =
  | { ok: true; skipped?: false }
  /** The channel has no provider configured. Nothing was sent and nothing is
   * pretended: the notification is recorded as `pending`, not `sent`. */
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped?: false; error: string }

export type NotificationProvider = {
  readonly channel: NotificationChannel
  /** False when the provider has no credentials. Callers must not report a
   * delivery in that case. */
  isConfigured(): boolean
  /** Why it is unconfigured, listing the env vars that would enable it. */
  disabledReason(): string
}

export type EmailPayload = {
  to: string
  subject: string
  /** Identifier a template-based provider maps to its own stored template. */
  template: string
  data: Record<string, unknown>
  /** Plain-text alternative. Always present: some clients show it, and spam
   * filters weigh its absence. */
  text: string
  /** Rendered HTML body. Absent for messages with no customer-facing design
   * (staff stock alerts), which then go out as text only. */
  html?: string
  /** A published Resend template and its variables. Only the Resend provider
   * reads it, and it then sends the template instead of `html`/`text` (the
   * API refuses both together); every other provider ignores it and sends
   * `html`. */
  resendTemplate?: { id: string; variables: Record<string, string> }
}

export type WhatsAppPayload = {
  phone: string
  template: string
  variables: Record<string, string>
}

export type PushPayload = {
  subscription: { auth: string; endpoint: string; p256dh: string }
  title: string
  body: string
  url?: string
}

export type EmailNotificationProvider = NotificationProvider & {
  readonly channel: 'email'
  send(payload: EmailPayload): Promise<DeliveryResult>
}

export type WhatsAppNotificationProvider = NotificationProvider & {
  readonly channel: 'whatsapp'
  send(payload: WhatsAppPayload): Promise<DeliveryResult>
}

export type PushNotificationProvider = NotificationProvider & {
  readonly channel: 'push'
  send(payload: PushPayload): Promise<DeliveryResult>
}
