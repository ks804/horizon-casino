import { describe, expect, it } from "vitest";
import { ledgerLabel } from "@/lib/ledger";

describe("ledgerLabel", () => {
  it("labels the kinds that have no game", () => {
    expect(ledgerLabel("signup_bonus", null)).toBe("가입 보너스");
    expect(ledgerLabel("daily", null)).toBe("출석");
    expect(ledgerLabel("rescue", null)).toBe("구제 칩");
    expect(ledgerLabel("admin_adjust", null)).toBe("관리자 정정");
  });
  it("names the game on bets and payouts", () => {
    expect(ledgerLabel("bet", "mines")).toBe("마인즈 베팅");
    expect(ledgerLabel("payout", "slots")).toBe("슬롯 당첨");
  });
  it("falls back when the game is unknown", () => {
    expect(ledgerLabel("bet", null)).toBe("베팅");
    expect(ledgerLabel("payout", null)).toBe("당첨");
  });
});
