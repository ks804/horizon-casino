// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { gameBySlug } from "@/games/catalog";
import type { MinesState } from "@/games/mines/types";
import MinesGame from "@/app/(play)/games/mines/MinesGame";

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
  rpc.mockReset();
  refresh.mockReset();
});

const active: MinesState = {
  round_id: "r1",
  bet: 100,
  status: "active",
  revealed: [],
  multiplier: null,
  cashout: 0,
  next_multiplier: 1.1,
  outcome: null,
  mines: null,
  hit: null,
  payout: null,
  balance: 9900,
};

function setup(initial: MinesState | null = null) {
  return render(
    <BalanceProvider initial={10000} version={1}>
      <Probe />
      <MinesGame
        game={gameBySlug("mines")}
        minBet={100}
        maxBet={50000}
        initial={initial}
      />
    </BalanceProvider>,
  );
}

const chipButtons = () =>
  [100, 500, 1000, 5000].map(
    (v) =>
      screen.getByRole("button", {
        name: new RegExp(`^${v.toLocaleString("en-US")}$`),
      }) as HTMLButtonElement,
  );

describe("MinesGame", () => {
  it("starting charges the bet and locks the chips", async () => {
    rpc.mockResolvedValue({ data: active, error: null });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "시작하기" }));
    expect(rpc).toHaveBeenCalledWith("mines_start", { p_amount: 100 });
    expect(await screen.findByText("9900")).toBeTruthy();
    expect(screen.getByTestId("bal").textContent).toBe("9900");
    expect(chipButtons().every((b) => b.disabled)).toBe(true);
    expect(
      (screen.getByRole("button", { name: "멈추기" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("a safe reveal offers the server's cash-out amount", async () => {
    rpc.mockResolvedValue({
      data: {
        ...active,
        revealed: [7],
        multiplier: 1.12,
        cashout: 112,
        next_multiplier: 1.2857,
      },
      error: null,
    });
    setup(active);
    await userEvent.click(screen.getByRole("button", { name: "2행 3열" }));
    expect(rpc).toHaveBeenCalledWith("mines_reveal", {
      p_round_id: "r1",
      p_cell: 7,
    });
    expect(await screen.findByRole("button", { name: "2행 3열 안전" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "멈추기 ◆ 112" })).toBeTruthy();
    expect(screen.getByText(/다음 1\.29×/)).toBeTruthy();
    // Announced politely; GameFrame's result region is a status too.
    expect(
      screen.getByText("2행 3열 안전 · 멈추면 ◆ 112").getAttribute("role"),
    ).toBe("status");
  });

  it("the bet label may wrap but never splits ◆ from its amount", () => {
    setup({ ...active, bet: 5000, revealed: [7], cashout: 5600, next_multiplier: 2277 });
    // A no-break space: a line may end after "베팅" or "·", never after "◆".
    expect(screen.getByText(/^베팅 ◆/).textContent).toBe(
      "베팅 ◆ 5,000 · 다음 2,277×",
    );
  });

  it("before a round the bet label keeps ◆ with the chip too", () => {
    setup();
    expect(screen.getByText(/^베팅 ◆/).textContent).toBe("베팅 ◆ 100");
  });

  it("the pressed cell stays focusable while the reveal is in flight", async () => {
    let resolve!: (v: unknown) => void;
    rpc.mockReturnValue(new Promise((r) => (resolve = r)));
    setup(active);
    const pressed = screen.getByRole("button", { name: "2행 3열" }) as HTMLButtonElement;
    await userEvent.click(pressed);
    expect(document.activeElement).toBe(pressed);
    expect(pressed.disabled).toBe(false);
    expect(pressed.getAttribute("aria-disabled")).toBe("true");
    await act(async () => {
      resolve({
        data: { ...active, revealed: [7], multiplier: 1.12, cashout: 112 },
        error: null,
      });
    });
    const safe = screen.getByRole("button", { name: "2행 3열 안전" }) as HTMLButtonElement;
    expect(safe).toBe(pressed);
    expect(safe.disabled).toBe(false);
    expect(document.activeElement).toBe(safe);
  });

  it("hitting a mine ends the round and shows every mine", async () => {
    rpc.mockResolvedValue({
      data: {
        ...active,
        status: "settled",
        revealed: [7],
        outcome: "mine",
        mines: [3, 7, 12],
        hit: 7,
        payout: 0,
        multiplier: 0,
        next_multiplier: null,
      },
      error: null,
    });
    setup(active);
    await userEvent.click(screen.getByRole("button", { name: "2행 3열" }));
    expect(await screen.findByText("다음 기회에")).toBeTruthy();
    expect(screen.getByRole("button", { name: "1행 4열 지뢰" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "2행 3열 터진 지뢰" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "3행 3열 지뢰" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "시작하기" })).toBeTruthy();
    expect(chipButtons().every((b) => !b.disabled)).toBe(true);
  });

  it("hitting a mine keeps keyboard focus on the pressed cell", async () => {
    rpc.mockResolvedValue({
      data: {
        ...active,
        status: "settled",
        outcome: "mine",
        mines: [3, 7, 12],
        hit: 7,
        payout: 0,
        multiplier: 0,
        next_multiplier: null,
      },
      error: null,
    });
    setup(active);
    const pressed = screen.getByRole("button", { name: "2행 3열" }) as HTMLButtonElement;
    await userEvent.click(pressed);
    const hit = (await screen.findByRole("button", {
      name: "2행 3열 터진 지뢰",
    })) as HTMLButtonElement;
    expect(hit).toBe(pressed);
    expect(hit.disabled).toBe(false);
    expect(document.activeElement).toBe(hit);
    await userEvent.click(hit);
    expect(rpc).toHaveBeenCalledTimes(1);
    // The next tab stops are the chips and the start button.
    await userEvent.tab();
    expect(document.activeElement).toBe(chipButtons()[0]);
  });

  it("cashing out pays and updates the balance", async () => {
    const live = { ...active, revealed: [7], multiplier: 1.12, cashout: 112 };
    rpc.mockResolvedValue({
      data: {
        ...live,
        status: "settled",
        outcome: "cashout",
        mines: [3, 12, 20],
        hit: null,
        payout: 112,
        next_multiplier: null,
        balance: 10012,
      },
      error: null,
    });
    setup(live);
    await userEvent.click(screen.getByRole("button", { name: "멈추기 ◆ 112" }));
    expect(rpc).toHaveBeenCalledWith("mines_cashout", { p_round_id: "r1" });
    expect(await screen.findByText("+112")).toBeTruthy();
    expect(screen.getByTestId("bal").textContent).toBe("10012");
  });

  it("resumes the round passed in from the server", () => {
    setup({ ...active, revealed: [0, 1], multiplier: 1.2, cashout: 120 });
    expect(screen.getByRole("button", { name: "1행 1열 안전" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "1행 2열 안전" })).toBeTruthy();
    expect(chipButtons().every((b) => b.disabled)).toBe(true);
    expect(screen.getByRole("button", { name: "멈추기 ◆ 120" })).toBeTruthy();
  });

  it("loads the current round when the server says one is in progress", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "mines_start"
        ? { data: null, error: { message: "mines_in_progress", code: "P0001" } }
        : { data: { ...active, revealed: [4] }, error: null },
    );
    setup();
    await userEvent.click(screen.getByRole("button", { name: "시작하기" }));
    expect(await screen.findByRole("button", { name: "1행 5열 안전" })).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith("mines_current");
  });

  it("when the server has no round, says so and re-reads the balance", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "mines_reveal"
        ? { data: null, error: { message: "round_not_active", code: "P0001" } }
        : { data: null, error: null },
    );
    setup(active);
    await userEvent.click(screen.getByRole("button", { name: "2행 3열" }));
    expect(await screen.findByRole("button", { name: "시작하기" })).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith("mines_current");
    expect(screen.getByRole("alert").textContent).toBe("이미 끝난 판이에요.");
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
