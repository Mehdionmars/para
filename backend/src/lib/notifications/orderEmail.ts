import type { OrderStatus } from '../orderStatus'
import { renderEmailHtml, renderEmailText, resendTemplateVariables } from './emailTemplates'
import { renderNotification, templateVariables } from './templates'
import type { EmailPayload, NotificationContext, OrderLine, OrderNotificationEvent } from './types'

/** The part of an order a notification reads. Every field is optional on
 * purpose: it is filled from a collection hook, from the checkout and from a
 * row reloaded by the drain, and none of them is guaranteed to carry all. */
export type NotifiableOrder = {
  id: number
  orderNumber?: string | null
  customerName?: string | null
  customerEmail?: string | null
  customerPhone?: string | null
  total?: number | null
  subtotal?: number | null
  discount?: number | null
  shipping?: number | null
  status?: string | null
  items?:
    | {
        name?: string | null
        price?: number | null
        quantity?: number | null
        variantLabel?: string | null
      }[]
    | null
}

const num = (value: number | null | undefined): number | undefined =>
  value === null || value === undefined || Number.isNaN(Number(value)) ? undefined : Number(value)

export function buildOrderContext(order: NotifiableOrder, event: OrderNotificationEvent): NotificationContext {
  const items = order.items ?? []

  const lines: OrderLine[] = items
    .filter((item) => item?.name)
    .map((item) => ({
      name: String(item.name),
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 1,
      variant: item.variantLabel || null,
    }))

  return {
    customerEmail: String(order.customerEmail || '').toLowerCase(),
    customerName: String(order.customerName || 'client'),
    customerPhone: order.customerPhone ?? null,
    discount: num(order.discount),
    event,
    itemCount: items.reduce((n, i) => n + (Number(i?.quantity) || 0), 0),
    lines,
    orderId: order.id,
    orderNumber: String(order.orderNumber || `#${order.id}`),
    shipping: num(order.shipping),
    status: (order.status || 'pending') as OrderStatus,
    subtotal: num(order.subtotal),
    total: Number(order.total) || 0,
  }
}

/**
 * The customer email for an order event, whichever path delivers it.
 *
 * One builder for the inline send (a status change) and the drain (the
 * checkout defers its confirmation): the drain used to rebuild the message
 * from the stored row and sent the plain text alone, so the designed email
 * only ever reached customers whose order changed status, never the one
 * they receive when they pay.
 */
export function buildOrderEmail(ctx: NotificationContext, to = ctx.customerEmail): EmailPayload {
  const rendered = renderNotification(ctx)

  // RESEND_ORDER_TEMPLATE names a published Resend template (id or alias) to
  // draw order emails with instead of the built-in layout. Unset, the
  // built-in HTML is sent — it is the one that carries the item recap.
  const templateId = process.env.RESEND_ORDER_TEMPLATE?.trim()
  const variables = templateId ? resendTemplateVariables(ctx) : null

  return {
    data: templateVariables(ctx),
    // Null for an event with no customer-facing design; the provider then
    // sends text only rather than an empty shell.
    html: renderEmailHtml(ctx) ?? undefined,
    ...(templateId && variables ? { resendTemplate: { id: templateId, variables } } : {}),
    subject: rendered.subject,
    template: rendered.emailTemplate,
    text: renderEmailText(ctx) ?? rendered.text,
    to,
  }
}
