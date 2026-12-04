import { beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (u: string) => redirect(u) }));

const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh: () => refresh() }));

const rpc = vi.fn();
const signOut = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: { claims: { sub: "u1" } } }),
      signOut,
    },
    rpc,
  }),
}));

const getMyStatus = vi.fn();
vi.mock("@/lib/guard", () => ({ getMyStatus: () => getMyStatus() }));

import { changeNickname, deleteAccount } from "@/app/(play)/me/actions";

beforeEach(() => {
  redirect.mockClear();
  refresh.mockClear();
  rpc.mockReset();
  signOut.mockReset();
  getMyStatus.mockReset();
  getMyStatus.mockResolvedValue({ nickname: "Nova" });
});

function formOf(key: string, value: string) {
  const form = new FormData();
  form.set(key, value);
  return form;
}

describe("changeNickname", () => {
  it("trims and refreshes on success", async () => {
    rpc.mockResolvedValue({ data: { nickname: "Orbit" }, error: null });
    const result = await changeNickname({}, formOf("nickname", " Orbit "));
    expect(rpc).toHaveBeenCalledWith("change_nickname", { p_nickname: "Orbit" });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ done: true });
  });

  it("returns the message and the raw input on error", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "nickname_cooldown" } });
    const result = await changeNickname({}, formOf("nickname", " Orbit "));
    expect(result).toEqual({
      error: "닉네임은 7일에 한 번 바꿀 수 있어요.",
      value: " Orbit ",
    });
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("deleteAccount", () => {
  it("refuses a mismatched confirmation", async () => {
    const result = await deleteAccount({}, formOf("confirm", "nova"));
    expect(result).toEqual({ error: "닉네임을 정확히 입력해 주세요." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("signs out locally and goes home", async () => {
    rpc.mockResolvedValue({ error: null });
    await expect(deleteAccount({}, formOf("confirm", "Nova"))).rejects.toThrow(
      "NEXT_REDIRECT:/",
    );
    expect(rpc).toHaveBeenCalledWith("delete_my_account");
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("reports a server error", async () => {
    rpc.mockResolvedValue({ error: { message: "not_onboarded" } });
    const result = await deleteAccount({}, formOf("confirm", "Nova"));
    expect(result).toEqual({ error: "가입 절차를 먼저 마쳐 주세요." });
    expect(signOut).not.toHaveBeenCalled();
  });
});
