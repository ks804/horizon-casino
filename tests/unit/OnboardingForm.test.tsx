// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OnboardingForm from "@/app/onboarding/OnboardingForm";

const completeOnboarding = vi.fn();
vi.mock("@/app/onboarding/actions", () => ({
  completeOnboarding: (...args: unknown[]) => completeOnboarding(...args),
}));

afterEach(() => {
  cleanup();
  completeOnboarding.mockReset();
});

describe("OnboardingForm", () => {
  it("keeps what the player typed when the server rejects it", async () => {
    completeOnboarding.mockResolvedValue({
      error: "이미 쓰고 있는 닉네임이에요.",
      values: { nickname: "Nova", age: true, terms: true },
    });
    const user = userEvent.setup();
    render(<OnboardingForm />);
    await user.type(screen.getByRole("textbox"), "Nova");
    const boxes = screen.getAllByRole("checkbox");
    for (const box of boxes) await user.click(box);
    await user.click(screen.getByRole("button", { name: "시작하기" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "이미 쓰고 있는 닉네임이에요.",
    );
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("Nova");
    for (const box of screen.getAllByRole("checkbox")) {
      expect((box as HTMLInputElement).checked).toBe(true);
    }
  });
});
