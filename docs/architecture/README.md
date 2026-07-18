# Architecture Overview

This project is a Next.js + React + TypeScript learning build for employer-of-record operations. The backend is organized around `prisma/schema.prisma`, `src/repositories/prisma/*.ts`, and `src/services/*.ts`, with `src/app/api/*/route.ts` acting as the thin HTTP boundary. The UI lives in `src/app/(app)/*` and uses React Query hooks from `src/hooks/*.ts` to talk to the API.

Top-level structure:
- `prisma/schema.prisma` defines the tenant-owned data model and workflow enums.
- `src/lib/auth/*` holds session parsing, tenant context, and permission guards.
- `src/lib/validation/*` holds the Zod schemas that reject bad input before service logic runs.
- `src/repositories/prisma/*` owns database access and tenant-scoped query shapes.
- `src/services/*` owns business logic, transition rules, duplicate checks, and audit writes.
- `src/app/api/*/route.ts` authenticates, validates, and delegates to services.
- `src/hooks/*` owns the browser-side request flow with React Query.
- `src/app/(app)/*` owns the visible screens that exercise the routes.

Why this layout matters:
- A junior engineer can follow one request from page to hook to route to service to repository without guessing where logic lives.
- A mid-level engineer should notice that write rules are not hidden in the UI.
- A senior engineer should notice that tenant scoping is repeated at the service and repository boundaries, which is deliberate defense in depth.
