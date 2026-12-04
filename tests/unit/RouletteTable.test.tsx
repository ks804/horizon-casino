// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RouletteTable from "@/games/roulette/RouletteTable";

afterEach(cleanup);

describe("RouletteTable", () => {
  it("places a chip on the pressed target", async () => {
    const onPlace = vi.fn();
    render(<RouletteTable bets={[]} onPlace={onPlace} disabled={false} />);
    await userEvent.click(screen.getByRole("button", { name: "빨강" }));
    expect(onPlace).toHaveBeenLastCalledWith({ type: "red" });
    await userEvent.click(screen.getByRole("button", { name: "17" }));
    expect(onPlace).toHaveBeenLastCalledWith({ type: "number", number: 17 });
  });

  it("blocks placing while disabled", async () => {
    const onPlace = vi.fn();
    render(<RouletteTable bets={[]} onPlace={onPlace} disabled />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) expect((b as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "17" }));
    expect(onPlace).not.toHaveBeenCalled();
  });
});
