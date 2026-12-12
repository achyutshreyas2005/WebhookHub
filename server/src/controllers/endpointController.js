
import crypto from "node:crypto";
import Endpoint from "../models/Endpoint.js";
import Capture from "../models/Capture.js";

export const createEndpoint = async (req, res) => {
    try {
        const { name } = req.body;

        if (!name || typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                status: "error",
                message: "Endpoint name is required"
            });
        }

        const token = crypto.randomBytes(32).toString("hex");

        const endpoint = await Endpoint.create({
            ownerId: req.userId,
            name: name.trim(),
            token
        });

        res.status(201).json({
            status: "success",
            message: "Endpoint created successfully",
            endpoint: {
                id: endpoint._id,
                name: endpoint.name,
                webhookUrl: `${req.protocol}://${req.get("host")}/hooks/${token}`,
                createdAt: endpoint.createdAt
            }
        });

    } catch (error) {
        console.error("Create endpoint error:", error.message);

        res.status(500).json({
            status: "error",
            message: "Internal server error"
        });
    }
};
export const getEndpoints = async (req, res) => {
    try {
        const endpoints = await Endpoint.find({
            ownerId: req.userId,
            deleting: { $ne: true }
        })
        .select("name token createdAt")
        .sort({ createdAt: -1 })
        .lean();

        const data = endpoints.map((endpoint) => ({
            id: endpoint._id,
            name: endpoint.name,
            webhookUrl: `http://localhost:${process.env.PORT || 5000}/hooks/${endpoint.token}`,
            createdAt: endpoint.createdAt
        }));

        return res.status(200).json({
            status: "success",
            count: data.length,
            data
        });

    } catch (error) {
        console.error("Get endpoints error:", error.message);

        return res.status(500).json({
            status: "error",
            message: "Unable to retrieve endpoints"
        });
    }
};
export const deleteEndpoint = async (req, res) => {
    try {
        const { id } = req.params;

        const endpoint = await Endpoint.findOneAndUpdate(
            {
                _id: id,
                ownerId: req.userId
            },
            {
                $set: { deleting: true }
            },
            { returnDocument: "after" }
        );

        if (!endpoint) {
            return res.status(404).json({
                status: "error",
                message: "Endpoint not found"
            });
        }

        await Capture.deleteMany({
            endpointId: endpoint._id
        });

        await Endpoint.deleteOne({
            _id: id,
            ownerId: req.userId,
            deleting: true
        });

        return res.status(200).json({
            status: "success",
            message: "Endpoint and associated captures deleted successfully"
        });

    } catch (error) {
        console.error("Delete endpoint error:", error.message);

        return res.status(500).json({
            status: "error",
            message: "Unable to delete endpoint"
        });
    }
};