// @vitest-environment jsdom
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
