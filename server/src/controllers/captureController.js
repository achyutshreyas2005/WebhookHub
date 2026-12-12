
import Endpoint from "../models/Endpoint.js";
import Capture from "../models/Capture.js";

const MAX_CAPTURE_SKIP = 10_000;

export const getCaptures = async (req, res) => {
    try {
        const { id } = req.params;

        // Verify that this endpoint belongs to the logged-in user.
        const endpoint = await Endpoint.findOne({
            _id: id,
            ownerId: req.userId,
            deleting: { $ne: true }
        });

        if (!endpoint) {
            return res.status(404).json({
                status: "error",
                message: "Endpoint not found"
            });
        }

        // Pagination
        const limit = Math.min(
            100,
            Math.max(1, parseInt(req.query.limit, 10) || 20)
        );
        const requestedPage = parseInt(req.query.page, 10);
        const page = Math.min(
            Number.isFinite(requestedPage)
                ? Math.max(1, requestedPage)
                : 1,
            Math.floor(MAX_CAPTURE_SKIP / limit) + 1
        );

        const skip = (page - 1) * limit;

        // Optional HTTP method filter
        const filter = {
            endpointId: endpoint._id
        };

        if (req.query.method) {
            const method = req.query.method.toUpperCase();

            const allowedMethods = [
                "GET", "POST", "PUT", "PATCH", "DELETE"
            ];

            if (!allowedMethods.includes(method)) {
                return res.status(400).json({
                    status: "error",
                    message: "Invalid HTTP method"
                });
            }

            filter.method = method;
        }

        const [captures, total] = await Promise.all([
            Capture.find(filter)
                .select("-rawBody")
                .sort({ receivedAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            Capture.countDocuments(filter)
        ]);

        return res.status(200).json({
            status: "success",
            data: captures,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error("Get captures error:", error.message);

        return res.status(500).json({
            status: "error",
            message: "Unable to retrieve captures"
        });
    }
};
export const getCaptureById = async (req, res) => {
    try {
        const { id, captureId } = req.params;

        // Verify that this endpoint belongs to the logged-in user
        const endpoint = await Endpoint.findOne({
            _id: id,
            ownerId: req.userId,
            deleting: { $ne: true }
        });

        if (!endpoint) {
            return res.status(404).json({
                status: "error",
                message: "Endpoint not found"
            });
        }

        // Find the requested capture
        const capture = await Capture.findOne({
            _id: captureId,
            endpointId: endpoint._id
        })
        .select("-rawBody")
        .lean();

        if (!capture) {
            return res.status(404).json({
                status: "error",
                message: "Capture not found"
            });
        }

        return res.status(200).json({
            status: "success",
            data: capture
        });

    } catch (error) {
        console.error("Get capture detail error:", error.message);

        return res.status(500).json({
            status: "error",
            message: "Unable to retrieve capture"
        });
    }
};
export const deleteCapture = async (req, res) => {
    try {
        const { id, captureId } = req.params;

        const endpoint = await Endpoint.findOne({
            _id: id,
            ownerId: req.userId,
            deleting: { $ne: true }
        });

        if (!endpoint) {
            return res.status(404).json({
                status: "error",
                message: "Endpoint not found"
            });
        }

        const capture = await Capture.findOneAndDelete({
            _id: captureId,
            endpointId: endpoint._id
        });

        if (!capture) {
            return res.status(404).json({
                status: "error",
                message: "Capture not found"
            });
        }

        return res.status(200).json({
            status: "success",
            message: "Capture deleted successfully"
        });

    } catch (error) {
        console.error("Delete capture error:", error.message);

        return res.status(500).json({
            status: "error",
            message: "Unable to delete capture"
        });
    }
};