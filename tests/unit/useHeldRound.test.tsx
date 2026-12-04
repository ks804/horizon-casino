// @vitest-environment jsdom
import { Activity, useEffect } from "react";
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
  const tree = (showHolder: boolean, mode: "visible" | "hidden" = "visible") => (
    <BalanceProvider initial={10000} version={1}>
      <Probe />
      {showHolder ? (
        <Activity mode={mode}>
          <Holder />
        </Activity>
      ) : null}
    </BalanceProvider>
  );
  const view = render(tree(true));
  return {
    unmountHolder: () => view.rerender(tree(false)),
    hideHolder: () => view.rerender(tree(true, "hidden")),
    showHolder: () => view.rerender(tree(true, "visible")),
  };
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

  it("commits the held balance once when hidden, as navigation does", () => {
    const { hideHolder, showHolder } = setup();
    let held = false;
    act(() => {
      held = api.hold({ balance: 9900 });
    });
    expect(held).toBe(true);
    expect(screen.getByTestId("bal").textContent).toBe("10000");
    hideHolder();
    expect(screen.getByTestId("bal").textContent).toBe("9900");
    expect(api.release()).toBeNull();
    showHolder();
    expect(screen.getByTestId("bal").textContent).toBe("9900");
  });

  it("hold while hidden commits immediately and reports nothing to animate", () => {
    const { hideHolder, showHolder } = setup();
    hideHolder();
    let held = true;
    act(() => {
      held = api.hold({ balance: 9700 });
    });
    expect(held).toBe(false);
    expect(screen.getByTestId("bal").textContent).toBe("9700");
    expect(api.release()).toBeNull();
    showHolder();
    act(() => {
      held = api.hold({ balance: 9600 });
    });
    expect(held).toBe(true);
    expect(screen.getByTestId("bal").textContent).toBe("9700");
  });

  it("hold after unmount commits immediately", () => {
    const { unmountHolder } = setup();
    const stale = api;
    unmountHolder();
    act(() => {
      expect(stale.hold({ balance: 9800 })).toBe(false);
    });
    expect(screen.getByTestId("bal").textContent).toBe("9800");
  });
});
