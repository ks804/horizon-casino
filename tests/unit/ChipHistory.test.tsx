// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import ChipHistory from "@/app/(play)/me/ChipHistory";
import type { ChipHistoryRow } from "@/lib/queries";

afterEach(cleanup);

const rows: ChipHistoryRow[] = [
  {
    id: 2,
    kind: "payout",
    amount: 600,
    balanceAfter: 1600,
    game: "slots",
    createdAt: "2026-12-04T07:05:00Z",
  },
  {
    id: 1,
    kind: "daily",
    amount: 1000,
    balanceAfter: 1000,
    game: null,
    createdAt: "2026-12-06T15:00:00Z",
  },
];

describe("ChipHistory", () => {
  it("lists rows in the given order with label, time, amount and balance", () => {
    render(<ChipHistory rows={rows} />);
    const items = within(
      screen.getByRole("list", { name: "칩 변동 내역" }),
    ).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    const first = items[0].textContent ?? "";
    expect(first).toContain("슬롯 당첨");
    expect(first).toContain("12월 4일 16:05");
    expect(first).toContain("◆ +600");
    expect(first).toContain("잔액 ◆ 1,600");
    const second = items[1].textContent ?? "";
    expect(second).toContain("출석");
    expect(second).toContain("12월 7일 00:00");
    expect(second).toContain("◆ +1,000");
    expect(second).toContain("잔액 ◆ 1,000");
    expect(screen.getByText("최근 50건까지 보여요.")).toBeTruthy();
  });

  it("shows only the empty text when there are no rows", () => {
    render(<ChipHistory rows={[]} />);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("아직 칩 변동이 없어요.")).toBeTruthy();
    expect(screen.queryByText("최근 50건까지 보여요.")).toBeNull();
  });
});
