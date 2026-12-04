"use client";

import { useEffect, useRef, useState } from "react";
import { formatMultiplier } from "@/lib/format";
import { DROP_MS, plinkoWaypoints } from "./board";
import { PLINKO_MULTIPLIERS, PLINKO_ROWS } from "./rules";

const COL_W = 22;
const ROW_H = 24;
const TOP = -14; // ball start, above the first pin
const SLOT_Y = PLINKO_ROWS * ROW_H - 8;
const BALL_R = 5;
// The ball comes to rest just above its slot, so the multiplier stays readable.
const REST_Y = SLOT_Y - BALL_R - 1;

// Slots are counted from 1 at the left, as the mines board counts cells.
const slotName = (slot: number) =>
  `${slot + 1}번 칸 · ${formatMultiplier(PLINKO_MULTIPLIERS[slot])}`;

const xOf = (row: number, col: number) => (col - row / 2) * COL_W;
const yOf = (row: number) => row * ROW_H;
const ballAt = (row: number, col: number) =>
  `translate(${xOf(row, col)}px, ${row === PLINKO_ROWS ? REST_Y : yOf(row)}px)`;

type Props = {
  path: number[] | null;
  dropKey: number;
  onLanded(): void;
};

export default function PlinkoBoard({ path, dropKey, onLanded }: Props) {
  const ballRef = useRef<SVGCircleElement>(null);
  const doneKey = useRef(dropKey);
  const onLandedRef = useRef(onLanded);
  const [landed, setLanded] = useState<{ key: number; slot: number } | null>(
    null,
  );

  useEffect(() => {
    onLandedRef.current = onLanded;
  });

  useEffect(() => {
    // First render, or a re-run with nothing new to play.
    if (path === null || dropKey === doneKey.current) return;
    const ball = ballRef.current;
    if (!ball) return;

    const points = plinkoWaypoints(path);
    const end = points[points.length - 1];
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const finish = () => {
      if (doneKey.current === dropKey) return;
      doneKey.current = dropKey;
      setLanded({ key: dropKey, slot: end.col });
      onLandedRef.current();
    };

    // The ball rests at the end; the drop animation, when there is one, plays
    // over that, so cancelling it leaves the ball where it landed.
    ball.style.transform = ballAt(end.row, end.col);
    // Motion is cosmetic: the timer below guarantees completion without it.
    const animation =
      !reduced && typeof ball.animate === "function"
        ? ball.animate(
            [
              { transform: `translate(0px, ${TOP}px)`, offset: 0 },
              ...points.map((p) => ({
                transform: ballAt(p.row, p.col),
                offset: (p.row + 1) / points.length,
              })),
            ],
            { duration: DROP_MS, easing: "linear", fill: "forwards" },
          )
        : null;

    if (reduced) {
      finish();
      return;
    }
    const t = setTimeout(finish, DROP_MS);
    // Hidden (navigation keeps the page under <Activity>) or unmounted mid-drop:
    // land now, so onLanded fires once per drop and showing again never replays.
    return () => {
      clearTimeout(t);
      animation?.cancel();
      finish();
    };
  }, [path, dropKey]);

  const landedSlot = landed && landed.key === dropKey ? landed.slot : null;
  const pins = [];
  for (let row = 0; row < PLINKO_ROWS; row++) {
    for (let col = 0; col <= row; col++) {
      pins.push(
        <circle
          key={`${row}-${col}`}
          cx={xOf(row, col)}
          cy={yOf(row)}
          r={2.4}
          className="fill-muted"
        />,
      );
    }
  }

  return (
    <>
      {/* A group, not an image, so each slot below keeps its own name. */}
      <svg
        viewBox="-110 -24 220 232"
        role="group"
        aria-label="플링코 판"
        className="mx-auto w-full max-w-sm"
      >
        <g aria-hidden="true">{pins}</g>
        {PLINKO_MULTIPLIERS.map((m, slot) => {
          const hit = slot === landedSlot;
          return (
            <g key={slot} role="img" aria-label={slotName(slot)}>
              <rect
                x={xOf(PLINKO_ROWS, slot) - COL_W / 2 + 1}
                y={SLOT_Y}
                width={COL_W - 2}
                height={22}
                rx={4}
                className={hit ? "fill-accent" : "fill-line"}
              />
              <text
                x={xOf(PLINKO_ROWS, slot)}
                y={SLOT_Y + 11}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={7}
                className={`font-mono ${hit ? "fill-bg" : "fill-fg"}`}
              >
                {formatMultiplier(m)}
              </text>
            </g>
          );
        })}
        {/* Starts above the first pin; the drop animation moves it by transform. */}
        <circle
          ref={ballRef}
          cx={0}
          cy={0}
          r={BALL_R}
          aria-hidden="true"
          className="fill-accent"
          style={{ transform: `translate(0px, ${TOP}px)` }}
        />
      </svg>
      <p role="status" className="sr-only">
        {landedSlot === null ? "" : slotName(landedSlot)}
      </p>
    </>
  );
}
