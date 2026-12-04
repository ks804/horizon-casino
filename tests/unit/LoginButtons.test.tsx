// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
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
  it("shows an error and re-enables the button when sign-in fails", async () => {
    signInWithOAuth.mockResolvedValue({ error: { message: "boom" } });
    const user = userEvent.setup();
    render(<LoginButtons />);
    await user.click(screen.getByRole("button", { name: "구글로 계속하기" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "로그인에 실패했어요. 다시 시도해 주세요.",
    );
    expect(
      (screen.getByRole("button", { name: "구글로 계속하기" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it("offers Google sign-in only", () => {
    render(<LoginButtons />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "구글로 계속하기",
    ]);
    expect(screen.queryByText(/카카오/)).toBeNull();
  });

  it("disables the button while a request is pending", async () => {
    signInWithOAuth.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(<LoginButtons />);
    await user.click(screen.getByRole("button", { name: "구글로 계속하기" }));
    expect(signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "google" }),
    );
    expect(
      (screen.getByRole("button", { name: "구글로 계속하기" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("re-enables the button after returning from the back-forward cache", async () => {
    signInWithOAuth.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(<LoginButtons />);
    const button = () =>
      screen.getByRole("button", { name: "구글로 계속하기" }) as HTMLButtonElement;
    await user.click(button());
    expect(button().disabled).toBe(true);
    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    expect(button().disabled).toBe(false);
  });
});
