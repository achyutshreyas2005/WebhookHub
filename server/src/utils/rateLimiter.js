const MAX_RATE_LIMIT_KEYS = 10_000;
const CLEANUP_INTERVAL = 256;

export const readPositiveInteger = (name, fallback) => {
    const value = process.env[name];

    if (value === undefined || value === "") {
        return fallback;
    }

    const parsed = Number(value);

    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        throw new Error(`${name} must be a positive integer`);
    }

    return parsed;
};

export const createRateLimiter = ({ windowMs, max, keyGenerator }) => {
    if (
        !Number.isSafeInteger(windowMs) ||
        windowMs < 1 ||
        !Number.isSafeInteger(max) ||
        max < 1 ||
        typeof keyGenerator !== "function"
    ) {
        throw new TypeError("Invalid rate limiter configuration");
    }

    const requestsByKey = new Map();
    let requestsSinceCleanup = 0;

    return (req, res, next) => {
        const now = Date.now();
        const key = String(keyGenerator(req));
        let entry = requestsByKey.get(key);

        if (!entry || now >= entry.resetAt) {
            entry = {
                count: 0,
                resetAt: now + windowMs
            };
        }

        entry.count += 1;
        requestsByKey.delete(key);
        requestsByKey.set(key, entry);

        if (entry.count > max) {
            res.set("Retry-After", String(
                Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
            ));

            return res.status(429).json({
                status: "error",
                message: "Too many requests. Please try again later."
            });
        }

        requestsSinceCleanup += 1;

        if (requestsSinceCleanup >= CLEANUP_INTERVAL) {
            requestsSinceCleanup = 0;

            for (const [storedKey, storedEntry] of requestsByKey) {
                if (now >= storedEntry.resetAt) {
                    requestsByKey.delete(storedKey);
                }
            }
        }

        while (requestsByKey.size > MAX_RATE_LIMIT_KEYS) {
            requestsByKey.delete(requestsByKey.keys().next().value);
        }

        return next();
    };
};
