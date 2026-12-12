
import Endpoint from "../models/Endpoint.js";
import Capture from "../models/Capture.js";
import { getIO } from "../sockets/socket.js";
import { sanitizeHeaders } from "../utils/sanitizeHeaders.js";

const MAX_BODY_SIZE = 64 * 1024;

export const receiveWebhook = async (req, res) => {
    let capture;

    try {
        const { token } = req.params;

        // 1. Find the endpoint using its secret token.
        const endpoint = await Endpoint.findOne({
            token,
            deleting: { $ne: true }
        });

        if (!endpoint) {
            return res.status(404).json({
                status: "error",
                message: "Webhook endpoint not found"
            });
        }

        // 2. Check the original request body size.
        const rawBody = req.body || Buffer.alloc(0);

        if (rawBody.length > MAX_BODY_SIZE) {
            return res.status(413).json({
                status: "error",
                message: "Payload exceeds 64 KB limit"
            });
        }

        // 3. Redact credential-bearing headers before persistence and broadcast.
        const headers = sanitizeHeaders(req.headers);

        // 4. Convert body into a readable format.
        const contentType = req.headers["content-type"] || "";
        let body = null;

        if (rawBody.length > 0) {
            if (contentType.includes("application/json")) {
                try {
                    body = JSON.parse(rawBody.toString("utf8"));
                } catch {
                    body = rawBody.toString("utf8");
                }
            } else if (
                contentType.startsWith("text/") ||
                contentType.includes("application/x-www-form-urlencoded")
            ) {
                body = rawBody.toString("utf8");
            } else {
                body = rawBody.toString("base64");
            }
        }

        // 5. Save capture for seven days.
        const expiresAt = new Date(
            Date.now() + 7 * 24 * 60 * 60 * 1000
        );

        capture = await Capture.create({
            endpointId: endpoint._id,
            method: req.method,
            headers,
            query: req.query,
            body,
            rawBody,
            contentType,
            expiresAt
        });

        // Deletion may have started while this request was being captured.
        const activeEndpoint = await Endpoint.exists({
            _id: endpoint._id,
            deleting: { $ne: true }
        });

        if (!activeEndpoint) {
            await Capture.deleteOne({ _id: capture._id });

            return res.status(404).json({
                status: "error",
                message: "Webhook endpoint not found"
            });
        }

        // Notify subscribed dashboard clients
        try {
            getIO()
                .to(`endpoint:${endpoint._id}`)
                .emit("webhook:received", {
                    _id: capture._id,
                    endpointId: capture.endpointId,
                    method: capture.method,
                    headers: capture.headers,
                    query: capture.query,
                    body: capture.body,
                    contentType: capture.contentType,
                    receivedAt: capture.receivedAt,
                    expiresAt: capture.expiresAt
                });
        } catch (socketError) {
            console.error("Socket notification failed:", socketError.message);
        }

        // 6. Acknowledge only after successful database insertion.
        return res.status(202).json({
            status: "success",
            message: "Webhook received successfully",
            captureId: capture._id
        });

    } catch (error) {
        console.error("Webhook capture error:", error.message);

        if (capture) {
            try {
                await Capture.deleteOne({ _id: capture._id });
            } catch (cleanupError) {
                console.error(
                    "Webhook capture cleanup failed:",
                    cleanupError.message
                );
            }
        }

        return res.status(503).json({
            status: "error",
            message: "Unable to store webhook"
        });
    }
};
