// @vitest-environment jsdom
import { Activity } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { SPIN_MS, STRIP_LENGTH } from "@/games/slots/reel";
import { SLOT_STRIP } from "@/games/slots/rules";
import SlotReels from "@/games/slots/SlotReels";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// The symbol each reel shows on the payline, read from its strip offset.
function payline(container: HTMLElement) {
  const strips = container.querySelectorAll<HTMLElement>(
    '[aria-hidden="true"] > div:first-child',
  );
  return [...strips].map((el) => {
    const m = /translateY\((-?[\d.]+)rem\)/.exec(el.style.transform);
    expect(m).not.toBeNull();
    const cell = -Number(m![1]) / 4 - (STRIP_LENGTH - 1);
    return SLOT_STRIP[cell % STRIP_LENGTH];
  });
}

describe("SlotReels", () => {
  it("shows no win on the payline before the first spin", () => {
    const { container } = render(
      <SlotReels stops={null} spinKey={0} onDone={() => {}} />,
    );
    expect(payline(container)).toEqual(["planet", "moon", "comet"]);
  });

  it("each reel stops on its server stop", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(
      <SlotReels stops={null} spinKey={0} onDone={() => {}} />,
    );
    rerender(<SlotReels stops={[0, 2, 16]} spinKey={1} onDone={() => {}} />);
    act(() => {
      vi.advanceTimersByTime(SPIN_MS);
    });
    expect(payline(container)).toEqual(["star", "star", "blackhole"]);
  });

  it("a spin cut short by hiding stops once and is not replayed when shown", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const reels = (mode: "visible" | "hidden", stops: number[] | null, key: number) => (
      <Activity mode={mode}>
        <SlotReels stops={stops} spinKey={key} onDone={onDone} />
      </Activity>
    );
    const view = render(reels("visible", null, 0));
    view.rerender(reels("visible", [0, 2, 4], 1));
    act(() => {
      vi.advanceTimersByTime(SPIN_MS / 2);
    });
    expect(onDone).not.toHaveBeenCalled();

    view.rerender(reels("hidden", [0, 2, 4], 1));
    expect(onDone).toHaveBeenCalledTimes(1);

    view.rerender(reels("visible", [0, 2, 4], 1));
    act(() => {
      vi.advanceTimersByTime(SPIN_MS * 2);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
