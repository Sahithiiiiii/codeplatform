
import { input, password } from "@inquirer/prompts";
import bcrypt from "bcryptjs";
import { prisma } from "../config/prisma.js";

async function resetAdminPassword() {
  try {
    const email = (
      await input({
        message: "Enter your existing admin email:"
      })
    ).trim().toLowerCase();

    const admin = await prisma.user.findUnique({
      where: { email }
    });

    if (!admin || admin.role !== "ADMIN") {
      throw new Error("No admin account found with this email");
    }

    const newPassword = await password({
      message: "Enter your new password:"
    });

    if (newPassword.length < 12) {
      throw new Error("Password must contain at least 12 characters");
    }

    const confirmPassword = await password({
      message: "Confirm your new password:"
    });

    if (newPassword !== confirmPassword) {
      throw new Error("Passwords do not match");
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
        where: { id: admin.id },
        data: { passwordHash: hashedPassword }
    });

    console.log("Admin password reset successfully!");
  } catch (error) {
    console.error(
      "Password reset failed:",
      error instanceof Error ? error.message : error
    );
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

resetAdminPassword();
