
import mongoose from "mongoose";

const captureSchema = new mongoose.Schema(
    {
        endpointId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Endpoint",
            required: true,
            index: true
        },

        method: {
            type: String,
            required: true
        },

        headers: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        query: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        body: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        rawBody: {
            type: Buffer,
            default: null
        },

        contentType: {
            type: String,
            default: ""
        },

        receivedAt: {
            type: Date,
            default: Date.now
        },

        expiresAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true
    }
);

// Automatically expire captures after their expiry date.
captureSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

const Capture = mongoose.model("Capture", captureSchema);

export default Capture;
