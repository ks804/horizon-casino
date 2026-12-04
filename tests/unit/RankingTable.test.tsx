// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import RankingTable from "@/components/ranking/RankingTable";
import type { RankRow } from "@/lib/ranking";

afterEach(cleanup);

const rows: RankRow[] = [
  { rank: 1, nickname: "민수", net: 3400, me: false },
  { rank: 2, nickname: "지연", net: 120, me: true },
  { rank: 3, nickname: null, net: -500, me: false },
];

function renderTable(r: RankRow[] = rows) {
  return render(
    <RankingTable rows={r} label="이번 주 순위" emptyText="기록이 없어요." />,
  );
}

describe("RankingTable", () => {
  it("lists ranks in order", () => {
    renderTable();
    const items = within(
      screen.getByRole("list", { name: "이번 주 순위" }),
    ).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain("1위");
    expect(items[1].textContent).toContain("2위");
    expect(items[2].textContent).toContain("3위");
  });

  it("shows a deleted user for a null nickname", () => {
    renderTable();
    expect(screen.getByText("탈퇴한 사용자")).toBeTruthy();
  });

  it("formats signed net chips", () => {
    renderTable();
    expect(screen.getByText("◆ -500")).toBeTruthy();
    expect(screen.getByText("◆ +3,400")).toBeTruthy();
  });

  it("marks only my row", () => {
    renderTable();
    const items = screen.getAllByRole("listitem");
    expect(items.map((i) => i.getAttribute("aria-current"))).toEqual([
      null,
      "true",
      null,
    ]);
    expect(screen.getAllByText(/\(나\)/)).toHaveLength(1);
    expect(items[1].textContent).toContain("(나)");
  });

  it("shows only the empty text when there are no rows", () => {
    renderTable([]);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("기록이 없어요.")).toBeTruthy();
  });
});
