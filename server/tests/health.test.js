
import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("Health Check API", () => {

    it("should return 200 when the API is running", async () => {

        const response = await request(app)
            .get("/health");

        expect(response.status).toBe(200);

        expect(response.body.status).toBe("success");

        expect(response.body.message)
            .toBe("WebhookHub API is running");

    });

});
