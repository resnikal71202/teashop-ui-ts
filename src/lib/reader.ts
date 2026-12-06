/** Browser client for Pulsar's WebSocket reader endpoint. */
import { parseFrame, type ReaderFrame } from "./frame";

export type ReaderState = "connecting" | "open" | "closed";

export interface ReaderOptions {
  /** e.g. `ws://localhost:8080` */
  serviceUrl: string;
  /** e.g. `persistent/teashop/orders/events-v2` */
  topic: string;
  onFrame: (frame: ReaderFrame) => void;
  onState: (state: ReaderState, detail: string) => void;
  onError?: (error: unknown) => void;
}

/**
 * Reads a topic from the beginning and follows it.
 *
 * Uses `/ws/v2/reader/...`, which leaves no durable subscription behind. After a
 * disconnect it reconnects with backoff and resumes at the last message it saw;
 * OrderBoard drops that duplicate.
 */
export class PulsarReader {
  private socket?: WebSocket;
  private resumeFrom = "earliest";
  private backoffMs = 1000;
  private stopped = false;

  constructor(private readonly options: ReaderOptions) {}

  get url(): string {
    const { serviceUrl, topic } = this.options;
    return `${serviceUrl}/ws/v2/reader/${topic}?messageId=${encodeURIComponent(this.resumeFrom)}`;
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.socket?.close();
  }

  private connect(): void {
    const { onState } = this.options;
    onState("connecting", this.url);
    const socket = new WebSocket(this.url);
    this.socket = socket;
    socket.addEventListener("open", () => {
      this.backoffMs = 1000;
      onState("open", this.url);
    });
    socket.addEventListener("message", (event) => this.onMessage(socket, event));
    socket.addEventListener("close", (event) => {
      if (this.socket !== socket) return;
      this.socket = undefined;
      if (this.stopped) {
        onState("closed", "stopped");
        return;
      }
      const wait = this.backoffMs;
      this.backoffMs = Math.min(wait * 2, 30_000);
      onState("closed", `code ${event.code}, retry in ${wait / 1000}s`);
      setTimeout(() => this.connect(), wait);
    });
  }

  private onMessage(socket: WebSocket, event: MessageEvent): void {
    if (typeof event.data !== "string") return;
    try {
      const frame = parseFrame(event.data);
      this.resumeFrom = frame.messageId;
      // Acknowledge, so the broker keeps sending (flow control permits).
      socket.send(JSON.stringify({ messageId: frame.messageId }));
      this.options.onFrame(frame);
    } catch (error) {
      this.options.onError?.(error);
    }
  }
}
