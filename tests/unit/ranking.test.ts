import { describe, expect, it } from "vitest";
import { toWeeklyRanking, type WeeklyRankingRow } from "@/lib/ranking";

describe("toWeeklyRanking", () => {
  it("maps the snake_case response to camelCase", () => {
    const row: WeeklyRankingRow = {
      week_start: "2026-11-30",
      top: [{ rank: 1, nickname: "민수", net: 3400, me: true }],
      me: { rank: 1, net: 3400 },
      last_week: {
        week_start: "2026-11-23",
        top: [{ rank: 1, nickname: "지연", net: 900, me: false }],
      },
    };
    expect(toWeeklyRanking(row)).toEqual({
      weekStart: "2026-11-30",
      top: [{ rank: 1, nickname: "민수", net: 3400, me: true }],
      me: { rank: 1, net: 3400 },
      lastWeek: {
        weekStart: "2026-11-23",
        top: [{ rank: 1, nickname: "지연", net: 900, me: false }],
      },
    });
  });

  it("passes me: null and nickname: null through", () => {
    const out = toWeeklyRanking({
      week_start: "2026-11-30",
      top: [{ rank: 1, nickname: null, net: -5, me: false }],
      me: null,
      last_week: { week_start: "2026-11-23", top: [] },
    });
    expect(out.me).toBeNull();
    expect(out.top[0].nickname).toBeNull();
    expect(out.lastWeek.top).toEqual([]);
  });
});
