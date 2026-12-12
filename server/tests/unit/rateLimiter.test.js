import { afterEach, describe, expect, it, vi } from "vitest";
import { createRateLimiter, readPositiveInteger } from "../../src/utils/rateLimiter.js";

const makeResponse = () => ({
    headers: {},
    statusCode: null,
    body: null,
    set(name, value) {
        this.headers[name] = value;
        return this;
    },
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

const makeRequest = (ip) => ({
    ip,
    params: {}
});

describe("createRateLimiter", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
    });

    it("limits each generated key independently", () => {
        const limiter = createRateLimiter({
            windowMs: 60_000,
            max: 1,
            keyGenerator: (req) => req.ip
        });
        const next = vi.fn();

        limiter(makeRequest("192.0.2.1"), makeResponse(), next);
        limiter(makeRequest("192.0.2.2"), makeResponse(), next);

        expect(next).toHaveBeenCalledTimes(2);
    });

    it("returns 429 and Retry-After after the configured request count", () => {
        const limiter = createRateLimiter({
            windowMs: 60_000,
            max: 1,
            keyGenerator: (req) => req.ip
        });
        const req = makeRequest("192.0.2.1");
        const next = vi.fn();
        const firstResponse = makeResponse();
        const limitedResponse = makeResponse();

        limiter(req, firstResponse, next);
        limiter(req, limitedResponse, next);

        expect(limitedResponse.statusCode).toBe(429);
        expect(limitedResponse.headers["Retry-After"]).toBe("60");
        expect(limitedResponse.body.status).toBe("error");
        expect(next).toHaveBeenCalledTimes(1);
    });

    it("starts a fresh window after the previous one expires", () => {
        vi.useFakeTimers();
        const limiter = createRateLimiter({
            windowMs: 1_000,
            max: 1,
            keyGenerator: (req) => req.ip
        });
        const req = makeRequest("192.0.2.1");
        const next = vi.fn();

        limiter(req, makeResponse(), next);
        vi.advanceTimersByTime(1_000);
        limiter(req, makeResponse(), next);

        expect(next).toHaveBeenCalledTimes(2);
    });

    it("uses a fallback and rejects invalid environment values", () => {
        vi.stubEnv("TEST_RATE_LIMIT_VALUE", "");
        expect(readPositiveInteger("TEST_RATE_LIMIT_VALUE", 5)).toBe(5);

        vi.stubEnv("TEST_RATE_LIMIT_VALUE", "-1");
        expect(() => readPositiveInteger("TEST_RATE_LIMIT_VALUE", 5))
            .toThrow("TEST_RATE_LIMIT_VALUE must be a positive integer");
    });
});
