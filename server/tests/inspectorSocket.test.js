import { describe, expect, it, vi } from "vitest";
import {
  addCaptureIfMissing,
  getCaptureRows,
  mergeCaptureRows
} from "../../client/src/services/captureHistory.js";
import { startInspectorSocket } from "../../client/src/services/inspectorSocket.js";

class FakeSocket {
  id = "socket-test-id";
  io = { engine: { transport: { name: "websocket" } } };
  listeners = new Map();
  emitted = [];
  disconnected = false;

  on(event, listener) {
    const listeners = this.listeners.get(event) || new Set();
    listeners.add(listener);
    this.listeners.set(event, listeners);
    return this;
  }

  off(event, listener) {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  emit(event, ...args) {
    this.emitted.push({ event, args });
    return this;
  }

  disconnect() {
    this.disconnected = true;
    return this;
  }

  trigger(event, ...args) {
    for (const listener of this.listeners.get(event) || []) {
      listener(...args);
    }
  }
}

describe("Capture Inspector socket lifecycle", () => {
  it("reads captures from the actual REST response data field", () => {
    const captures = [{ _id: "capture-1" }];

    expect(getCaptureRows({ data: captures })).toEqual(captures);
    expect(getCaptureRows({ data: { pagination: {} } })).toEqual([]);
  });

  it("re-subscribes and reloads missed history on reconnect without duplicates", async () => {
    const socket = new FakeSocket();
    const historicalCapture = {
      _id: "capture-old",
      receivedAt: "2026-12-12T10:00:00.000Z"
    };
    const liveCapture = {
      _id: "capture-live",
      receivedAt: "2026-12-12T10:01:00.000Z"
    };
    let rows = [];
    const reloadHistory = vi.fn(async () => {
      rows = mergeCaptureRows(
        rows,
        getCaptureRows({ data: [historicalCapture, liveCapture] })
      );
    });

    startInspectorSocket(
      () => socket,
      "safe-test-jwt",
      "endpoint-1",
      {
        reloadHistory,
        onStatus: vi.fn(),
        onCapture: (capture) => {
          rows = addCaptureIfMissing(rows, capture);
        },
        onAuthenticationError: vi.fn()
      }
    );

    socket.trigger("connect");
    socket.trigger("webhook:received", liveCapture);
    socket.trigger("webhook:received", liveCapture);

    expect(reloadHistory).not.toHaveBeenCalled();
    expect(rows.filter((capture) => capture._id === "capture-live")).toHaveLength(1);

    socket.trigger("disconnect", "transport close");
    socket.trigger("connect");

    expect(socket.emitted.filter(({ event }) => event === "subscribe:endpoint"))
      .toHaveLength(2);
    expect(socket.emitted[1].args).toEqual(["endpoint-1"]);
    expect(reloadHistory).toHaveBeenCalledTimes(1);
    expect(rows.map((capture) => capture._id)).toEqual([
      "capture-live",
      "capture-old"
    ]);
  });

  it("creates one socket and removes its event listeners on cleanup", () => {
    const socket = new FakeSocket();
    const createSocket = vi.fn(() => socket);
    const callbacks = {
      reloadHistory: vi.fn(),
      onStatus: vi.fn(),
      onCapture: vi.fn(),
      onAuthenticationError: vi.fn()
    };
    const cleanup = startInspectorSocket(
      createSocket,
      "safe-test-jwt",
      "endpoint-1",
      callbacks
    );

    expect(createSocket).toHaveBeenCalledTimes(1);
    for (const event of [
      "connect",
      "disconnect",
      "connect_error",
      "subscription:success",
      "subscription:error",
      "webhook:received",
      "auth:expired"
    ]) {
      expect(socket.listeners.get(event).size).toBe(1);
    }

    cleanup("test cleanup");

    expect(socket.disconnected).toBe(true);
    for (const listeners of socket.listeners.values()) {
      expect(listeners.size).toBe(0);
    }
  });

  it("stops reconnecting and requests reauthentication for an expired JWT", () => {
    const socket = new FakeSocket();
    const onAuthenticationError = vi.fn();
    const onStatus = vi.fn();
    startInspectorSocket(
      () => socket,
      "safe-test-jwt",
      "endpoint-1",
      {
        reloadHistory: vi.fn(),
        onStatus,
        onCapture: vi.fn(),
        onAuthenticationError
      }
    );

    socket.trigger("connect_error", new Error("Invalid or expired token"));

    expect(socket.disconnected).toBe(true);
    expect(onAuthenticationError).toHaveBeenCalledTimes(1);
    expect(onStatus).toHaveBeenCalledWith(
      "Session expired. Please sign in again."
    );
  });
});
