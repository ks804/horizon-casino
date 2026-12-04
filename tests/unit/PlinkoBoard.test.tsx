// @vitest-environment jsdom
import { Activity } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { DROP_MS } from "@/games/plinko/board";
import PlinkoBoard from "@/games/plinko/PlinkoBoard";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// Five right bounces: slot 5.
const path = [1, 1, 0, 1, 0, 0, 1, 1];

describe("PlinkoBoard", () => {
  it("a drop cut short by hiding lands once and is not replayed when shown", () => {
    vi.useFakeTimers();
    const onLanded = vi.fn();
    const board = (mode: "visible" | "hidden", p: number[] | null, key: number) => (
      <Activity mode={mode}>
        <PlinkoBoard path={p} dropKey={key} onLanded={onLanded} />
      </Activity>
    );
    const view = render(board("visible", null, 0));
    view.rerender(board("visible", path, 1));
    act(() => {
      vi.advanceTimersByTime(DROP_MS / 2);
    });
    expect(onLanded).not.toHaveBeenCalled();

    view.rerender(board("hidden", path, 1));
    expect(onLanded).toHaveBeenCalledTimes(1);

    view.rerender(board("visible", path, 1));
    act(() => {
      vi.advanceTimersByTime(DROP_MS * 2);
    });
    expect(onLanded).toHaveBeenCalledTimes(1);
  });

  it("names each slot by its place from the left and its multiplier", () => {
    render(<PlinkoBoard path={null} dropKey={0} onLanded={() => {}} />);
    const board = screen.getByRole("group", { name: "플링코 판" });
    expect(
      within(board)
        .getAllByRole("img")
        .map((slot) => slot.getAttribute("aria-label")),
    ).toEqual([
      "1번 칸 · 9×",
      "2번 칸 · 2×",
      "3번 칸 · 1.2×",
      "4번 칸 · 0.9×",
      "5번 칸 · 0.5×",
      "6번 칸 · 0.9×",
      "7번 칸 · 1.2×",
      "8번 칸 · 2×",
      "9번 칸 · 9×",
    ]);
  });

  it("announces where the ball landed once it lands, and clears for the next drop", () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <PlinkoBoard path={null} dropKey={0} onLanded={() => {}} />,
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");

    rerender(<PlinkoBoard path={path} dropKey={1} onLanded={() => {}} />);
    act(() => {
      vi.advanceTimersByTime(DROP_MS / 2);
    });
    expect(status.textContent).toBe("");
    act(() => {
      vi.advanceTimersByTime(DROP_MS / 2);
    });
    expect(status.textContent).toBe("6번 칸 · 0.9×");

    rerender(
      <PlinkoBoard path={[0, 0, 0, 0, 0, 0, 0, 0]} dropKey={2} onLanded={() => {}} />,
    );
    expect(status.textContent).toBe("");
    act(() => {
      vi.advanceTimersByTime(DROP_MS);
    });
    expect(status.textContent).toBe("1번 칸 · 9×");
  });

  it("the landed ball rests above its slot, so the multiplier stays readable", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(
      <PlinkoBoard path={null} dropKey={0} onLanded={() => {}} />,
    );
    rerender(<PlinkoBoard path={path} dropKey={1} onLanded={() => {}} />);
    act(() => {
      vi.advanceTimersByTime(DROP_MS);
    });

    const slots = container.querySelectorAll("rect");
    const hit = container.querySelector("rect.fill-accent") as SVGRectElement;
    expect(hit).toBe(slots[5]);
    const ball = container.querySelector("circle.fill-accent") as SVGCircleElement;
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(ball.style.transform);
    expect(m).not.toBeNull();
    const [x, y] = [Number(m![1]), Number(m![2])];
    const r = Number(ball.getAttribute("r"));
    const slotTop = Number(hit.getAttribute("y"));
    const slotMid =
      Number(hit.getAttribute("x")) + Number(hit.getAttribute("width")) / 2;
    expect(y + r).toBeLessThanOrEqual(slotTop);
    expect(x).toBeCloseTo(slotMid);
  });
});
