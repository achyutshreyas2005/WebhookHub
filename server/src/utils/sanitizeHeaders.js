const SENSITIVE_HEADER_NAMES = new Set([
    "authorization",
    "proxy-authorization",
    "cookie",
    "set-cookie",
    "proxy-authenticate"
]);

const CREDENTIAL_HEADER_PATTERN =
    /(^|[-_])(api[-_]?key|auth[-_]?token|access[-_]?token|refresh[-_]?token|client[-_]?secret|password|passwd|secret|credential|private[-_]?key)([-_]|$)/i;

export const sanitizeHeaders = (headers) => Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
        name,
        SENSITIVE_HEADER_NAMES.has(name.toLowerCase()) ||
        CREDENTIAL_HEADER_PATTERN.test(name)
            ? "[REDACTED]"
            : value
    ])
);
