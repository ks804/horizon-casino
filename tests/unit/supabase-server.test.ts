import { beforeEach, describe, expect, it, vi } from "vitest";

// Partial Prefetching lets cookies() resolve during a runtime prerender, and
// supabase-js reads Date.now() while loading the session. The server client
// must await io() before it can be used, so that read happens at request time.
const order: string[] = [];

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => {
    order.push("cookies");
    return { getAll: () => [], set: () => {} };
  }),
}));

vi.mock("next/cache", () => ({
  io: vi.fn(async () => {
    order.push("io");
  }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => {
    order.push("createServerClient");
    return {};
  }),
}));

beforeEach(() => {
  order.length = 0;
});

describe("server createClient", () => {
  it("awaits io() before creating the Supabase client", async () => {
    const { createClient } = await import("@/lib/supabase/server");
    await createClient();
    expect(order).toEqual(["cookies", "io", "createServerClient"]);
  });
});
