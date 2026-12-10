import { input, password } from "@inquirer/prompts";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { prisma } from "../config/prisma.js";

const adminSchema = z.object({
    name: z.string().trim().min(2).max(50),
    email: z.string().trim().email().max(254),
    password: z.string().min(12).max(72)
});

async function createAdmin() {
    try {
        const name = await input({
            message: "Enter admin name:"
        });

        const email = await input({
            message: "Enter admin email:"
        });

        const adminPassword = await password({
            message: "Enter admin password (minimum 12 characters):"
        });

        const validation = adminSchema.safeParse({
            name,
            email,
            password: adminPassword
        });

        if (!validation.success) {
            console.error("Invalid admin details:");
            console.error(validation.error.flatten().fieldErrors);
            process.exitCode = 1;
            return;
        }

        const existingUser = await prisma.user.findUnique({
            where: { email: validation.data.email }
        });

        if (existingUser) {
            console.error("An account with this email already exists.");
            process.exitCode = 1;
            return;
        }

        const passwordHash = await bcrypt.hash(
            validation.data.password,
            12
        );

        const admin = await prisma.user.create({
            data: {
                name: validation.data.name,
                email: validation.data.email,
                passwordHash,
                role: "ADMIN"
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true
            }
        });

        console.log("Admin account created successfully:");
        console.log(admin);

    } catch (error) {
        console.error("Admin creation failed:", error);
        process.exitCode = 1;
    } finally {
        await prisma.$disconnect();
    }
}

createAdmin();