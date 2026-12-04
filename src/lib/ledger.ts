import { gameBySlug, type GameInfo } from "@/games/catalog";

export type LedgerKind =
  "signup_bonus" | "daily" | "rescue" | "bet" | "payout" | "admin_adjust";

export function ledgerLabel(
  kind: LedgerKind,
  game: GameInfo["slug"] | null,
): string {
  const title = game ? gameBySlug(game).titleKo : null;
  switch (kind) {
    case "signup_bonus":
      return "가입 보너스";
    case "daily":
      return "출석";
    case "rescue":
      return "구제 칩";
    case "bet":
      return title ? `${title} 베팅` : "베팅";
    case "payout":
      return title ? `${title} 당첨` : "당첨";
    case "admin_adjust":
      return "관리자 정정";
  }
}
