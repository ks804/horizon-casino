// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";

function Probe() {
  const { balance, setBalance } = useBalance();
  return (
    <>
      <span data-testid="bal">{balance}</span>
      <button onClick={() => setBalance(9900)}>lose</button>
    </>
  );
}

afterEach(cleanup);

function ui(initial: number, version: number) {
  return (
    <BalanceProvider initial={initial} version={version}>
      <Probe />
    </BalanceProvider>
  );
}

const lose = () =>
  act(() => {
    screen.getByRole("button", { name: "lose" }).click();
  });

describe("BalanceProvider", () => {
  it("adopts the server balance when the version changes, even if the number is the same", () => {
    const view = render(ui(10000, 1));
    lose();
    expect(screen.getByTestId("bal").textContent).toBe("9900");
    view.rerender(ui(10000, 2));
    expect(screen.getByTestId("bal").textContent).toBe("10000");
  });

  it("keeps the local balance while the version stays the same", () => {
    const view = render(ui(10000, 1));
    lose();
    view.rerender(ui(10000, 1));
    expect(screen.getByTestId("bal").textContent).toBe("9900");
    view.rerender(ui(12345, 1));
    expect(screen.getByTestId("bal").textContent).toBe("9900");
  });
});
