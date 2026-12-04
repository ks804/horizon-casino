// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { gameBySlug } from "@/games/catalog";
import { DROP_MS } from "@/games/plinko/board";
import PlinkoGame from "@/app/(play)/games/plinko/PlinkoGame";

const rpc = vi.fn();
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));
const refresh = vi.fn();
const routerMock = { push: vi.fn(), refresh };
vi.mock("next/navigation", () => ({ useRouter: () => routerMock }));

function Probe() {
  return <span data-testid="bal">{useBalance().balance}</span>;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  rpc.mockReset();
  refresh.mockReset();
});

function setup(initial = 10000) {
  return render(
    <BalanceProvider initial={initial} version={1}>
      <Probe />
      <PlinkoGame game={gameBySlug("plinko")} minBet={100} maxBet={50000} />
    </BalanceProvider>,
  );
}

const round = {
  round_id: "r1",
  path: [1, 1, 0, 1, 0, 0, 1, 1],
  slot: 5,
  payout: 600,
  multiplier: 1.2,
  balance: 10100,
};

describe("PlinkoGame", () => {
  it("drops with the selected chip and shows the balance only after landing", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    rpc.mockResolvedValue({ data: round, error: null });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    setup();
    await user.click(screen.getByRole("button", { name: "500" }));
    await user.click(screen.getByRole("button", { name: "떨어뜨리기" }));
    expect(rpc).toHaveBeenCalledWith("play_plinko", { p_amount: 500 });
    expect(screen.getByTestId("bal").textContent).toBe("10000");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DROP_MS + 100);
    });
    expect(screen.getByTestId("bal").textContent).toBe("10100");
    expect(screen.getByText("+600")).toBeTruthy();
  });

  it("commits the settled balance when unmounted mid-drop", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    rpc.mockResolvedValue({ data: round, error: null });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const view = setup();
    await user.click(screen.getByRole("button", { name: "떨어뜨리기" }));
    expect(screen.getByTestId("bal").textContent).toBe("10000");
    view.rerender(
      <BalanceProvider initial={10000} version={1}>
        <Probe />
      </BalanceProvider>,
    );
    expect(screen.getByTestId("bal").textContent).toBe("10100");
  });
});
