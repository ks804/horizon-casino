// @vitest-environment jsdom
import { Activity } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import RouletteWheel from "@/games/roulette/RouletteWheel";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("RouletteWheel", () => {
  it("calls onDone once per spin, after the spin time", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const { container, rerender } = render(
      <RouletteWheel result={null} spinKey={0} onDone={onDone} />,
    );
    // A mount with a key already set counts as played; a spin is a key change.
    rerender(<RouletteWheel result={17} spinKey={1} onDone={onDone} />);
    act(() => {
      vi.advanceTimersByTime(3999);
    });
    expect(onDone).toHaveBeenCalledTimes(0);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    const rotor = container.querySelector("svg > g") as SVGGElement;
    fireEvent.transitionEnd(rotor);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("a spin cut short by hiding stops once and is not replayed when shown", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const wheel = (mode: "visible" | "hidden", result: number | null, key: number) => (
      <Activity mode={mode}>
        <RouletteWheel result={result} spinKey={key} onDone={onDone} />
      </Activity>
    );
    const view = render(wheel("visible", null, 0));
    view.rerender(wheel("visible", 17, 1));
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onDone).not.toHaveBeenCalled();

    view.rerender(wheel("hidden", 17, 1));
    expect(onDone).toHaveBeenCalledTimes(1);

    view.rerender(wheel("visible", 17, 1));
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("does not call onDone before the first spin", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<RouletteWheel result={null} spinKey={0} onDone={onDone} />);
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(onDone).not.toHaveBeenCalled();
  });
});
