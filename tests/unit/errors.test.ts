import { afterEach, describe, expect, it, vi } from "vitest";
import {
  describeError,
  isKnownCode,
  isNetworkError,
  messageFor,
  needsRefresh,
} from "@/lib/errors";

const table: [string, string][] = [
  ["not_authenticated", "로그인이 필요해요."],
  ["not_onboarded", "가입 절차를 먼저 마쳐 주세요."],
  ["banned", "이용이 정지된 계정이에요."],
  ["bet_below_min", "최소 베팅 금액보다 적어요."],
  ["bet_above_max", "한 판 최대 베팅 금액을 넘었어요."],
  ["too_fast", "조금 천천히 눌러 주세요."],
  ["insufficient_balance", "칩이 부족해요."],
  ["round_not_active", "이미 끝난 판이에요."],
  ["nickname_length", "닉네임은 2~12자로 정해 주세요."],
  ["nickname_chars", "닉네임은 한글, 영문, 숫자, _만 쓸 수 있어요."],
  ["nickname_banned", "쓸 수 없는 단어가 들어 있어요."],
  ["nickname_taken", "이미 쓰고 있는 닉네임이에요."],
  ["nickname_unchanged", "지금 쓰는 닉네임과 같아요."],
  ["nickname_cooldown", "닉네임은 7일에 한 번 바꿀 수 있어요."],
  ["consent_required", "만 19세 이상 확인과 약관 동의가 필요해요."],
  ["already_onboarded", "이미 가입을 마쳤어요."],
  ["already_claimed", "오늘 출석 칩은 이미 받았어요."],
  ["rescue_not_needed", "칩이 최소 베팅 금액보다 적을 때만 받을 수 있어요."],
  ["rescue_cooldown", "구제 칩은 1시간에 한 번 받을 수 있어요."],
  ["invalid_bets", "베팅 내용이 올바르지 않아요."],
  ["mines_in_progress", "진행 중인 마인즈 판이 있어요. 마인즈에서 이어서 해 주세요."],
  ["mines_invalid_cell", "열 수 없는 칸이에요."],
  ["mines_already_revealed", "이미 연 칸이에요."],
  ["mines_nothing_revealed", "한 칸 이상 열어야 멈출 수 있어요."],
];

describe("messageFor", () => {
  it.each(table)("%s", (code, message) => {
    expect(messageFor(code)).toBe(message);
  });
  it("falls back for unknown codes", () => {
    expect(messageFor("invalid_payout")).toBe("잠시 후 다시 시도해 주세요.");
    expect(messageFor("")).toBe("잠시 후 다시 시도해 주세요.");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("session-loss detection", () => {
  it("treats our DB codes as known", () => {
    expect(isKnownCode("too_fast")).toBe(true);
    expect(isKnownCode("42501")).toBe(false);
  });

  it("still refreshes on session loss", () => {
    expect(
      needsRefresh({
        message: "permission denied for function play_roulette",
        code: "42501",
      }),
    ).toBe(true);
    expect(needsRefresh({ message: "not_authenticated", code: "P0001" })).toBe(true);
    expect(needsRefresh({ message: "too_fast", code: "P0001" })).toBe(false);
    expect(needsRefresh({ message: "mines_in_progress", code: "P0001" })).toBe(false);
    expect(needsRefresh({ message: "JWT expired" })).toBe(true);
    expect(needsRefresh({ message: "toString" })).toBe(true);
  });

  it("treats a failed fetch as a network error", () => {
    const e = { message: "TypeError: Failed to fetch", code: "" };
    expect(isNetworkError(e)).toBe(true);
    expect(needsRefresh(e)).toBe(false);
    expect(describeError(e)).toBe("인터넷 연결을 확인해 주세요.");
  });

  it("treats being offline as a network error", () => {
    vi.stubGlobal("navigator", { onLine: false });
    const e = { message: "permission denied", code: "42501" };
    expect(isNetworkError(e)).toBe(true);
    expect(needsRefresh(e)).toBe(false);
  });

  it("describes business errors with their own copy", () => {
    expect(describeError({ message: "too_fast", code: "P0001" })).toBe(
      "조금 천천히 눌러 주세요.",
    );
  });
});
