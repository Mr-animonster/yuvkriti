import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { Route as PlayRoute } from "@/routes/play";

const validatePlaySearch = PlayRoute.options.validateSearch as (
  search: Record<string, unknown>,
) => { room: string; role: string };

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("keeps a room code that arrives as a number from the address bar", () => {
    // A QR code or typed address gives ?room=1519, which the router parses as a number.
    expect(validatePlaySearch({ room: 1519, role: "bride" })).toEqual({ room: "1519", role: "bride" });
  });

  it("drops a room code that is not four digits", () => {
    expect(validatePlaySearch({ room: "12ab99", role: "groom" })).toEqual({ room: "1299", role: "groom" });
    expect(validatePlaySearch({ room: "12", role: "groom" }).room).toBe("12");
    expect(validatePlaySearch({ room: 1519, role: " stranger " }).role).toBe("");
  });

  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each(["/setup", "/display", "/play"])("matches a page for %s", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes(path);

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
