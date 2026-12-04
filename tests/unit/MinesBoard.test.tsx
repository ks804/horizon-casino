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

const cell = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;

describe("MinesBoard", () => {
  it("labels cells by row and column and only lets hidden cells be pressed", async () => {
    const onReveal = vi.fn();
    const active = { ...base, revealed: [7] };
    const view = render(
      <MinesBoard state={active} onReveal={onReveal} busy={false} />,
    );
    // A revealed cell in a live round stays focusable but cannot be pressed.
    const safe = cell("2행 3열 안전");
    expect(safe.disabled).toBe(false);
    expect(safe.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(safe);
    expect(onReveal).not.toHaveBeenCalled();
    const first = cell("1행 1열");
    expect(first.disabled).toBe(false);
    expect(first.getAttribute("aria-disabled")).toBeNull();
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
      <MinesBoard state={settled} onReveal={onReveal} busy={false} />,
    );
    expect(screen.getByRole("button", { name: "1행 4열 지뢰" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "2행 3열 터진 지뢰" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "3행 3열 지뢰" })).toBeTruthy();
    const all = screen.getAllByRole("button") as HTMLButtonElement[];
    expect(all).toHaveLength(25);
    expect(all.filter((b) => !b.disabled)).toEqual([cell("2행 3열 터진 지뢰")]);
  });

  it("after a mine hit the hit cell keeps focus but cannot be pressed", async () => {
    const onReveal = vi.fn();
    const view = render(
      <MinesBoard state={base} onReveal={onReveal} busy={false} />,
    );
    const pressed = cell("2행 3열");
    pressed.focus();
    view.rerender(
      <MinesBoard
        state={{
          ...base,
          status: "settled",
          outcome: "mine",
          mines: [3, 7, 12],
          hit: 7,
          payout: 0,
          multiplier: 0,
        }}
        onReveal={onReveal}
        busy={false}
      />,
    );
    const hit = cell("2행 3열 터진 지뢰");
    expect(hit).toBe(pressed);
    // Natively disabled, it would drop keyboard focus to <body>.
    expect(hit.disabled).toBe(false);
    expect(hit.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(hit);
    await userEvent.click(hit);
    expect(onReveal).not.toHaveBeenCalled();
    expect(hit.className).not.toContain("hover:");
  });

  it("a round cashed out leaves no cell focusable", () => {
    render(
      <MinesBoard
        state={{
          ...base,
          status: "settled",
          revealed: [7],
          outcome: "cashout",
          mines: [3, 12, 20],
          payout: 112,
          multiplier: 1.12,
        }}
        onReveal={() => {}}
        busy={false}
      />,
    );
    const all = screen.getAllByRole("button") as HTMLButtonElement[];
    expect(all.every((b) => b.disabled)).toBe(true);
  });

  it("while a request is in flight cells keep focus but ignore presses", async () => {
    const onReveal = vi.fn();
    render(<MinesBoard state={base} onReveal={onReveal} busy={true} />);
    const pressed = cell("1행 1열");
    pressed.focus();
    expect(pressed.disabled).toBe(false);
    expect(pressed.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(pressed);
    expect(onReveal).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(pressed);
  });

  it("hover styling is only on cells that can be pressed", () => {
    const view = render(
      <MinesBoard state={{ ...base, revealed: [7] }} onReveal={() => {}} busy={false} />,
    );
    expect(cell("1행 1열").className).toContain("hover:");
    expect(cell("2행 3열 안전").className).not.toContain("hover:");
    view.rerender(
      <MinesBoard state={{ ...base, revealed: [7] }} onReveal={() => {}} busy={true} />,
    );
    expect(cell("1행 1열").className).not.toContain("hover:");
  });

  it("announces each safe reveal with the cash-out on offer", () => {
    const view = render(
      <MinesBoard state={base} onReveal={() => {}} busy={false} />,
    );
    expect(screen.getByRole("status").textContent).toBe("");
    view.rerender(
      <MinesBoard
        state={{ ...base, revealed: [7], cashout: 128 }}
        onReveal={() => {}}
        busy={false}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe(
      "2행 3열 안전 · 멈추면 ◆ 128",
    );
    view.rerender(
      <MinesBoard
        state={{ ...base, revealed: [7, 0], cashout: 1290 }}
        onReveal={() => {}}
        busy={false}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe(
      "1행 1열 안전 · 멈추면 ◆ 1,290",
    );
  });
});
