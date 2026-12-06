/** One message from the Pulsar WebSocket reader endpoint. */
export interface ReaderFrame {
  messageId: string;
  /** Fory bytes of a v2 OrderEvent (base64 in the JSON frame). */
  payload: Uint8Array;
  publishTime?: Date;
}

/** Parses `{"messageId": "...", "payload": "<base64>", "publishTime": "..."}`. */
export function parseFrame(text: string): ReaderFrame {
  const json: unknown = JSON.parse(text);
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new Error("reader frame is not a JSON object");
  }
  const { messageId, payload, publishTime } = json as Record<string, unknown>;
  if (typeof messageId !== "string" || typeof payload !== "string") {
    throw new Error("reader frame without messageId or payload");
  }
  const published = typeof publishTime === "string" ? new Date(publishTime) : undefined;
  return {
    messageId,
    payload: base64ToBytes(payload),
    publishTime: published && !Number.isNaN(published.getTime()) ? published : undefined,
  };
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
