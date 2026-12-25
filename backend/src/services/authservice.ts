import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../config/prisma.js";
import { jwtSecret, jwtExpiresIn } from "../config/jwt.js";

export async function registerUser(
    name: string,
    email: string,
    password: string
) {
    const existingUser = await prisma.user.findUnique({
        where: { email }
    });

    if (existingUser) {
        throw new Error("Email already registered");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
        data: {
            name,
            email,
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
    const user = await prisma.user.findUnique({
        where: {email}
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