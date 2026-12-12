
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
import Endpoint from "../src/models/Endpoint.js";
import Capture from "../src/models/Capture.js";
import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";

beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 20000
    });
}, 30000);

afterAll(async () => {
    await mongoose.disconnect();
});


it("should receive and persist a valid JSON webhook", async () => {

    const email = `webhook_${Date.now()}@example.com`;
    const password = "TestPassword123";

    // 1. Register a test user
    await request(app)
        .post("/api/auth/register")
        .send({ email, password });

    // 2. Login
    const login = await request(app)
        .post("/api/auth/login")
        .send({ email, password });

    const token = login.body.token;

    // 3. Create a webhook endpoint
    const endpointResponse = await request(app)
        .post("/api/endpoints")
        .set("Authorization", `Bearer ${token}`)
        .send({ name: "Automated Webhook Test" });

    expect(endpointResponse.status).toBe(201);

    const endpointId = endpointResponse.body.endpoint.id;
    const webhookUrl = endpointResponse.body.endpoint.webhookUrl;

    // 4. Send a webhook request
    const payload = {
        event: "payment.success",
        amount: 1500,
        status: "completed"
    };

    const webhookResponse = await request(app)
        .post(new URL(webhookUrl).pathname)
        .send(payload)
        .set("Content-Type", "application/json");

    // 5. Verify HTTP response
    expect(webhookResponse.status).toBe(202);

    // 6. Verify MongoDB persistence
    const capture = await Capture.findOne({
        endpointId
    });

    expect(capture).not.toBeNull();
    expect(capture.method).toBe("POST");
    expect(capture.body).toEqual(payload);

});
it("should reject an unknown webhook token", async () => {
    const response = await request(app)
        .post("/hooks/this-is-an-invalid-token")
        .send({
            event: "test.event"
        });

    expect(response.status).toBe(404);
    expect(response.body.status).toBe("error");
});

it("should reject payloads larger than 64 KB", async () => {

    const largePayload = Buffer.alloc(65 * 1024, "a");

    const response = await request(app)
        .post("/hooks/test-oversized-token")
        .set("Content-Type", "application/octet-stream")
        .send(largePayload);

    expect(response.status).toBe(413);
    expect(response.body.status).toBe("error");
    expect(response.body.message).toBe("Payload exceeds 64 KB limit");

});

it("should store malformed JSON as text", async () => {

    const email = `malformed_${Date.now()}@example.com`;
    const password = "TestPassword123";

    await request(app)
        .post("/api/auth/register")
        .send({ email, password });

    const login = await request(app)
        .post("/api/auth/login")
        .send({ email, password });

    const endpointResponse = await request(app)
        .post("/api/endpoints")
        .set("Authorization", `Bearer ${login.body.token}`)
        .send({ name: "Malformed JSON Test" });

    const webhookUrl = endpointResponse.body.endpoint.webhookUrl;

    const malformedBody = '{"event": "payment.success"';

    const response = await request(app)
        .post(new URL(webhookUrl).pathname)
        .set("Content-Type", "application/json")
        .send(malformedBody);

    expect(response.status).toBe(202);

    const endpointId = endpointResponse.body.endpoint.id;

    const capture = await Capture.findOne({
        endpointId
    }).sort({ receivedAt: -1 });

    expect(capture).not.toBeNull();
    expect(capture.body).toBe(malformedBody);

});

it("should correctly store a plain-text webhook payload", async () => {

    const email = `text_${Date.now()}@example.com`;
    const password = "TestPassword123";

    await request(app)
        .post("/api/auth/register")
        .send({ email, password });

    const login = await request(app)
        .post("/api/auth/login")
        .send({ email, password });

    const endpointResponse = await request(app)
        .post("/api/endpoints")
        .set("Authorization", `Bearer ${login.body.token}`)
        .send({ name: "Plain Text Test" });

    const webhookUrl = endpointResponse.body.endpoint.webhookUrl;
    const endpointId = endpointResponse.body.endpoint.id;

    const payload = "Payment received successfully";

    const response = await request(app)
        .post(new URL(webhookUrl).pathname)
        .set("Content-Type", "text/plain")
        .send(payload);

    expect(response.status).toBe(202);

    const capture = await Capture.findOne({
        endpointId
    });

    expect(capture).not.toBeNull();
    expect(capture.body).toBe(payload);

});

it("should store binary webhook payload as Base64", async () => {

    const email = `binary_${Date.now()}@example.com`;
    const password = "TestPassword123";

    await request(app)
        .post("/api/auth/register")
        .send({ email, password });

    const login = await request(app)
        .post("/api/auth/login")
        .send({ email, password });

    const endpointResponse = await request(app)
        .post("/api/endpoints")
        .set("Authorization", `Bearer ${login.body.token}`)
        .send({ name: "Binary Payload Test" });

    const endpointId = endpointResponse.body.endpoint.id;
    const webhookUrl = endpointResponse.body.endpoint.webhookUrl;

    const binaryPayload = Buffer.from([0, 1, 2, 255, 128, 65]);
    const expectedBase64 = binaryPayload.toString("base64");

    const response = await request(app)
        .post(new URL(webhookUrl).pathname)
        .set("Content-Type", "application/octet-stream")
        .send(binaryPayload);

    expect(response.status).toBe(202);

    const capture = await Capture.findOne({ endpointId });

    expect(capture).not.toBeNull();
    expect(capture.body).toBe(expectedBase64);

});

it("should accept an empty webhook payload", async () => {

    const email = `empty_${Date.now()}@example.com`;
    const password = "TestPassword123";

    await request(app)
        .post("/api/auth/register")
        .send({ email, password });

    const login = await request(app)
        .post("/api/auth/login")
        .send({ email, password });

    const endpointResponse = await request(app)
        .post("/api/endpoints")
        .set("Authorization", `Bearer ${login.body.token}`)
        .send({ name: "Empty Payload Test" });

    const endpointId = endpointResponse.body.endpoint.id;
    const webhookUrl = endpointResponse.body.endpoint.webhookUrl;

    const response = await request(app)
        .post(new URL(webhookUrl).pathname)
        .set("Content-Type", "application/json")
        .send("");

    expect(response.status).toBe(202);

    const capture = await Capture.findOne({ endpointId });

    expect(capture).not.toBeNull();
    expect(capture.body).toBeNull();

});
