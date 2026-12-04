const FALLBACK = "잠시 후 다시 시도해 주세요.";

const MESSAGES: Record<string, string> = {
  not_authenticated: "로그인이 필요해요.",
  not_onboarded: "가입 절차를 먼저 마쳐 주세요.",
  banned: "이용이 정지된 계정이에요.",
  bet_below_min: "최소 베팅 금액보다 적어요.",
  bet_above_max: "한 판 최대 베팅 금액을 넘었어요.",
  too_fast: "조금 천천히 눌러 주세요.",
  insufficient_balance: "칩이 부족해요.",
  round_not_active: "이미 끝난 판이에요.",
  nickname_length: "닉네임은 2~12자로 정해 주세요.",
  nickname_chars: "닉네임은 한글, 영문, 숫자, _만 쓸 수 있어요.",
  nickname_banned: "쓸 수 없는 단어가 들어 있어요.",
  nickname_taken: "이미 쓰고 있는 닉네임이에요.",
  nickname_unchanged: "지금 쓰는 닉네임과 같아요.",
  nickname_cooldown: "닉네임은 7일에 한 번 바꿀 수 있어요.",
  consent_required: "만 19세 이상 확인과 약관 동의가 필요해요.",
  already_onboarded: "이미 가입을 마쳤어요.",
  already_claimed: "오늘 출석 칩은 이미 받았어요.",
  rescue_not_needed: "칩이 최소 베팅 금액보다 적을 때만 받을 수 있어요.",
  rescue_cooldown: "구제 칩은 1시간에 한 번 받을 수 있어요.",
  invalid_bets: "베팅 내용이 올바르지 않아요.",
  mines_in_progress: "진행 중인 마인즈 판이 있어요. 마인즈에서 이어서 해 주세요.",
  mines_invalid_cell: "열 수 없는 칸이에요.",
  mines_already_revealed: "이미 연 칸이에요.",
  mines_nothing_revealed: "한 칸 이상 열어야 멈출 수 있어요.",
};

export function messageFor(code: string): string {
  return Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : FALLBACK;
}

/** True for error codes our DB functions raise on purpose (business errors). */
export function isKnownCode(code: string): boolean {
  return Object.hasOwn(MESSAGES, code);
}

export type RpcError = { message: string; code?: string };

/**
 * postgrest-js hands back an empty `code` only when fetch itself failed
 * (no response at all), so that, or a browser that knows it is offline,
 * means a network problem rather than anything the server said.
 */
export function isNetworkError(e: RpcError): boolean {
  if (e.code === "") return true;
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function describeError(e: RpcError): string {
  return isNetworkError(e)
    ? "인터넷 연결을 확인해 주세요."
    : messageFor(e.message);
}

/**
 * Session loss surfaces as PostgREST/Postgres codes (42501, PGRST301...) rather
 * than our own. Those, and not_authenticated, mean the client should re-sync
 * with the server via router.refresh(). Network failures never do: a refresh
 * would fail too.
 */
export function needsRefresh(e: RpcError): boolean {
  if (isNetworkError(e)) return false;
  return e.message === "not_authenticated" || !isKnownCode(e.message);
}
