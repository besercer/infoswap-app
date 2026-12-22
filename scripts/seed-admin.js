const { PrismaClient } = require("@prisma/client");
const b = require("bcryptjs");
const c = require("crypto");
const p = new PrismaClient();

async function main() {
  const e = await p.user.findUnique({
    where: { email: "admin@infoswap.local" },
  });
  if (!e) {
    const h = await b.hash("admin123", 12);
    const s = c.randomBytes(32).toString("hex");
    await p.user.create({
      data: {
        email: "admin@infoswap.local",
        passwordHash: h,
        displayName: "Administrator",
        role: "admin",
        encryptionSalt: s,
      },
    });
    console.log("Admin created: admin@infoswap.local / admin123");
  } else {
    console.log("Admin exists, skipping.");
  }
}

main()
  .catch(console.error)
  .finally(() => p.$disconnect());
