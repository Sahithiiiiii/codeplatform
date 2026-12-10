import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";

import { prisma } from "../config/prisma.js";
import { jwtSecret } from "../config/jwt.js";

const tokenPayLoadSchema=z.object ({
    userId:z.string().uuid()
})
export async function authenticate (
    req:Request,
    res:Response,
    next:NextFunction
){
    const authHeader=req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success:false,
            message:"Missing or invalid authorization header"
        });
    }
      const token = authHeader.slice(7);

    try {
        const decoded = jwt.verify(token, jwtSecret, {
            algorithms: ["HS256"]
        });

        const payload = tokenPayLoadSchema.safeParse(decoded);

        if (!payload.success) {
            return res.status(401).json({
                success: false,
                message: "Invalid token"
            });
        }

        const user = await prisma.user.findUnique({
            where: { id: payload.data.userId },
            select: {
                id: true,
                role: true
            }
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User no longer exists"
            });
        }

        req.auth = {
            userId: user.id,
            role: user.role
        };

        next();
    } catch {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }
}