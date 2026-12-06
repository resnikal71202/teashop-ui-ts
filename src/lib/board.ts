/** Order state from v2 order events: no browser APIs, unit-tested. */
import { OrderStatus, type Order, type OrderEvent } from "teashop-orders/v2";

/** Latest known state of one order. */
export interface OrderRow {
  id: string;
  customerId: string;
  status: OrderStatus;
  previous: OrderStatus;
  items: number;
  totalMinor: number;
  currency: string;
  placedAt: Date;
  updatedAt: Date;
  events: number;
}

export const STATUSES: readonly OrderStatus[] = [
  OrderStatus.PLACED,
  OrderStatus.PAID,
  OrderStatus.PACKED,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
  OrderStatus.CANCELLED,
];

function row(order: Order, event: OrderEvent): Omit<OrderRow, "events"> {
  return {
    id: order.orderId,
    customerId: order.customerId,
    status: order.status,
    previous: event.previousStatus,
    items: order.lines.reduce((sum, l) => sum + l.quantity, 0),
    totalMinor: Number(order.total?.amountMinor ?? 0),
    currency: order.total?.currency ?? "",
    placedAt: order.placedAt,
    updatedAt: event.occurredAt,
  };
}

/**
 * Folds events into one row per order.
 *
 * Events are deduplicated by eventId (a reconnect resumes at the last message
 * and may deliver it again). Out-of-order events count, but don't overwrite a
 * newer state.
 */
export class OrderBoard {
  private readonly seen = new Set<string>();
  private readonly rows = new Map<string, OrderRow>();

  /** The updated row, or undefined if the event was a duplicate or empty. */
  apply(event: OrderEvent): OrderRow | undefined {
    const order = event.order;
    if (!order || this.seen.has(event.eventId)) return undefined;
    this.seen.add(event.eventId);
    const current = this.rows.get(order.orderId);
    if (!current) {
      const fresh = { ...row(order, event), events: 1 };
      this.rows.set(order.orderId, fresh);
      return fresh;
    }
    const events = current.events + 1;
    const next =
      event.occurredAt.getTime() >= current.updatedAt.getTime()
        ? { ...row(order, event), events }
        : { ...current, events };
    this.rows.set(order.orderId, next);
    return next;
  }

  /** Newest first. */
  get orders(): OrderRow[] {
    return [...this.rows.values()].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  get eventCount(): number {
    return this.seen.size;
  }

  get countByStatus(): Map<OrderStatus, number> {
    const counts = new Map(STATUSES.map((s) => [s, 0]));
    for (const r of this.rows.values()) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
    return counts;
  }

  /** Sum of totals per currency, cancelled orders excluded. */
  get revenue(): Map<string, number> {
    const sums = new Map<string, number>();
    for (const r of this.rows.values()) {
      if (r.status === OrderStatus.CANCELLED) continue;
      sums.set(r.currency, (sums.get(r.currency) ?? 0) + r.totalMinor);
    }
    return sums;
  }
}

/** `OrderStatus.PACKED` → `packed`. */
export function statusLabel(status: OrderStatus): string {
  return (OrderStatus[status] ?? `status ${status}`).toLowerCase();
}

/** `(1290, "EUR")` → `€12.90` (in the browser's locale). Assumes 2 minor digits. */
export function formatMoney(amountMinor: number, currency: string, locale?: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amountMinor / 100);
  } catch {
    return `${(amountMinor / 100).toFixed(2)} ${currency}`;
  }
}
