// @vitest-environment jsdom
import { Activity } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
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
