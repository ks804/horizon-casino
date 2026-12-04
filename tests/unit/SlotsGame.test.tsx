// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { gameBySlug } from "@/games/catalog";
import { SPIN_MS } from "@/games/slots/reel";
import SlotsGame from "@/app/(play)/games/slots/SlotsGame";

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
      <SlotsGame game={gameBySlug("slots")} minBet={100} maxBet={50000} />
    </BalanceProvider>,
  );
}

const round = {
  round_id: "s1",
  stops: [0, 2, 4],
  reels: ["star", "star", "star"],
  payout: 400,
  multiplier: 4,
  balance: 10300,
};

describe("SlotsGame", () => {
  it("spins with the selected chip and reveals the result after the reels stop", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    rpc.mockResolvedValue({ data: round, error: null });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    setup();
    await user.click(screen.getByRole("button", { name: "돌리기" }));
    expect(rpc).toHaveBeenCalledWith("play_slots", { p_amount: 100 });
    expect(screen.getByTestId("bal").textContent).toBe("10000");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SPIN_MS + 100);
    });
    expect(screen.getByTestId("bal").textContent).toBe("10300");
    expect(screen.getByText("+400")).toBeTruthy();
  });

  it("the paytable lists all seven wins", () => {
    setup();
    const table = screen.getByRole("list", { name: "배당표" });
    expect(within(table).getAllByRole("listitem")).toHaveLength(7);
    expect(within(table).getByText("500×")).toBeTruthy();
    expect(within(table).getByText("1.5×")).toBeTruthy();
  });
});
