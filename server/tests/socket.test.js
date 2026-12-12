import "dotenv/config";
import dns from "node:dns";
import { once } from "node:events";
import http from "node:http";
import mongoose from "mongoose";
import { io as createSocketClient } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import Endpoint from "../src/models/Endpoint.js";
import User from "../src/models/User.js";
import { initializeSocket } from "../src/sockets/socket.js";
import jwt from "jsonwebtoken";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

let httpServer;
let socketServer;
let baseUrl;
const clients = [];

beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 20000
    });

    httpServer = http.createServer(app);
    socketServer = initializeSocket(httpServer);
    httpServer.listen(0);
    await once(httpServer, "listening");
    baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
}, 30000);

afterAll(async () => {
    for (const client of clients) {
        client.disconnect();
    }

    if (socketServer) {
        await new Promise((resolve) => socketServer.close(resolve));
    }

    await mongoose.disconnect();
});

describe("Socket.IO endpoint subscriptions", () => {
    it("enforces the subscription cap under concurrent requests", async () => {
        const user = await User.create({
            email: `socket_${Date.now()}@example.com`,
            passwordHash: "unused-test-hash"
        });
        const endpoints = await Endpoint.create(
            Array.from({ length: 11 }, (_, index) => ({
                ownerId: user._id,
                name: `Socket endpoint ${index}`,
                token: `socket-test-${user._id}-${index}`
            }))
        );
        const token = jwt.sign(
            { sub: user._id.toString() },
            process.env.JWT_SECRET,
            { expiresIn: "1h" }
        );
        const client = createSocketClient(baseUrl, {
            auth: { token },
            transports: ["websocket"]
        });
        clients.push(client);

        await new Promise((resolve, reject) => {
            client.once("connect", resolve);
            client.once("connect_error", reject);
        });

        const successes = [];
        const errors = [];
        let finish;
        const allResults = new Promise((resolve) => {
            finish = resolve;
        });
        const collectResult = () => {
            if (successes.length + errors.length === endpoints.length) {
                finish();
            }
        };

        client.on("subscription:success", (event) => {
            successes.push(event);
            collectResult();
        });
        client.on("subscription:error", (event) => {
            errors.push(event);
            collectResult();
        });

        for (const endpoint of endpoints) {
            client.emit("subscribe:endpoint", endpoint._id.toString());
        }

        let timeout;
        try {
            await Promise.race([
                allResults,
                new Promise((_, reject) => {
                    timeout = setTimeout(
                        () => reject(new Error("Timed out waiting for subscriptions")),
                        5_000
                    );
                })
            ]);
        } finally {
            clearTimeout(timeout);
        }

        expect(successes).toHaveLength(10);
        expect(errors).toHaveLength(1);
        expect(errors[0].message).toBe("Maximum endpoint subscriptions reached");

        const liveCapturePromise = new Promise((resolve) => {
            client.once("webhook:received", resolve);
        });
        const webhookResponse = await request(app)
            .post(`/hooks/${endpoints[0].token}`)
            .set("X-Auth-Token", "socket-secret-token")
            .set("Content-Type", "application/json")
            .send({ event: "socket.redaction.test" });
        const liveCapture = await liveCapturePromise;

        expect(webhookResponse.status).toBe(202);
        expect(liveCapture.headers["x-auth-token"]).toBe("[REDACTED]");
        expect(JSON.stringify(liveCapture)).not.toContain("socket-secret-token");
    }, 15000);
});
