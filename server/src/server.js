
import dns from "node:dns";
import http from "node:http";
import "dotenv/config";

import app from "./app.js";
import connectDB from "./config/db.js";
import { initializeSocket } from "./sockets/socket.js";

// DNS configuration for MongoDB Atlas
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const PORT = process.env.PORT || 5000;

// Create an HTTP server using Express
const httpServer = http.createServer(app);

// Attach Socket.IO to the same HTTP server
initializeSocket(httpServer);

const startServer = async () => {
    await connectDB();

    httpServer.listen(PORT, () => {
        console.log(`WebhookHub server running on port ${PORT}`);
        console.log("Socket.IO initialized successfully");
    });
};

startServer();
