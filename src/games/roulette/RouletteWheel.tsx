"use client";

import { useEffect, useRef } from "react";
import { colorOf } from "./table";
import {
  POCKET_COLORS,
  POCKET_DEGREES,
  WHEEL_ORDER,
  nextRotation,
} from "./wheel";

const SPIN_MS = 4000;
const R_OUT = 96;
const R_IN = 60;
const R_TEXT = 79;

function polar(r: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [r * Math.sin(rad), -r * Math.cos(rad)];
}

function wedge(i: number): string {
  const a0 = (i - 0.5) * POCKET_DEGREES;
  const a1 = (i + 0.5) * POCKET_DEGREES;
  const [x0, y0] = polar(R_OUT, a0);
  const [x1, y1] = polar(R_OUT, a1);
  const [x2, y2] = polar(R_IN, a1);
  const [x3, y3] = polar(R_IN, a0);
  return `M${x0} ${y0}A${R_OUT} ${R_OUT} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${R_IN} ${R_IN} 0 0 0 ${x3} ${y3}Z`;
}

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
    return () => clearTimeout(t);
  }, [result, spinKey]);

  return (
    <svg
      viewBox="-110 -110 220 220"
      role="img"
      aria-label="룰렛 휠"
      className="mx-auto w-full max-w-sm"
    >
      <circle r={R_OUT + 6} fill="#1c1915" />
      <g ref={rotorRef} style={{ transformOrigin: "0 0" }}>
        {WHEEL_ORDER.map((n, i) => (
          <g key={n}>
            <path
              d={wedge(i)}
              fill={POCKET_COLORS[colorOf(n)]}
              stroke="#050505"
              strokeWidth={0.4}
            />
            <text
              transform={`rotate(${i * POCKET_DEGREES}) translate(0 ${-R_TEXT})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={7}
              fill="#ece6dc"
              className="font-mono"
            >
              {n}
            </text>
          </g>
        ))}
        <circle
          r={R_IN - 4}
          fill="#050505"
          stroke="#e9c27a"
          strokeWidth={0.6}
        />
      </g>
      {/* Fixed pointer at the top */}
      <polygon points="-6,-108 6,-108 0,-94" fill="#e9c27a" />
    </svg>
  );
}
