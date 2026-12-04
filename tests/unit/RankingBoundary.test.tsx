// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import RankingBoundary from "@/app/(play)/lobby/RankingBoundary";

afterEach(cleanup);

function Boom(): never {
  throw new Error("rpc failed");
}

describe("RankingBoundary", () => {
  it("renders the fallback with a retry button when its child throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <RankingBoundary>
        <Boom />
      </RankingBoundary>,
    );
    expect(screen.getByText("랭킹을 불러오지 못했어요.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
  });

  it("renders its children when nothing throws", () => {
    render(
      <RankingBoundary>
        <p>잘 보여요</p>
      </RankingBoundary>,
    );
    expect(screen.getByText("잘 보여요")).toBeTruthy();
    expect(screen.queryByText("랭킹을 불러오지 못했어요.")).toBeNull();
  });
});
