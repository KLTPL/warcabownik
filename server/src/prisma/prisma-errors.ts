import { Prisma } from "generated/prisma/client";

/**
 * Names the unique constraint a P2002 error tripped, or null if the error
 * isn't a unique violation. With the pg driver adapter Prisma doesn't fill
 * `meta.target`; the adapter reports the constraint as
 * `{ index: "User_email_key" }` or `{ fields: ["email"] }`.
 */
export function uniqueViolationConstraint(error: unknown): string | null {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return null;
  }
  const meta = error.meta as
    | {
        driverAdapterError?: {
          cause?: { constraint?: { index?: string; fields?: string[] } };
        };
      }
    | undefined;
  const constraint = meta?.driverAdapterError?.cause?.constraint;
  return constraint?.index ?? constraint?.fields?.join(",") ?? "";
}
