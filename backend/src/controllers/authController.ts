import type { Request, Response } from "express";
import { registerUser, loginUser ,getCurrentUser } from "../services/authservice.js";
import { z } from "zod";

const registerSchema = z.object({
    name: z.string().trim().min(2).max(50),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(72)
});

const loginSchema = z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(72)
});

export async function register(
    req: Request,
    res: Response
) {
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            errors: validation.error.flatten()
        });
    }

    try {
        const result = await registerUser(
            validation.data.name,
            validation.data.email,
            validation.data.password
        );

        return res.status(201).json({
            success: true,
            ...result
        });
    } catch (error) {
        if (error instanceof Error &&
            error.message === "Email already registered") {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }

        console.error("Registration error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
}

export async function login(
    req: Request,
    res: Response
) {
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            errors: validation.error.flatten()
        });
    }

    try {
        const result = await loginUser(
            validation.data.email,
            validation.data.password
        );

        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (error) {
        if (error instanceof Error &&
            error.message === "Invalid email or password") {
            return res.status(401).json({
                success: false,
                message: error.message
            });
        }

        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
}
export async function getMe(req: Request, res: Response) {
    try {
        if (!req.auth) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const user = await getCurrentUser(req.auth.userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            user
        });
    } catch (error) {
        console.error("Get current user error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
}