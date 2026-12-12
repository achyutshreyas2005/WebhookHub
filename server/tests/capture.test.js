
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

import "dotenv/config";
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from "vitest";

import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";

import Capture from "../src/models/Capture.js";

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

    it("should retrieve an individual capture", async () => {
        const response = await request(app)
            .get(`/api/endpoints/${endpointId}/captures/${captureId}`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.data._id).toBe(captureId);
        expect(response.body.data.body.event).toBe("capture.test");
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
});
