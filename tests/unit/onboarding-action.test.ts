import { describe, expect, it, vi } from "vitest";

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (u: string) => redirect(u) }));

const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "u1" } } }) },
    rpc,
  }),
}));

import { completeOnboarding } from "@/app/onboarding/actions";

describe("onboarding action", () => {
  it("returns the submitted values with the error", async () => {
    rpc.mockResolvedValue({ error: { message: "nickname_taken" } });
    const form = new FormData();
    form.set("nickname", " Nova ");
    form.set("age", "on");
    form.set("terms", "on");
    const result = await completeOnboarding({}, form);
    expect(result).toEqual({
      error: "이미 쓰고 있는 닉네임이에요.",
      values: { nickname: " Nova ", age: true, terms: true },
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});
