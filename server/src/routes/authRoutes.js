import express from "express";
import { register, login } from "../controllers/authController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);

router.get("/test-protected", authMiddleware, (req, res) => {
    res.status(200).json({
        status: "success",
        message: "You are authenticated!",
        userId: req.userId
    });
});

export default router;