"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { signOut } from "@/app/actions";

export default function MenuOverlay({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      id="menu-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="메뉴"
      className="fixed inset-0 z-40 flex flex-col bg-bg px-6 py-4"
    >
      <div className="flex justify-end">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="font-mono text-sm tracking-[0.2em] text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          CLOSE
        </button>
      </div>
      <nav className="flex flex-1 flex-col items-center justify-center gap-8">
        <Link
          href="/lobby"
          onClick={onClose}
          className="font-serif-ko text-3xl text-fg hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
        >
          로비
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className="font-serif-ko text-3xl text-fg hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
          >
            로그아웃
          </button>
        </form>
      </nav>
    </div>
  );
}
