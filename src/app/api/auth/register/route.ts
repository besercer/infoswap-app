import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/password-hash";
import { db } from "@/lib/db";
import { getClientIp } from "@/lib/client-ip";
import { registerSchema } from "@/lib/validations";
import { generateSalt } from "@/lib/encryption";
import { defaultStorageQuotaBytes } from "@/lib/storage-quota";
import { checkRateLimit, rateLimitResponse, REGISTER_RATE_LIMIT } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const rateLimit = await checkRateLimit(request, REGISTER_RATE_LIMIT);
    if (!rateLimit.allowed) {
      return rateLimitResponse(rateLimit.resetAt);
    }

    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ungültige Eingaben", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { email, password, displayName } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existing = await db.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Ein Account mit dieser E-Mail-Adresse existiert bereits." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const encryptionSalt = generateSalt();

    const user = await db.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        displayName,
        encryptionSalt,
        // DEFAULT_STORAGE_QUOTA_MB was documented and wired through compose but
        // read nowhere, so every account got the Prisma default regardless.
        storageQuota: defaultStorageQuotaBytes(),
      },
    });

    await db.auditLog.create({
      data: {
        userId: user.id,
        action: "user.registered",
        ipAddress: getClientIp(request.headers),
      },
    });

    return NextResponse.json(
      { data: { id: user.id, email: user.email, displayName: user.displayName } },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/auth/register]", error);
    return NextResponse.json({ error: "Interner Serverfehler" }, { status: 500 });
  }
}
