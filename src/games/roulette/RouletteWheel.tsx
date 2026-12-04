"use client";

import { useEffect, useRef } from "react";
import { colorOf } from "./table";
import {
  POCKET_COLORS,
  POCKET_DEGREES,
  WHEEL_ORDER,
  nextRotation,
  wedgePath,
} from "./wheel";

const SPIN_MS = 4000;
const R_OUT = 96;
const R_IN = 60;
const R_TEXT = 79;

type Props = {
  result: number | null;
  spinKey: number;
  onDone(): void;
};

export default function RouletteWheel({ result, spinKey, onDone }: Props) {
  const rotorRef = useRef<SVGGElement>(null);
  const rotation = useRef(0);
  const appliedKey = useRef(spinKey);
  const doneKey = useRef(spinKey);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    // First render, or a re-run with nothing new to play.
    if (result === null || spinKey === doneKey.current) return;
    const rotor = rotorRef.current;
    if (!rotor) return;

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const finish = () => {
      if (doneKey.current === spinKey) return;
      doneKey.current = spinKey;
      onDoneRef.current();
    };

    if (appliedKey.current !== spinKey) {
      appliedKey.current = spinKey;
      rotation.current = nextRotation(rotation.current, result);
      rotor.style.transition = reduced
        ? "none"
        : `transform ${SPIN_MS}ms cubic-bezier(0.17, 0.67, 0.21, 1)`;
      rotor.style.transform = `rotate(${rotation.current}deg)`;
    }

    if (reduced) {
      finish();
      return;
    }
    const t = setTimeout(finish, SPIN_MS);
    // Hidden (navigation keeps the page under <Activity>) or unmounted mid-spin:
    // stop now, so onDone fires once per spin and showing again never replays.
    return () => {
      clearTimeout(t);
      finish();
    };
  }, [result, spinKey]);

  return (
    <svg
      viewBox="-110 -110 220 220"
      role="img"
      aria-label="룰렛 휠"
      className="mx-auto w-full max-w-sm"
    >
      <circle r={R_OUT + 6} fill="var(--color-line)" />
      <g ref={rotorRef} style={{ transformOrigin: "0 0" }}>
        {WHEEL_ORDER.map((n, i) => (
          <g key={n}>
            <path
              d={wedgePath(i, R_OUT, R_IN)}
              fill={POCKET_COLORS[colorOf(n)]}
              stroke="var(--color-bg)"
              strokeWidth={0.4}
            />
            <text
              transform={`rotate(${i * POCKET_DEGREES}) translate(0 ${-R_TEXT})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={7}
              fill="var(--color-fg)"
              className="font-mono"
            >
              {n}
            </text>
          </g>
        ))}
        <circle
          r={R_IN - 4}
          fill="var(--color-bg)"
          stroke="var(--color-accent)"
          strokeWidth={0.6}
        />
      </g>
      {/* Fixed pointer at the top */}
      <polygon points="-6,-108 6,-108 0,-94" fill="var(--color-accent)" />
    </svg>
  );
}
