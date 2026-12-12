
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Endpoint from "../models/Endpoint.js";

let io;

const MAX_SUBSCRIPTIONS = 10;

const initializeSocket = (httpServer) => {
    io = new Server(httpServer, {
        cors: {
            origin: process.env.CLIENT_URL || "http://localhost:5173",
            methods: ["GET", "POST"]
        }
    });

    // Authenticate every socket connection.
    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token || !process.env.JWT_SECRET) {
                return next(new Error("Authentication required"));
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            if (!decoded.sub || !decoded.exp) {
                return next(new Error("Invalid authentication token"));
            }

            socket.userId = decoded.sub;
            socket.tokenExpiresAt = decoded.exp * 1000;

            next();
        } catch (error) {
            console.warn("Socket authentication rejected:", error.message);
            next(new Error("Invalid or expired token"));
        }
    });

    io.on("connection", (socket) => {
        console.log("Authenticated socket connected:", {
            socketId: socket.id,
            userId: socket.userId,
            transport: socket.conn.transport.name
        });

        const joinedRooms = new Set();
        const pendingSubscriptions = new Set();

        // Disconnect when the JWT expires.
        const remainingTime = socket.tokenExpiresAt - Date.now();

        if (remainingTime <= 0) {
            socket.emit("auth:expired", {
                message: "Authentication token expired"
            });
            socket.disconnect(true);
            return;
        }

        const expiryTimer = setTimeout(() => {
            socket.emit("auth:expired", {
                message: "Authentication token expired"
            });
            socket.disconnect(true);
        }, remainingTime);

        socket.on("subscribe:endpoint", async (endpointId) => {
            try {
                // Validate the MongoDB ObjectId.
                if (
                    typeof endpointId !== "string" ||
                    !mongoose.Types.ObjectId.isValid(endpointId)
                ) {
                    socket.emit("subscription:error", {
                        message: "Invalid endpoint ID"
                    });
                    return;
                }

                const normalizedEndpointId =
                    new mongoose.Types.ObjectId(endpointId).toString();

                // Avoid duplicate subscriptions.
                if (
                    joinedRooms.has(normalizedEndpointId) ||
                    pendingSubscriptions.has(normalizedEndpointId)
                ) {
                    return;
                }

                // Limit the number of endpoint subscriptions.
                if (
                    joinedRooms.size + pendingSubscriptions.size >=
                    MAX_SUBSCRIPTIONS
                ) {
                    socket.emit("subscription:error", {
                        message: "Maximum endpoint subscriptions reached"
                    });
                    return;
                }

                pendingSubscriptions.add(normalizedEndpointId);

                try {
                    // Verify that the endpoint belongs to this user.
                    const endpoint = await Endpoint.findOne({
                        _id: normalizedEndpointId,
                        ownerId: socket.userId,
                        deleting: { $ne: true }
                    }).select("_id");

                    if (!endpoint) {
                        socket.emit("subscription:error", {
                            message: "Endpoint not found or access denied"
                        });
                        return;
                    }

                    if (!socket.connected) {
                        return;
                    }

                    const room = `endpoint:${endpoint._id}`;

                    await socket.join(room);

                    if (!socket.connected) {
                        await socket.leave(room);
                        return;
                    }

                    joinedRooms.add(normalizedEndpointId);
                    socket.emit("subscription:success", {
                        endpointId: normalizedEndpointId
                    });
                } finally {
                    pendingSubscriptions.delete(normalizedEndpointId);
                }
            } catch (error) {
                console.error("Socket subscription error:", error.message);

                if (socket.connected) {
                    socket.emit("subscription:error", {
                        message: "Unable to subscribe to endpoint"
                    });
                }
            }
        });

        socket.on("disconnect", (reason) => {
            clearTimeout(expiryTimer);
            console.log("Socket disconnected:", {
                socketId: socket.id,
                userId: socket.userId,
                reason,
                transport: socket.conn.transport.name
            });
        });
    });

    return io;
};

const getIO = () => {
    if (!io) {
        throw new Error("Socket.IO has not been initialized");
    }

    return io;
};

export { initializeSocket, getIO };
