import "dotenv/config";
import { defineConfig } from "prisma/config";

function resolveMigrationUrl(): string {
  const raw = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
  if (!raw) {
    return "";
  }

  try {
    const parsed = new URL(raw);
    const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
    const host = parsed.hostname.toLowerCase();

    if (!localHosts.has(host)) {
      if (!parsed.searchParams.has("sslaccept")) {
        parsed.searchParams.set("sslaccept", "accept_invalid_certs");
      }
      if (host.endsWith(".pooler.supabase.com")) {
        process.env.PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK ??= "1";
      }
    }

    return parsed.toString();
  } catch {
    return raw;
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: resolveMigrationUrl(),
  },
});
