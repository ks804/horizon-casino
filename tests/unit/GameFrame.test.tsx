// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import GameFrame from "@/components/game/GameFrame";
import { GAMES } from "@/games/catalog";

afterEach(cleanup);

describe("GameFrame", () => {
  it("keeps a live status region mounted even when pop renders nothing", () => {
    render(
      <GameFrame
        game={GAMES[0]}
        board={<div>board</div>}
        recent={<div>recent</div>}
        betBar={<div>bar</div>}
        pop={null}
      />,
    );
    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.textContent).toBe("");
  });
});
