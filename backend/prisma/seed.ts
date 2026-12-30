import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Service, type Stage } from "../generated/prisma/client";
import { createPgPool, resolveDatabaseUrl } from "../lib/db";

interface SeedOrderInput {
  reference: string;
  customerName: string;
  email: string;
  service: Service;
  receivedOn: string;
  stage: Stage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: Stage | null;
  holdReason: string | null;
}

function isLocalDatabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
    return localHosts.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

async function main(): Promise<void> {
  const connectionString = resolveDatabaseUrl();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set.");
  }

  if (!isLocalDatabaseUrl(connectionString) && process.env.ALLOW_REMOTE_SEED !== "true") {
    throw new Error(
      "Refusing to seed a non-local database. Set ALLOW_REMOTE_SEED=true only for a deliberate one-time hosted seed."
    );
  }

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const ordersPath = path.join(currentDir, "orders.json");
  const rawJson = fs.readFileSync(ordersPath, "utf8");
  const orders = JSON.parse(rawJson) as SeedOrderInput[];

  const pool = createPgPool(connectionString);
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.orderEvent.deleteMany();
        await tx.order.deleteMany();

        await tx.order.createMany({
          data: orders.map((item) => ({
            reference: item.reference.trim().toUpperCase(),
            customerName: item.customerName.trim(),
            email: item.email.trim().toLowerCase(),
            service: item.service,
            receivedOn: toUtcDate(item.receivedOn),
            stage: item.stage,
            stageSince: toUtcDate(item.stageSince),
            neededBy: item.neededBy ? toUtcDate(item.neededBy) : null,
            heldFrom: item.heldFrom,
            holdReason: item.holdReason,
          })),
        });
      },
      { maxWait: 15_000, timeout: 30_000 }
    );

    console.log(`Seeded ${orders.length} orders.`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
