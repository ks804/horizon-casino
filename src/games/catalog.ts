export type GameInfo = {
  slug: "roulette" | "plinko" | "slots" | "mines";
  titleEn: string;
  titleKo: string;
  rule: string;
  maxMultiplier: string | null;
  available: boolean;
};

export const GAMES: GameInfo[] = [
  {
    slug: "roulette",
    titleEn: "Roulette",
    titleKo: "룰렛",
    rule: "숫자나 색에 걸고 돌린다",
    maxMultiplier: "36×",
    available: true,
  },
  {
    slug: "plinko",
    titleEn: "Plinko",
    titleKo: "플링코",
    rule: "공을 떨어뜨려 떨어진 칸의 배율만큼 받는다",
    maxMultiplier: "9×",
    available: true,
  },
  {
    slug: "slots",
    titleEn: "Slots",
    titleKo: "슬롯",
    rule: "버튼 하나 누르고 그림 3개를 맞춘다",
    maxMultiplier: "500×",
    available: true,
  },
  {
    slug: "mines",
    titleEn: "Mines",
    titleKo: "마인즈",
    rule: "지뢰를 피해 칸을 열수록 배율이 오르고, 언제든 멈출 수 있다",
    maxMultiplier: "2,277×",
    available: false,
  },
];

export function gameBySlug(slug: GameInfo["slug"]): GameInfo {
  const game = GAMES.find((g) => g.slug === slug);
  if (!game) throw new Error(`unknown game: ${slug}`);
  return game;
}
