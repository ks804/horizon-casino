// @vitest-environment jsdom
import { Activity, useEffect, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { gameBySlug } from "@/games/catalog";
import { DROP_MS } from "@/games/plinko/board";
import { SPIN_MS } from "@/games/slots/reel";
import PlinkoGame from "@/app/(play)/games/plinko/PlinkoGame";
import SlotsGame from "@/app/(play)/games/slots/SlotsGame";
import RouletteGame from "@/app/(play)/games/roulette/RouletteGame";

// With cacheComponents, Next hides a page under <Activity mode="hidden"> on
// navigation instead of unmounting it, and shows it again on return.

const rpc = vi.fn();
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));
const routerMock = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => routerMock }));

let setBalance: (n: number) => void;

function Probe() {
  const { balance, setBalance: set } = useBalance();
  useEffect(() => {
    setBalance = set;
  });
  return <span data-testid="bal">{balance}</span>;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  rpc.mockReset();
});

type User = ReturnType<typeof userEvent.setup>;

type Case = {
  name: string;
  action: string;
  ms: number;
  game(): ReactElement;
  prepare(user: User): Promise<void>;
  round(id: string, balance: number): Record<string, unknown>;
};

const cases: Case[] = [
  {
    name: "plinko",
    action: "떨어뜨리기",
    ms: DROP_MS,
    game: () => (
      <PlinkoGame game={gameBySlug("plinko")} minBet={100} maxBet={50000} />
    ),
    prepare: async () => {},
    round: (id, balance) => ({
      round_id: id,
      path: [1, 1, 0, 1, 0, 0, 1, 1],
      slot: 5,
      payout: 200,
      multiplier: 2,
      balance,
    }),
  },
  {
    name: "slots",
    action: "돌리기",
    ms: SPIN_MS,
    game: () => (
      <SlotsGame game={gameBySlug("slots")} minBet={100} maxBet={50000} />
    ),
    prepare: async () => {},
    round: (id, balance) => ({
      round_id: id,
      stops: [0, 2, 4],
      reels: ["star", "star", "star"],
      payout: 400,
      multiplier: 4,
      balance,
    }),
  },
  {
    name: "roulette",
    action: "돌리기",
    ms: 4000,
    game: () => (
      <RouletteGame game={gameBySlug("roulette")} minBet={100} maxBet={50000} />
    ),
    prepare: async (user) => {
      await user.click(screen.getByRole("button", { name: "빨강" }));
    },
    round: (id, balance) => ({ round_id: id, result: 5, payout: 200, balance }),
  },
];

describe.each(cases)("$name inside a hidden and shown page", (c) => {
  const tree = (mode: "visible" | "hidden") => (
    <BalanceProvider initial={10000} version={1}>
      <Probe />
      <Activity mode={mode}>{c.game()}</Activity>
    </BalanceProvider>
  );
  const bal = () => screen.getByTestId("bal").textContent;
  const action = () =>
    screen.getByRole("button", { name: c.action }) as HTMLButtonElement;
  const chip = () => screen.getByRole("button", { name: "500" }) as HTMLButtonElement;
  const wait = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  // Inside act, so the RPC's continuation and the effects it starts flush here.
  const press = (user: User) =>
    act(async () => {
      await user.click(action());
    });

  function start() {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const view = render(tree("visible"));
    return { user, view };
  }

  async function expectPlayableAgain(user: User) {
    expect(action().disabled).toBe(false);
    expect(action().getAttribute("aria-busy")).toBeNull();
    expect(chip().disabled).toBe(false);
    rpc.mockResolvedValueOnce({ data: c.round("next", 20500), error: null });
    await press(user);
    expect(rpc).toHaveBeenCalledTimes(2);
    await wait(c.ms + 100);
    expect(bal()).toBe("20500");
    expect(action().disabled).toBe(false);
  }

  it("leaving mid-animation commits once and the game is playable on return", async () => {
    const { user, view } = start();
    rpc.mockResolvedValueOnce({ data: c.round("r1", 10100), error: null });
    await c.prepare(user);
    await press(user);
    await wait(c.ms / 2);
    expect(bal()).toBe("10000");

    view.rerender(tree("hidden"));
    expect(bal()).toBe("10100");
    // The balance moves on while the page is away (say, a lobby claim).
    act(() => setBalance(20000));

    view.rerender(tree("visible"));
    await wait(c.ms * 2);
    expect(bal()).toBe("20000");
    await expectPlayableAgain(user);
  });

  it("a round that settles while hidden commits once and is not replayed", async () => {
    const { user, view } = start();
    let resolve!: (v: unknown) => void;
    rpc.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    await c.prepare(user);
    await press(user);
    expect(action().disabled).toBe(true);

    view.rerender(tree("hidden"));
    await act(async () => {
      resolve({ data: c.round("r1", 10100), error: null });
    });
    expect(bal()).toBe("10100");
    act(() => setBalance(20000));

    view.rerender(tree("visible"));
    expect(action().disabled).toBe(false);
    await wait(c.ms * 2);
    expect(bal()).toBe("20000");
    await expectPlayableAgain(user);
  });

  it("leaving after the round landed changes nothing on return", async () => {
    const { user, view } = start();
    rpc.mockResolvedValueOnce({ data: c.round("r1", 10100), error: null });
    await c.prepare(user);
    await press(user);
    await wait(c.ms + 100);
    expect(bal()).toBe("10100");

    view.rerender(tree("hidden"));
    act(() => setBalance(20000));
    view.rerender(tree("visible"));
    await wait(c.ms * 2);
    expect(bal()).toBe("20000");
    await expectPlayableAgain(user);
  });
});
