
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

import "dotenv/config";
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    vi
} from "vitest";

import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";

import Capture from "../src/models/Capture.js";
import Endpoint from "../src/models/Endpoint.js";

beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 20000
    });
}, 30000);

afterAll(async () => {
    await mongoose.disconnect();
});


describe("Capture API", () => {
    let token;
    let endpointId;
    let captureId;

    beforeAll(async () => {
        const email = `capture_${Date.now()}@example.com`;
        const password = "TestPassword123";

        // Register and login
        await request(app)
            .post("/api/auth/register")
            .send({ email, password });

        const login = await request(app)
            .post("/api/auth/login")
            .send({ email, password });

        token = login.body.token;

        // Create endpoint
        const endpointResponse = await request(app)
            .post("/api/endpoints")
            .set("Authorization", `Bearer ${token}`)
            .send({ name: "Capture API Test" });

        endpointId = endpointResponse.body.endpoint.id;

        // Send a webhook
        await request(app)
            .post(new URL(
                endpointResponse.body.endpoint.webhookUrl
            ).pathname)
            .set("Content-Type", "application/json")
            .send({ event: "capture.test", amount: 500 });

        const capture = await Capture.findOne({
            endpointId
        });

        captureId = capture._id.toString();
    });

    it("should list captures for an endpoint", async () => {
        const response = await request(app)
            .get(`/api/endpoints/${endpointId}/captures`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(1);
        expect(response.body.pagination.total).toBe(1);
    });

    it("should cap capture pagination offsets", async () => {
        const response = await request(app)
            .get(`/api/endpoints/${endpointId}/captures?page=999999999&limit=1`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.pagination.page).toBe(10001);
        expect(response.body.pagination.limit).toBe(1);
        expect(response.body.data).toEqual([]);
    });

    it("should treat negative capture pages as the first page", async () => {
        const response = await request(app)
            .get(`/api/endpoints/${endpointId}/captures?page=-5`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.pagination.page).toBe(1);
    });

    it("should retrieve an individual capture", async () => {
        const response = await request(app)
            .get(`/api/endpoints/${endpointId}/captures/${captureId}`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.data._id).toBe(captureId);
        expect(response.body.data.body.event).toBe("capture.test");
    });

    it("should expose only redacted credential headers in capture APIs", async () => {
        const webhookUrl = await request(app)
            .post(`/api/endpoints`)
            .set("Authorization", `Bearer ${token}`)
            .send({ name: "Header Redaction Test" });

        const redactionEndpointId = webhookUrl.body.endpoint.id;
        const incomingUrl = webhookUrl.body.endpoint.webhookUrl;

        await request(app)
            .post(new URL(incomingUrl).pathname)
            .set("Content-Type", "application/json")
            .set("X-Auth-Token", "secret-token")
            .set("X-Client-Secret", "secret-client")
            .set("X-Trace-Id", "trace-123")
            .send({ event: "headers.test" });

        const response = await request(app)
            .get(`/api/endpoints/${redactionEndpointId}/captures`)
            .set("Authorization", `Bearer ${token}`);
        const storedCapture = await Capture.findOne({
            endpointId: redactionEndpointId
        });

        expect(response.status).toBe(200);
        expect(response.body.data[0].headers["x-auth-token"]).toBe("[REDACTED]");
        expect(response.body.data[0].headers["x-client-secret"]).toBe("[REDACTED]");
        expect(response.body.data[0].headers["x-trace-id"]).toBe("trace-123");
        expect(storedCapture.headers["x-auth-token"]).toBe("[REDACTED]");
        expect(JSON.stringify(response.body)).not.toContain("secret-token");
        expect(JSON.stringify(response.body)).not.toContain("secret-client");
    });

    it("should delete an individual capture", async () => {
        const response = await request(app)
            .delete(`/api/endpoints/${endpointId}/captures/${captureId}`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.status).toBe("success");

        const deletedCapture = await Capture.findById(captureId);

        expect(deletedCapture).toBeNull();
    });

    it("keeps a failed endpoint deletion hidden and allows cleanup to be retried", async () => {
        const endpointResponse = await request(app)
            .post("/api/endpoints")
            .set("Authorization", `Bearer ${token}`)
            .send({ name: "Retryable Delete Test" });
        const retryEndpointId = endpointResponse.body.endpoint.id;
        const retryWebhookUrl = endpointResponse.body.endpoint.webhookUrl;

        await request(app)
            .post(new URL(retryWebhookUrl).pathname)
            .set("Content-Type", "application/json")
            .send({ event: "delete.retry.test" });

        const deleteManySpy = vi.spyOn(Capture, "deleteMany")
            .mockRejectedValueOnce(new Error("simulated database failure"));

        let failedDeletion;
        try {
            failedDeletion = await request(app)
                .delete(`/api/endpoints/${retryEndpointId}`)
                .set("Authorization", `Bearer ${token}`);
        } finally {
            deleteManySpy.mockRestore();
        }

        expect(failedDeletion.status).toBe(500);
        const endpointAfterFailure = await Endpoint.findById(retryEndpointId);
        expect(endpointAfterFailure.deleting).toBe(true);

        const webhookAfterFailure = await request(app)
            .post(new URL(retryWebhookUrl).pathname)
            .send({ event: "should.not.be.accepted" });
        expect(webhookAfterFailure.status).toBe(404);

        const visibleEndpoints = await request(app)
            .get("/api/endpoints")
            .set("Authorization", `Bearer ${token}`);
        expect(visibleEndpoints.body.data).not.toContainEqual(
            expect.objectContaining({ id: retryEndpointId })
        );

        const retriedDeletion = await request(app)
            .delete(`/api/endpoints/${retryEndpointId}`)
            .set("Authorization", `Bearer ${token}`);

        expect(retriedDeletion.status).toBe(200);
        expect(await Endpoint.findById(retryEndpointId)).toBeNull();
        expect(await Capture.countDocuments({
            endpointId: retryEndpointId
        })).toBe(0);
    });
});
