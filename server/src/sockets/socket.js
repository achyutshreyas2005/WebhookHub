import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import Endpoint from "../models/Endpoint.js";

let io;

const initializeSocket = (httpServer) => {
    io = new Server(httpServer, {
        cors: {
            origin: "http://localhost:5173",
            methods: ["GET", "POST"]
        }
    });

    // Authenticate every socket connection
    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth.token;

            if (!token) {
                return next(new Error("Authentication required"));
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            socket.userId = decoded.sub;

            next();
        } catch (error) {
            next(new Error("Invalid or expired token"));
        }
    });

    io.on("connection", (socket) => {
        console.log("Authenticated socket connected:", socket.userId);

        socket.on("subscribe:endpoint", async (endpointId) => {
            try {
                const endpoint = await Endpoint.findOne({
                    _id: endpointId,
                    ownerId: socket.userId
                });

                if (!endpoint) {
                    socket.emit("subscription:error", {
                        message: "Endpoint not found or access denied"
                    });
                    return;
                }

                socket.join(`endpoint:${endpointId}`);

                socket.emit("subscription:success", {
                    endpointId
                });

            } catch (error) {
                socket.emit("subscription:error", {
                    message: "Unable to subscribe to endpoint"
                });
            }
        });

        socket.on("disconnect", () => {
            console.log("Socket disconnected:", socket.userId);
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