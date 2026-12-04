// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import ResultPop from "@/components/game/ResultPop";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ResultPop", () => {
  it("shows signed payout", () => {
    const { container, rerender } = render(<ResultPop payout={1500} />);
    expect(screen.getByRole("status").textContent).toBe("+1,500");
    rerender(<ResultPop key="b" payout={0} />);
    expect(screen.getByRole("status").textContent).toBe("다음 기회에");
    rerender(<ResultPop key="c" payout={null} />);
    expect(container.textContent).toBe("");
  });

  it("disappears after about 1.6s and clears timer on unmount", () => {
    vi.useFakeTimers();
    const { container, unmount } = render(<ResultPop payout={0} />);
    expect(container.textContent).toBe("다음 기회에");
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(container.textContent).toBe("다음 기회에");
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(container.textContent).toBe("");
    unmount();
    const r2 = render(<ResultPop payout={5} />);
    r2.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("re-shows when payout changes to a new non-null value", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<ResultPop payout={0} />);
    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(container.textContent).toBe("");
    rerender(<ResultPop payout={200} />);
    expect(container.textContent).toBe("+200");
  });
});
