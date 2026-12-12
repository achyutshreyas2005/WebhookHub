
import express from "express";
import { receiveWebhook } from "../controllers/webhookController.js";
import {
    createRateLimiter,
    readPositiveInteger
} from "../utils/rateLimiter.js";

const router = express.Router();

const webhookLimiter = createRateLimiter({
    windowMs: readPositiveInteger("WEBHOOK_RATE_WINDOW_MS", 60 * 1000),
    max: readPositiveInteger("WEBHOOK_RATE_MAX", 600),
    keyGenerator: (req) => req.params.token
});

router.all("/:token", webhookLimiter, receiveWebhook);

export default router;
