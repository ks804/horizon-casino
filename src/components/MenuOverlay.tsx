"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { signOut } from "@/app/actions";

// Native modal <dialog>: the browser makes the page inert, traps focus,
// handles Esc and restores focus to the MENU button on close.
export default function MenuOverlay({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      id="menu-overlay"
      aria-label="메뉴"
      onClose={onClose}
      className="m-0 h-full max-h-none w-full max-w-none flex-col bg-bg px-6 py-4 text-fg open:flex"
    >
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          닫기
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
        <Link
          href="/ranking"
          onClick={onClose}
          className="font-serif-ko text-3xl text-fg hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
        >
          랭킹
        </Link>
        <Link
          href="/me"
          onClick={onClose}
          className="font-serif-ko text-3xl text-fg hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
        >
          내 정보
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
    </dialog>
  );
}
