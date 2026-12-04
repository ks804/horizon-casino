// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LoginButtons from "@/app/login/LoginButtons";

const signInWithOAuth = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithOAuth } }),
}));

afterEach(() => {
  cleanup();
  signInWithOAuth.mockReset();
});

describe("LoginButtons", () => {
  it("shows an error and re-enables the buttons when sign-in fails", async () => {
    signInWithOAuth.mockResolvedValue({ error: { message: "boom" } });
    const user = userEvent.setup();
    render(<LoginButtons />);
    await user.click(screen.getByRole("button", { name: "구글로 계속하기" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "로그인에 실패했어요. 다시 시도해 주세요.",
    );
    for (const b of screen.getAllByRole("button")) {
      expect((b as HTMLButtonElement).disabled).toBe(false);
    }
  });

  it("disables both buttons while a request is pending", async () => {
    signInWithOAuth.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(<LoginButtons />);
    await user.click(screen.getByRole("button", { name: "카카오로 계속하기" }));
    for (const b of screen.getAllByRole("button")) {
      expect((b as HTMLButtonElement).disabled).toBe(true);
    }
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
