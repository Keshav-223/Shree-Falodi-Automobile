import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("matches /add-inventory with preselected type search parameters", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    expect(router.matchRoutes("/add-inventory", { type: "part" }).at(-1)?.routeId).toBe(
      "/add-inventory",
    );
    expect(router.matchRoutes("/add-inventory", { type: "bike" }).at(-1)?.routeId).toBe(
      "/add-inventory",
    );
  });

  it("matches /sales with optional period and date search parameters", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    expect(router.matchRoutes("/sales").at(-1)?.routeId).toBe("/sales");
    expect(router.matchRoutes("/sales", { period: "today" }).at(-1)?.routeId).toBe("/sales");
    expect(router.matchRoutes("/sales", { period: "month" }).at(-1)?.routeId).toBe("/sales");
    expect(
      router.matchRoutes("/sales", { period: "date", date: "2026-12-05" }).at(-1)?.routeId,
    ).toBe("/sales");
  });

  it("matches /bookings route", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    expect(router.matchRoutes("/bookings").at(-1)?.routeId).toBe("/bookings");
  });

  it("matches /users and /activity-logs routes", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    expect(router.matchRoutes("/users").at(-1)?.routeId).toBe("/users");
    expect(router.matchRoutes("/activity-logs").at(-1)?.routeId).toBe("/activity-logs");
  });
});
