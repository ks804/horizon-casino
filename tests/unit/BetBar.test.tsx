// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BetBar, { CHIP_VALUES } from "@/components/game/BetBar";

afterEach(cleanup);

const base = {
  selected: 100,
  onSelect: () => {},
  betLabel: "베팅 100",
  actionLabel: "돌리기",
  onAction: () => {},
  busy: false,
  disabled: false,
};

describe("BetBar", () => {
  it("renders four chips and reports selection", async () => {
    const onSelect = vi.fn();
    render(<BetBar {...base} selected={500} onSelect={onSelect} />);
    expect(CHIP_VALUES).toEqual([100, 500, 1000, 5000]);
    const chips = screen
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-pressed") !== null);
    expect(chips).toHaveLength(4);
    await userEvent.click(screen.getByRole("button", { name: "500" }));
    expect(onSelect).toHaveBeenCalledWith(500);
    expect(
      chips.map((c) => c.getAttribute("aria-pressed")),
    ).toEqual(["false", "true", "false", "false"]);
  });

  it("action is blocked when disabled or busy", async () => {
    const onAction = vi.fn();
    const { rerender } = render(
      <BetBar {...base} onAction={onAction} disabled />,
    );
    await userEvent.click(screen.getByRole("button", { name: "돌리기" }));
    expect(onAction).not.toHaveBeenCalled();
    rerender(<BetBar {...base} onAction={onAction} busy />);
    const btn = screen.getByRole("button", { name: "돌리기" });
    expect(btn.getAttribute("aria-busy")).toBe("true");
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(btn);
    expect(onAction).not.toHaveBeenCalled();
  });
});

describe("BetBar layout", () => {
  it("keeps the chips on one row and the bet label beside the action", () => {
    render(<BetBar {...base} />);
    const group = screen.getByRole("group", { name: "칩 선택" });
    expect(within(group).getAllByRole("button")).toHaveLength(4);
    const action = screen.getByRole("button", { name: "돌리기" });
    const row = screen.getByText("베팅 100").parentElement as HTMLElement;
    expect(row.contains(action)).toBe(true);
    expect(group.contains(row)).toBe(false);
    expect(row.contains(group)).toBe(false);
  });

  it("the action label never wraps and the action never shrinks for the bet label", () => {
    render(<BetBar {...base} actionLabel="멈추기 ◆ 11,385,000" />);
    const action = screen.getByRole("button", { name: "멈추기 ◆ 11,385,000" });
    expect(action.className.split(" ")).toEqual(
      expect.arrayContaining(["whitespace-nowrap", "shrink-0"]),
    );
  });

  it("chipsDisabled locks the chips but not the action", () => {
    render(<BetBar {...base} chipsDisabled />);
    const group = screen.getByRole("group", { name: "칩 선택" });
    for (const chip of within(group).getAllByRole("button")) {
      expect((chip as HTMLButtonElement).disabled).toBe(true);
    }
    expect(
      (screen.getByRole("button", { name: "돌리기" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });
});
