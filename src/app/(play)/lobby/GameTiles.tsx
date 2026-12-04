import Link from "next/link";
import { GAMES, type GameInfo } from "@/games/catalog";

function TileBody({ game }: { game: GameInfo }) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-serif-en text-3xl font-medium text-fg">
          {game.titleEn}
        </h2>
        {!game.available && (
          <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
            준비 중
          </span>
        )}
      </div>
      <p className="font-serif-ko text-lg text-fg">{game.titleKo}</p>
      <p className="mt-auto text-sm text-muted">{game.rule}</p>
      {game.maxMultiplier && (
        <p className="font-mono text-xs text-accent">
          최대 {game.maxMultiplier}
        </p>
      )}
    </>
  );
}

const TILE = "flex min-h-44 flex-col gap-2 rounded-xl border border-line p-5";

export default function GameTiles() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {GAMES.map((game) => (
        <li key={game.slug} className="contents">
          {game.available ? (
            <Link
              href={`/games/${game.slug}`}
              className={`${TILE} transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-accent`}
            >
              <TileBody game={game} />
            </Link>
          ) : (
            <div className={`${TILE} opacity-50`} aria-disabled="true">
              <TileBody game={game} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
