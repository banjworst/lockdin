import { describe, expect, it } from "vitest";
import { applicationServerKey, pushSupport, readSubscription, type BrowserFeatures } from "./subscription";

describe("applicationServerKey", () => {
  it("decodes base64url without padding into the raw key bytes", () => {
    // 0x04 0xfb 0xff: "-" and "_" are base64url's + and /.
    expect(Array.from(applicationServerKey("BPv_"))).toEqual([0x04, 0xfb, 0xff]);
    expect(Array.from(applicationServerKey("BA"))).toEqual([0x04]);
  });

  it("gives the 65 bytes of an uncompressed P-256 public key", () => {
    const key = `B${"A".repeat(86)}`;
    expect(applicationServerKey(key)).toHaveLength(65);
  });
});

describe("readSubscription", () => {
  const valid = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "BKey", auth: "secret" } };

  it("keeps the endpoint and both keys", () => {
    expect(readSubscription(valid)).toEqual({ endpoint: valid.endpoint, p256dh: "BKey", auth: "secret" });
  });

  it("refuses endpoints that aren't https", () => {
    expect(readSubscription({ ...valid, endpoint: "http://push.example/abc" })).toBeNull();
    expect(readSubscription({ ...valid, endpoint: undefined })).toBeNull();
  });

  it("refuses missing or oversized keys", () => {
    expect(readSubscription({ endpoint: valid.endpoint, keys: { auth: "secret" } })).toBeNull();
    expect(readSubscription({ endpoint: valid.endpoint })).toBeNull();
    expect(readSubscription({ ...valid, keys: { p256dh: "B".repeat(201), auth: "secret" } })).toBeNull();
    expect(readSubscription({ ...valid, endpoint: `https://x/${"a".repeat(1000)}` })).toBeNull();
  });
});

describe("pushSupport", () => {
  const desktop: BrowserFeatures = {
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotification: true,
    isIos: false,
    isStandalone: false,
  };
  const iphoneTab: BrowserFeatures = { ...desktop, hasPushManager: false, hasNotification: false, isIos: true };

  it("is supported where the browser has everything web push needs", () => {
    expect(pushSupport(desktop)).toBe("supported");
  });

  it("asks iPhone users in a browser tab to add the app to the Home Screen", () => {
    expect(pushSupport(iphoneTab)).toBe("needs-home-screen");
  });

  it("is supported on an iPhone once opened from the Home Screen", () => {
    expect(pushSupport({ ...desktop, isIos: true, isStandalone: true })).toBe("supported");
  });

  it("is unsupported elsewhere without push", () => {
    expect(pushSupport({ ...desktop, hasPushManager: false })).toBe("unsupported");
    expect(pushSupport({ ...iphoneTab, isStandalone: true })).toBe("unsupported");
  });
});
