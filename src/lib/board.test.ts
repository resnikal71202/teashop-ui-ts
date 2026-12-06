import { describe, expect, it } from "vitest";
import {
  deserializeOrderEvent,
  OrderStatus,
  serializeOrderEvent,
  type OrderEvent,
} from "teashop-orders/v2";
import { formatMoney, OrderBoard, statusLabel } from "./board";

const eur = (amountMinor: number) => ({ amountMinor, currency: "EUR" });

function event(
  eventId: string,
  status: OrderStatus,
  previous: OrderStatus,
  at: string,
  orderId = "ord-1",
): OrderEvent {
  return {
    eventId,
    occurredAt: new Date(at),
    previousStatus: previous,
    order: {
      orderId,
      customerId: "cust-1",
      lines: [
        { sku: "SENCHA-100G", name: "Sencha", quantity: 2, unitPrice: eur(1290) },
        { sku: "GENMAI-100G", name: "Genmaicha", quantity: 1, unitPrice: eur(990) },
      ],
      total: eur(3570),
      status,
      placedAt: new Date("2026-01-15T09:30:00Z"),
    },
  };
}

// Through Fory bytes, as the UI gets them from Pulsar.
const wire = (e: OrderEvent) => deserializeOrderEvent(serializeOrderEvent(e));

describe("OrderBoard", () => {
  it("folds the v2 lifecycle into one row", () => {
    const board = new OrderBoard();
    board.apply(
      wire(event("e1", OrderStatus.PLACED, OrderStatus.UNSPECIFIED, "2026-01-15T09:30:01Z")),
    );
    board.apply(wire(event("e2", OrderStatus.PAID, OrderStatus.PLACED, "2026-01-15T09:30:02Z")));
    const row = board.apply(
      wire(event("e3", OrderStatus.PACKED, OrderStatus.PAID, "2026-01-15T09:30:03Z")),
    );

    expect(row).toMatchObject({
      id: "ord-1",
      status: OrderStatus.PACKED,
      previous: OrderStatus.PAID,
      items: 3,
      totalMinor: 3570,
      currency: "EUR",
      events: 3,
    });
    expect(board.orders).toHaveLength(1);
    expect(board.eventCount).toBe(3);
    expect(board.countByStatus.get(OrderStatus.PACKED)).toBe(1);
    expect(board.countByStatus.get(OrderStatus.PLACED)).toBe(0);
  });

  it("drops duplicate events", () => {
    const board = new OrderBoard();
    const e = event("e1", OrderStatus.PLACED, OrderStatus.UNSPECIFIED, "2026-01-15T09:30:01Z");
    expect(board.apply(e)).toBeDefined();
    expect(board.apply(e)).toBeUndefined();
    expect(board.eventCount).toBe(1);
  });

  it("counts late events without going back in state", () => {
    const board = new OrderBoard();
    board.apply(event("e2", OrderStatus.PAID, OrderStatus.PLACED, "2026-01-15T09:30:02Z"));
    const row = board.apply(
      event("e1", OrderStatus.PLACED, OrderStatus.UNSPECIFIED, "2026-01-15T09:30:01Z"),
    );
    expect(row?.status).toBe(OrderStatus.PAID);
    expect(row?.events).toBe(2);
  });

  it("sorts newest first and sums revenue without cancelled orders", () => {
    const board = new OrderBoard();
    board.apply(
      event("a", OrderStatus.PLACED, OrderStatus.UNSPECIFIED, "2026-01-15T09:30:01Z", "ord-a"),
    );
    board.apply(
      event("b", OrderStatus.CANCELLED, OrderStatus.PLACED, "2026-01-15T09:30:05Z", "ord-b"),
    );
    board.apply(
      event("c", OrderStatus.DELIVERED, OrderStatus.SHIPPED, "2026-01-15T09:30:03Z", "ord-c"),
    );
    expect(board.orders.map((r) => r.id)).toEqual(["ord-b", "ord-c", "ord-a"]);
    expect(board.revenue).toEqual(new Map([["EUR", 7140]]));
  });

  it("ignores events without order", () => {
    const e = event("e1", OrderStatus.PLACED, OrderStatus.UNSPECIFIED, "2026-01-15T09:30:01Z");
    expect(new OrderBoard().apply({ ...e, order: null })).toBeUndefined();
  });
});

describe("labels", () => {
  it("names statuses", () => {
    expect(statusLabel(OrderStatus.DELIVERED)).toBe("delivered");
    expect(statusLabel(OrderStatus.PACKED)).toBe("packed");
  });

  it("formats money", () => {
    expect(formatMoney(1290, "EUR", "en-US")).toBe("€12.90");
    expect(formatMoney(-500, "EUR", "en-US")).toBe("-€5.00");
    expect(formatMoney(100, "???", "en-US")).toBe("1.00 ???");
  });
});
