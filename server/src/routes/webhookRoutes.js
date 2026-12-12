
import express from "express";
import { receiveWebhook } from "../controllers/webhookController.js";

const router = express.Router();

router.all("/:token", receiveWebhook);

export default router;
