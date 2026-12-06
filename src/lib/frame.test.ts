import { describe, expect, it } from "vitest";
import { parseFrame } from "./frame";

describe("parseFrame", () => {
  it("decodes the base64 payload", () => {
    const frame = parseFrame(
      JSON.stringify({
        messageId: "CAEQAA==",
        payload: "AQID/w==",
        publishTime: "2026-01-15T09:30:01.000Z",
      }),
    );
    expect(frame.messageId).toBe("CAEQAA==");
    expect([...frame.payload]).toEqual([1, 2, 3, 255]);
    expect(frame.publishTime?.toISOString()).toBe("2026-01-15T09:30:01.000Z");
  });

  it("rejects frames without payload", () => {
    expect(() => parseFrame(JSON.stringify({ messageId: "x" }))).toThrow(/payload/);
    expect(() => parseFrame("[]")).toThrow(/object/);
  });

  it("ignores a bad publishTime", () => {
    expect(
      parseFrame(JSON.stringify({ messageId: "x", payload: "", publishTime: "no" })).publishTime,
    ).toBeUndefined();
  });
});
