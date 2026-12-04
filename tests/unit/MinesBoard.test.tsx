// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MinesBoard from "@/games/mines/MinesBoard";
import type { MinesState } from "@/games/mines/types";

afterEach(cleanup);

const base: MinesState = {
  round_id: "r1",
  bet: 100,
  status: "active",
  revealed: [],
  multiplier: null,
  cashout: 0,
  next_multiplier: 1.1,
  outcome: null,
  mines: null,
  hit: null,
  payout: null,
  balance: 9900,
};

describe("MinesBoard", () => {
  it("labels cells by row and column and only lets hidden cells be pressed", async () => {
    const onReveal = vi.fn();
    const active = { ...base, revealed: [7] };
    const view = render(
      <MinesBoard state={active} onReveal={onReveal} disabled={false} />,
    );
    expect(
      (screen.getByRole("button", { name: "2행 3열 안전" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    const first = screen.getByRole("button", { name: "1행 1열" });
    expect((first as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(first);
    expect(onReveal).toHaveBeenCalledWith(0);

    const settled: MinesState = {
      ...base,
      status: "settled",
      revealed: [7],
      outcome: "mine",
      mines: [3, 7, 12],
      hit: 7,
      payout: 0,
      multiplier: 0,
    };
    view.rerender(
      <MinesBoard state={settled} onReveal={onReveal} disabled={false} />,
    );
    expect(screen.getByRole("button", { name: "1행 4열 지뢰" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "2행 3열 터진 지뢰" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "3행 3열 지뢰" })).toBeTruthy();
    const all = screen.getAllByRole("button") as HTMLButtonElement[];
    expect(all).toHaveLength(25);
    expect(all.every((b) => b.disabled)).toBe(true);
  });
});
