import express from "express";
import { register, login } from "../controllers/authController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import {
    createRateLimiter,
    readPositiveInteger
} from "../utils/rateLimiter.js";

const router = express.Router();

const registrationLimiter = createRateLimiter({
    windowMs: readPositiveInteger("AUTH_REGISTER_RATE_WINDOW_MS", 60 * 60 * 1000),
    max: readPositiveInteger("AUTH_REGISTER_RATE_MAX", 10),
    keyGenerator: (req) => req.ip
});

const loginLimiter = createRateLimiter({
    windowMs: readPositiveInteger("AUTH_LOGIN_RATE_WINDOW_MS", 15 * 60 * 1000),
    max: readPositiveInteger("AUTH_LOGIN_RATE_MAX", 30),
    keyGenerator: (req) => req.ip
});

router.post("/register", registrationLimiter, register);
router.post("/login", loginLimiter, login);

router.get("/test-protected", authMiddleware, (req, res) => {
    res.status(200).json({
        status: "success",
        message: "You are authenticated!",
        userId: req.userId
    });
});

export default router;