
import bcrypt from "bcryptjs";
import { z } from "zod";
import User from "../models/User.js";
import jwt from "jsonwebtoken";

const registerSchema = z.object({
    email: z.string().email().toLowerCase(),
    password: z.string().min(8, "Password must contain at least 8 characters")
});

export const register = async (req, res) => {
    try {
        // 1. Validate incoming data
        const result = registerSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                status: "error",
                message: "Invalid registration details",
                errors: result.error.issues
            });
        }

        const { email, password } = result.data;

        // 2. Check whether the user already exists
        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(409).json({
                status: "error",
                message: "Email is already registered"
            });
        }

        // 3. Hash the password
        const passwordHash = await bcrypt.hash(password, 12);

        // 4. Save user in MongoDB
        const user = await User.create({
            email,
            passwordHash
        });

        // 5. Send response
        return res.status(201).json({
            status: "success",
            message: "Registration successful",
            user: {
                id: user._id,
                email: user.email,
                createdAt: user.createdAt
            }
        });

    } catch (error) {
        console.error("Registration error:", error.message);

        return res.status(500).json({
            status: "error",
            message: "Internal server error"
        });
    }
};


export const login = async (req, res) => {
    try {
        const result = registerSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                status: "error",
                message: "Invalid email or password format"
            });
        }

        const { email, password } = result.data;

        const user = await User.findOne({ email });

        if (!user) {
            return res.status(401).json({
                status: "error",
                message: "Invalid email or password"
            });
        }

        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!isPasswordCorrect) {
            return res.status(401).json({
                status: "error",
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            { sub: user._id.toString() },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "1h" }
        );

        return res.status(200).json({
            status: "success",
            message: "Login successful",
            token,
            user: {
                id: user._id,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Login error:", error.message);

        return res.status(500).json({
            status: "error",
            message: "Internal server error"
        });
    }
};
