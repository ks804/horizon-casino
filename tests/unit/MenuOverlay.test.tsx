// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import MenuOverlay from "@/components/MenuOverlay";

vi.mock("@/app/actions", () => ({ signOut: vi.fn() }));

afterEach(cleanup);

describe("MenuOverlay", () => {
  it("links lobby, ranking and me in order even when closed", () => {
    render(<MenuOverlay open={false} onClose={() => {}} />);
    const links = screen.getAllByRole("link", { hidden: true });
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/lobby",
      "/ranking",
      "/me",
    ]);
  });
});
