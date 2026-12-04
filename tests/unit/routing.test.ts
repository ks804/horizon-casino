import { describe, expect, it } from "vitest";
import { resolveAccess } from "@/lib/routing";

const rows: [string, boolean, boolean, string | null][] = [
  ["/", false, false, null],
  ["/", true, true, "/lobby"],
  ["/", true, false, "/onboarding"],
  ["/login", true, true, "/lobby"],
  ["/login", true, false, "/onboarding"],
  ["/login", false, false, null],
  ["/onboarding", false, false, "/login"],
  ["/onboarding", true, false, null],
  ["/onboarding", true, true, "/lobby"],
  ["/lobby", false, false, "/login"],
  ["/lobby", true, false, "/onboarding"],
  ["/lobby", true, true, null],
  ["/games", false, false, "/login"],
  ["/games/roulette", true, false, "/onboarding"],
  ["/games/roulette", true, true, null],
  ["/ranking", false, false, "/login"],
  ["/ranking", true, false, "/onboarding"],
  ["/ranking", true, true, null],
  ["/me", false, false, "/login"],
  ["/lobbyx", false, false, null],
  ["/terms", false, false, null],
];

describe("resolveAccess", () => {
  it.each(rows)("%s signedIn=%s onboarded=%s -> %s", (path, signedIn, onboarded, expected) => {
    expect(resolveAccess({ path, signedIn, onboarded })).toBe(expected);
  });
});
