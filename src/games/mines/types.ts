// Shape of the jsonb every mines RPC returns (public._mines_state).
export type MinesState = {
  round_id: string;
  bet: number;
  status: "active" | "settled";
  /** Revealed cells in reveal order. */
  revealed: number[];
  multiplier: number | null;
  cashout: number;
  next_multiplier: number | null;
  outcome: "mine" | "cashout" | "cleared" | null;
  mines: number[] | null;
  hit: number | null;
  payout: number | null;
  balance: number;
};
