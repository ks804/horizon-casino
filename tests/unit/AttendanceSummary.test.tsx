// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import AttendanceSummary from "@/app/(play)/me/AttendanceSummary";

afterEach(cleanup);

describe("AttendanceSummary", () => {
  it("shows the streak and tomorrow's amount once claimed", () => {
    render(
      <AttendanceSummary
        dailyStreak={3}
        dailyClaimedToday
        nextDailyAmount={1300}
      />,
    );
    expect(screen.getByText("연속 3일 출석 중")).toBeTruthy();
    expect(screen.getByText("오늘 출석 완료 · 내일 ◆ 1,300")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("invites to the lobby when not claimed and no streak", () => {
    render(
      <AttendanceSummary
        dailyStreak={0}
        dailyClaimedToday={false}
        nextDailyAmount={1000}
      />,
    );
    expect(screen.getByText("연속 출석 기록이 없어요.")).toBeTruthy();
    expect(screen.getByText("오늘 출석하면 ◆ 1,000")).toBeTruthy();
    const link = screen.getByRole("link", { name: "로비에서 받기" });
    expect(link.getAttribute("href")).toBe("/lobby");
  });
});
