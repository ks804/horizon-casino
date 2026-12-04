// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { GAMES } from "@/games/catalog";
import RouletteGame from "@/app/(play)/games/roulette/RouletteGame";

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
      <BalanceProvider initial={10000} version={1}>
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

describe("RouletteGame error handling", () => {
  it("refreshes the router when the session is gone (42501) and clears busy", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "permission denied for function play_roulette", code: "42501" },
    });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "빨강" }));
    await user.click(screen.getByRole("button", { name: "돌리기" }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toBe("잠시 후 다시 시도해 주세요.");
    expect(
      (screen.getByRole("button", { name: "돌리기" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("does not refresh on a known business error", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "too_fast" } });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "빨강" }));
    await user.click(screen.getByRole("button", { name: "돌리기" }));
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("조금 천천히 눌러 주세요.");
  });

  it("explains an unaffordable bet and links to the lobby when below min bet", async () => {
    const user = userEvent.setup();
    setup(50);
    await user.click(screen.getByRole("button", { name: "빨강" }));
    expect(screen.getByRole("alert").textContent).toBe("칩이 부족해요.");
    const link = screen.getByRole("link", { name: "로비에서 구제 칩 받기" });
    expect(link.getAttribute("href")).toBe("/lobby");
    expect(
      (screen.getByRole("button", { name: "돌리기" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("shows no rescue link when the player can afford the min bet", () => {
    setup(10000);
    expect(screen.queryByRole("link", { name: "로비에서 구제 칩 받기" })).toBeNull();
  });
});
