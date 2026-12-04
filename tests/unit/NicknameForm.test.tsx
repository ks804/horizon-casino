// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import NicknameForm from "@/app/(play)/me/NicknameForm";

vi.mock("@/app/(play)/me/actions", () => ({
  changeNickname: vi.fn(async () => ({})),
}));

afterEach(cleanup);

describe("NicknameForm", () => {
  it("shows the current nickname in the input", () => {
    render(<NicknameForm nickname="Nova" changeableAt={null} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("Nova");
    expect(
      (screen.getByRole("button", { name: "바꾸기" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("locks the form until the cooldown ends", () => {
    render(<NicknameForm nickname="Nova" changeableAt="2026-12-11T07:05:00Z" />);
    expect((screen.getByRole("textbox") as HTMLInputElement).disabled).toBe(true);
    expect(
      (screen.getByRole("button", { name: "바꾸기" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByText("12월 11일 16:05부터 바꿀 수 있어요.")).toBeTruthy();
  });
});
