<script lang="ts">
  import { onDestroy } from "svelte";
  import { deserializeOrderEvent, OrderStatus } from "teashop-orders/v2";
  import { formatMoney, OrderBoard, STATUSES, statusLabel, type OrderRow } from "./lib/board";
  import type { ReaderFrame } from "./lib/frame";
  import { PulsarReader, type ReaderState } from "./lib/reader";

  const TOPIC = "persistent/teashop/orders/events-v2";
  const MAX_LOG = 200;

  interface LogEntry {
    key: number;
    at: Date;
    text: string;
    error: boolean;
  }

  // Pulsar's WebSocket base URL: ?pulsar=ws://host:8080, default port 8080 on this host.
  const serviceUrl =
    new URLSearchParams(location.search).get("pulsar") ?? `ws://${location.hostname}:8080`;

  const board = new OrderBoard();
  let rows = $state<OrderRow[]>([]);
  let eventCount = $state(0);
  let counts = $state(board.countByStatus);
  let revenue = $state(board.revenue);
  let flash = $state<string>();
  let connection = $state<{ state: ReaderState; detail: string }>({
    state: "connecting",
    detail: "",
  });
  let log = $state<LogEntry[]>([]);
  let logKey = 0;

  function addLog(text: string, error = false) {
    log = [{ key: logKey++, at: new Date(), text, error }, ...log].slice(0, MAX_LOG);
  }

  function onFrame(frame: ReaderFrame) {
    const event = deserializeOrderEvent(frame.payload);
    const row = board.apply(event);
    if (!row) return;
    rows = board.orders;
    eventCount = board.eventCount;
    counts = board.countByStatus;
    revenue = board.revenue;
    flash = row.id;
    const from =
      event.previousStatus === OrderStatus.UNSPECIFIED
        ? ""
        : `${statusLabel(event.previousStatus)} → `;
    addLog(`${row.id} ${from}${statusLabel(event.order!.status)}`);
  }

  const reader = new PulsarReader({
    serviceUrl,
    topic: TOPIC,
    onFrame,
    onState: (state, detail) => {
      connection = { state, detail };
      if (state === "closed") addLog(`disconnected: ${detail}`, true);
    },
    onError: (error) => addLog(`could not decode a message: ${String(error)}`, true),
  });
  reader.start();
  onDestroy(() => reader.stop());

  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour12: false });
  const revenueText = $derived(
    revenue.size === 0
      ? formatMoney(0, "EUR")
      : [...revenue].map(([currency, sum]) => formatMoney(sum, currency)).join(" + "),
  );
</script>

<header>
  <h1>Teashop <span class="muted">orders v2</span></h1>
  <div class="pill {connection.state}" title={connection.detail}>
    {#if connection.state === "open"}live{:else if connection.state === "connecting"}connecting…{:else}disconnected{/if}
  </div>
</header>

<section class="stats">
  <div class="stat"><b>{rows.length}</b>orders</div>
  <div class="stat"><b>{eventCount}</b>events</div>
  {#each STATUSES as status (status)}
    <div class="stat"><b>{counts.get(status) ?? 0}</b>{statusLabel(status)}</div>
  {/each}
  <div class="stat"><b>{revenueText}</b>revenue (not cancelled)</div>
</section>

<main>
  <section>
    <h2>Orders</h2>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th>Order</th><th>Customer</th><th>Status</th><th class="num">Items</th>
            <th class="num">Total</th><th>Placed</th><th>Updated</th><th class="num">Events</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.id)}
            <tr class:flash={row.id === flash}>
              <td>{row.id}</td>
              <td>{row.customerId}</td>
              <td class="status {statusLabel(row.status)}">
                {#if row.previous !== OrderStatus.UNSPECIFIED}
                  <span class="arrow">{statusLabel(row.previous)} →</span>
                {/if}
                {statusLabel(row.status)}
              </td>
              <td class="num">{row.items}</td>
              <td class="num">{formatMoney(row.totalMinor, row.currency)}</td>
              <td>{time(row.placedAt)}</td>
              <td>{time(row.updatedAt)}</td>
              <td class="num">{row.events}</td>
            </tr>
          {:else}
            <tr class="empty">
              <td colspan="8">No events yet. Start the producer in teashop-orders.</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
  <aside>
    <h2>Event log</h2>
    <ol class="log">
      {#each log as entry (entry.key)}
        <li class:error={entry.error}><time>{time(entry.at)}</time>{entry.text}</li>
      {/each}
    </ol>
  </aside>
</main>

<footer class="muted">
  Fory over the Pulsar WebSocket reader · <code>{serviceUrl} · {TOPIC}</code>
</footer>
