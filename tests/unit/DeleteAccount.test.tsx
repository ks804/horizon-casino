// @vitest-environment jsdom
import { Activity } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DeleteAccount from "@/app/(play)/me/DeleteAccount";
import { deleteAccount } from "@/app/(play)/me/actions";

vi.mock("@/app/(play)/me/actions", () => ({
  deleteAccount: vi.fn(async () => ({})),
}));

afterEach(cleanup);

describe("DeleteAccount", () => {
  it("starts collapsed", () => {
    render(<DeleteAccount nickname="Nova" />);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("button", { name: "회원 탈퇴" })).toBeTruthy();
  });

  it("expands the warning and the confirmation input", async () => {
    const user = userEvent.setup();
    render(<DeleteAccount nickname="Nova" />);
    await user.click(screen.getByRole("button", { name: "회원 탈퇴" }));
    expect(
      screen.getByText("칩, 칩 변동 내역, 게임 기록이 모두 지워지고 되돌릴 수 없어요."),
    ).toBeTruthy();
    expect(
      screen.getByText("같은 구글 계정으로 다시 가입해도 가입 보너스는 다시 받을 수 없어요."),
    ).toBeTruthy();
    expect(screen.getByLabelText("확인을 위해 닉네임(Nova)을 입력해 주세요.")).toBeTruthy();
  });

  it("enables the submit only on an exact nickname match", async () => {
    const user = userEvent.setup();
    render(<DeleteAccount nickname="Nova" />);
    await user.click(screen.getByRole("button", { name: "회원 탈퇴" }));
    const input = screen.getByRole("textbox");
    const submit = screen.getByRole("button", { name: "탈퇴하기" }) as HTMLButtonElement;
    await user.type(input, "Nov");
    expect(submit.disabled).toBe(true);
    await user.type(input, "a");
    expect(submit.disabled).toBe(false);
  });

  it("collapses and clears on cancel", async () => {
    const user = userEvent.setup();
    render(<DeleteAccount nickname="Nova" />);
    await user.click(screen.getByRole("button", { name: "회원 탈퇴" }));
    await user.type(screen.getByRole("textbox"), "No");
    await user.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    await user.click(screen.getByRole("button", { name: "회원 탈퇴" }));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
  });

  it("cancel then reopen shows no earlier server error", async () => {
    vi.mocked(deleteAccount).mockResolvedValueOnce({ error: "탈퇴하지 못했어요." });
    const user = userEvent.setup();
    render(<DeleteAccount nickname="Nova" />);
    await user.click(screen.getByRole("button", { name: "회원 탈퇴" }));
    await user.type(screen.getByRole("textbox"), "Nova");
    await user.click(screen.getByRole("button", { name: "탈퇴하기" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "취소" }));
    await user.click(screen.getByRole("button", { name: "회원 탈퇴" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("closes and clears when the page is hidden", async () => {
    const user = userEvent.setup();
    const view = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <DeleteAccount nickname="Nova" />
      </Activity>
    );
    const { rerender } = render(view("visible"));
    await user.click(screen.getByRole("button", { name: "회원 탈퇴" }));
    await user.type(screen.getByRole("textbox"), "Nov");
    rerender(view("hidden"));
    rerender(view("visible"));
    expect(screen.queryByRole("textbox")).toBeNull();
    await user.click(screen.getByRole("button", { name: "회원 탈퇴" }));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
  });
});
