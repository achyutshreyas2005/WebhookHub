
import { io } from "socket.io-client";

const token = process.env.TEST_JWT;
const endpointId = process.env.TEST_ENDPOINT_ID;
const serverUrl = process.env.TEST_SERVER_URL || "http://localhost:5000";

if (!token || !endpointId) {
  throw new Error("Set TEST_JWT and TEST_ENDPOINT_ID first.");
}

const socket = io(serverUrl, {
  auth: { token },
});

socket.on("connect", () => {
  console.log("Socket connected:", socket.id);
  socket.emit("subscribe:endpoint", endpointId);
});

socket.on("subscription:success", (data) => {
  console.log("Subscribed successfully:", data);
});

socket.on("subscription:error", (error) => {
  console.log("Subscription failed:", error.message);
});

socket.on("webhook:received", (capture) => {
  console.log("LIVE WEBHOOK RECEIVED:");
  console.log(capture);
});

socket.on("connect_error", (error) => {
  console.log("Connection error:", error.message);
});
