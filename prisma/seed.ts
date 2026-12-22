import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password-hash";
import { defaultStorageQuotaBytes } from "../src/lib/storage-quota";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

async function main() {
  // Create admin user if not exists
  const adminEmail = "admin@infoswap.local";
  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });

  if (!existing) {
    const passwordHash = await hashPassword("admin123");
    const encryptionSalt = randomBytes(32).toString("hex");

    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        displayName: "Administrator",
        role: "admin",
        encryptionSalt,
        storageQuota: defaultStorageQuotaBytes(),
      },
    });

    console.log("Admin user created: admin@infoswap.local / admin123");
    console.log("IMPORTANT: Change the admin password after first login!");
  } else {
    console.log("Admin user already exists, skipping.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
