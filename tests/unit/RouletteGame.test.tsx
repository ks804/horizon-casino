// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { GAMES } from "@/games/catalog";
import RouletteGame from "@/app/(play)/games/roulette/RouletteGame";

const rpc = vi.fn();
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function Probe() {
  return <span data-testid="bal">{useBalance().balance}</span>;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  rpc.mockReset();
});

function setup() {
  return render(
    <BalanceProvider initial={10000}>
      <Probe />
      <RouletteGame game={GAMES[0]} minBet={100} maxBet={50000} />
    </BalanceProvider>,
  );
}

describe("RouletteGame balance commit", () => {
  it("commits the settled balance when unmounted mid-spin", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    rpc.mockResolvedValue({
      data: {
        round_id: 1,
        result: 5,
        color: "red",
        payout: 0,
        multiplier: 0,
        balance: 9900,
      },
      error: null,
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const view = setup();
    await user.click(screen.getByRole("button", { name: "빨강" }));
    await user.click(screen.getByRole("button", { name: "돌리기" }));
    // RPC resolved, wheel still spinning: balance not yet shown (R30).
    expect(screen.getByTestId("bal").textContent).toBe("10000");
    // Unmount only the game; the provider survives, as in the layout.
    view.rerender(
      <BalanceProvider initial={10000}>
        <Probe />
      </BalanceProvider>,
    );
    expect(screen.getByTestId("bal").textContent).toBe("9900");
  });

  it("updates the balance only when the wheel stops while mounted", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    rpc.mockResolvedValue({
      data: {
        round_id: 2,
        result: 5,
        color: "red",
        payout: 0,
        multiplier: 0,
        balance: 9900,
      },
      error: null,
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    setup();
    await user.click(screen.getByRole("button", { name: "빨강" }));
    await user.click(screen.getByRole("button", { name: "돌리기" }));
    expect(screen.getByTestId("bal").textContent).toBe("10000");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4100);
    });
    expect(screen.getByTestId("bal").textContent).toBe("9900");
  });
});
