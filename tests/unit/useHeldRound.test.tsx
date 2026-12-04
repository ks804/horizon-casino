// @vitest-environment jsdom
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { useHeldRound } from "@/components/game/useHeldRound";

type Held = { balance: number };
type Api = ReturnType<typeof useHeldRound<Held>>;

let api: Api;

function Probe() {
  return <span data-testid="bal">{useBalance().balance}</span>;
}

function Holder() {
  const held = useHeldRound<Held>();
  useEffect(() => {
    api = held;
  });
  return null;
}

function setup() {
  const tree = (showHolder: boolean) => (
    <BalanceProvider initial={10000} version={1}>
      <Probe />
      {showHolder ? <Holder /> : null}
    </BalanceProvider>
  );
  const view = render(tree(true));
  return { unmountHolder: () => view.rerender(tree(false)) };
}

afterEach(cleanup);

describe("useHeldRound", () => {
  it("commits the held balance when unmounted", () => {
    const { unmountHolder } = setup();
    act(() => api.hold({ balance: 9900 }));
    expect(screen.getByTestId("bal").textContent).toBe("10000");
    unmountHolder();
    expect(screen.getByTestId("bal").textContent).toBe("9900");
  });

  it("release hands the round over once and nothing is committed on unmount", () => {
    const { unmountHolder } = setup();
    act(() => api.hold({ balance: 9900 }));
    expect(api.release()).toEqual({ balance: 9900 });
    expect(api.release()).toBeNull();
    unmountHolder();
    expect(screen.getByTestId("bal").textContent).toBe("10000");
  });

  it("hold after unmount commits immediately", () => {
    const { unmountHolder } = setup();
    const stale = api;
    unmountHolder();
    act(() => stale.hold({ balance: 9800 }));
    expect(screen.getByTestId("bal").textContent).toBe("9800");
  });
});
