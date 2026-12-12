import { describe, expect, it } from "vitest";
import { sanitizeHeaders } from "../../src/utils/sanitizeHeaders.js";

describe("sanitizeHeaders", () => {
    it("redacts standard and credential-bearing headers case-insensitively", () => {
        const headers = sanitizeHeaders({
            Authorization: "Bearer token",
            "proxy-authorization": "Basic credentials",
            Cookie: "session=secret",
            "X-API-Key": "api-secret",
            "X-Auth-Token": "token-secret",
            "X-Client-Secret": "client-secret",
            "X-Trace-Id": "trace-123"
        });

        expect(headers).toEqual({
            Authorization: "[REDACTED]",
            "proxy-authorization": "[REDACTED]",
            Cookie: "[REDACTED]",
            "X-API-Key": "[REDACTED]",
            "X-Auth-Token": "[REDACTED]",
            "X-Client-Secret": "[REDACTED]",
            "X-Trace-Id": "trace-123"
        });
    });

    it("does not mutate the source headers", () => {
        const original = { "x-api-key": "secret", "x-request-id": "123" };

        sanitizeHeaders(original);

        expect(original["x-api-key"]).toBe("secret");
    });
});
