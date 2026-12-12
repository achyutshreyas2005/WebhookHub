
import express from "express";
import cors from "cors";

import authRoutes from "./routes/authRoutes.js";
import endpointRoutes from "./routes/endpointRoutes.js";
import webhookRoutes from "./routes/webhookRoutes.js";

const app = express();

app.use(cors({
    origin: "http://localhost:5173"
}));

// Webhook requests must be parsed as raw buffers.
// This route must come before express.json().
app.use(
    "/hooks",
    express.raw({
        type: "*/*",
        limit: "64kb"
    }),
    webhookRoutes
);

// Parse JSON for normal API routes.
app.use(express.json());

app.get("/health", (req, res) => {
    res.status(200).json({
        status: "success",
        message: "WebhookHub API is running"
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/endpoints", endpointRoutes);

// Return a clean JSON response for oversized webhook requests.
app.use((err, req, res, next) => {
    if (err.type === "entity.too.large") {
        return res.status(413).json({
            status: "error",
            message: "Payload exceeds 64 KB limit"
        });
    }

    console.error("Application error:", err.message);

    return res.status(500).json({
        status: "error",
        message: "Internal server error"
    });
});

export default app;
