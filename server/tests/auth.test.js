
import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 20000
    });
}, 30000);

afterAll(async () => {
    await mongoose.disconnect();
});

describe("Authentication API", () => {

    it("should register a new user", async () => {

        const uniqueEmail = `test_${Date.now()}@example.com`;

        const response = await request(app)
            .post("/api/auth/register")
            .send({
                email: uniqueEmail,
                password: "TestPassword123"
            });

        expect(response.status).toBe(201);
        expect(response.body.status).toBe("success");

    }, 15000);

});

it("should login an existing user and return a JWT", async () => {
    const email = `login_${Date.now()}@example.com`;
    const password = "TestPassword123";

    // Register the user first
    await request(app)
        .post("/api/auth/register")
        .send({ email, password });

    // Attempt login
    const response = await request(app)
        .post("/api/auth/login")
        .send({ email, password });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("success");
    expect(response.body.token).toBeDefined();
});

it("should reject an incorrect password", async () => {
    const email = `wrong_${Date.now()}@example.com`;

    await request(app)
        .post("/api/auth/register")
        .send({
            email,
            password: "CorrectPassword123"
        });

    const response = await request(app)
        .post("/api/auth/login")
        .send({
            email,
            password: "WrongPassword123"
        });

    expect(response.status).toBe(401);
    expect(response.body.status).toBe("error");
});

it("should reject requests without a JWT", async () => {
    const response = await request(app)
        .get("/api/auth/test-protected");

    expect(response.status).toBe(401);
    expect(response.body.status).toBe("error");
});

it("should reject an invalid JWT", async () => {
    const response = await request(app)
        .get("/api/auth/test-protected")
        .set("Authorization", "Bearer invalid.token.value");

    expect(response.status).toBe(401);
    expect(response.body.status).toBe("error");
});

it("should prevent one user from accessing another user's endpoint", async () => {
    const email1 = `owner_${Date.now()}@example.com`;
    const email2 = `other_${Date.now()}@example.com`;

    const password = "TestPassword123";

    // Register two users
    await request(app)
        .post("/api/auth/register")
        .send({ email: email1, password });

    await request(app)
        .post("/api/auth/register")
        .send({ email: email2, password });

    // Login as User B
    const login2 = await request(app)
        .post("/api/auth/login")
        .send({ email: email2, password });

    // User B creates a private endpoint
    const endpointResponse = await request(app)
        .post("/api/endpoints")
        .set("Authorization", `Bearer ${login2.body.token}`)
        .send({ name: "Private Endpoint" });

    const endpointId = endpointResponse.body.endpoint.id;

    // Login as User A
    const login1 = await request(app)
        .post("/api/auth/login")
        .send({ email: email1, password });

    // User A tries to access User B's captures
    const response = await request(app)
        .get(`/api/endpoints/${endpointId}/captures`)
        .set("Authorization", `Bearer ${login1.body.token}`);

    expect(response.status).toBe(404);
    expect(response.body.status).toBe("error");
});
