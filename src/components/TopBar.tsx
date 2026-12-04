"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useBalance } from "@/components/BalanceProvider";
import MenuOverlay from "@/components/MenuOverlay";
import { formatChips } from "@/lib/format";

export default function TopBar() {
  const { balance } = useBalance();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/90 px-4 py-3 backdrop-blur sm:px-8">
        <Link
          href="/lobby"
          className="font-mono text-sm tracking-[0.25em] text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          HORIZON
        </Link>
        <p className="font-mono text-sm text-accent">
          ◆ {formatChips(balance)}
        </p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="menu-overlay"
          onClick={() => setOpen(true)}
          className="font-mono text-sm tracking-[0.2em] text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          MENU
        </button>
      </header>
      {/* Outside the header: its backdrop-filter would trap a fixed overlay. */}
      <MenuOverlay open={open} onClose={close} />
    </>
  );
}
