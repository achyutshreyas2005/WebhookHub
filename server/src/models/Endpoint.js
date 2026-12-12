
import mongoose from "mongoose";

const endpointSchema = new mongoose.Schema(
    {
        ownerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        token: {
            type: String,
            required: true,
            unique: true
        },

        deleting: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

const Endpoint = mongoose.model("Endpoint", endpointSchema);

export default Endpoint;
