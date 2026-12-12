import express from "express";
import {
    getCaptures,
    getCaptureById,
    deleteCapture
} from "../controllers/captureController.js";

import {
    createEndpoint,
    getEndpoints,
    deleteEndpoint
} from "../controllers/endpointController.js";



import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", authMiddleware, createEndpoint);

router.get("/", authMiddleware, getEndpoints);

router.delete("/:id", authMiddleware, deleteEndpoint);

router.get("/:id/captures", authMiddleware, getCaptures);

router.get("/:id/captures/:captureId", authMiddleware, getCaptureById);
router.delete(
    "/:id/captures/:captureId",
    authMiddleware,
    deleteCapture
);

export default router;