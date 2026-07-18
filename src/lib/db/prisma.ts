/*
What this file does: Exposes the Prisma client used by the repository layer.
What calls it: Repository factories and server container wiring.
What it calls: PrismaClient.
Junior gotcha: Creating a new client in every repository file causes connection churn and brittle tests.
*/

import { PrismaClient } from "@prisma/client";

export type DbClient = PrismaClient;

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error", "warn"]
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
