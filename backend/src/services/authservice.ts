import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { jwtSecret, jwtExpiresIn } from "../config/jwt.js";

function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

export async function registerUser(
    name: string,
    email: string,
    password: string
) {
    const normalizedEmail = normalizeEmail(email);

    const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail }
    });

    if (existingUser) {
        throw new Error("Email already registered");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    try {
        user = await prisma.user.create({
            data: {
                name,
                email: normalizedEmail,
                passwordHash,
                role: "CANDIDATE"
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true
            }
        });
    } catch (error) {
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            throw new Error("Email already registered");
        }
        throw error;
    }

    const token = jwt.sign(
        {
            userId: user.id,
            role: user.role
        },
        jwtSecret,
        { expiresIn: jwtExpiresIn, algorithm: "HS256" }
    );

    return { user, token };
}
export async function loginUser(email:string,password:string){
    const normalizedEmail = normalizeEmail(email);
    const user = await prisma.user.findUnique({
        where: { email: normalizedEmail }
    })
    if (!user) {
        throw new Error ("Invalid email or password");
    }
    const isPasswordValid=await bcrypt.compare(password,user.passwordHash);
    if (!isPasswordValid) {
        throw new Error("Invalid email or password");
    }

    const token = jwt.sign(
        {
            userId: user.id,
            role: user.role
        },
        jwtSecret,
        { expiresIn: jwtExpiresIn, algorithm: "HS256" }
    );

    return {
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role
        },
        token
    };

}
export async function getCurrentUser(userId: string) {
    return await prisma.user.findUnique({
        where: {
            id: userId
        },
        select: {
            id: true,
            name: true,
            email: true,
            role: true,
            createdAt: true
        }
    });
}