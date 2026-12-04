// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import GameStats from "@/app/(play)/me/GameStats";
import type { GameStat } from "@/lib/queries";

afterEach(cleanup);

const stats: GameStat[] = [
  {
    game: "roulette",
    rounds: 0,
    wagered: 0,
    returned: 0,
    net: 0,
    bestMultiplier: null,
  },
  {
    game: "plinko",
    rounds: 0,
    wagered: 0,
    returned: 0,
    net: 0,
    bestMultiplier: null,
  },
  {
    game: "slots",
    rounds: 2,
    wagered: 200,
    returned: 600,
    net: 400,
    bestMultiplier: 6,
  },
  {
    game: "mines",
    rounds: 0,
    wagered: 0,
    returned: 0,
    net: 0,
    bestMultiplier: null,
  },
];

describe("GameStats", () => {
  it("shows one row per game", () => {
    render(<GameStats stats={stats} />);
    const items = within(
      screen.getByRole("list", { name: "게임 전적" }),
    ).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[2].textContent).toContain("슬롯");
  });

  it("shows the played game's numbers", () => {
    render(<GameStats stats={stats} />);
    const row = screen.getAllByRole("listitem")[2];
    const text = row.textContent ?? "";
    expect(text).toContain("2판");
    expect(text).toContain("◆ 200");
    expect(text).toContain("◆ 600");
    expect(text).toContain("◆ +400");
    expect(text).toContain("최고 6×");
  });

  it("shows zero rounds and a dash for an unplayed game", () => {
    render(<GameStats stats={stats} />);
    const text = screen.getAllByRole("listitem")[0].textContent ?? "";
    expect(text).toContain("0판");
    expect(text).toContain("–");
    expect(text).not.toContain("최고");
  });
});
