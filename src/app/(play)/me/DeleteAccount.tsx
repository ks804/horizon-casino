"use client";

import { useActionState, useLayoutEffect, useState } from "react";
import { deleteAccount, type DeleteState } from "./actions";

// With cacheComponents the page stays mounted (hidden) after navigation, so
// the opened panel is a temporary view that must close when hidden. The panel
// owns the typed text and the action result, so unmounting it clears both.
export default function DeleteAccount({ nickname }: { nickname: string }) {
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    return () => setOpen(false);
  }, []);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="self-start rounded-lg border border-line px-4 py-2 text-sm text-muted"
      >
        회원 탈퇴
      </button>
    );
  }

  return <DeletePanel nickname={nickname} onCancel={() => setOpen(false)} />;
}

function DeletePanel({
  nickname,
  onCancel,
}: {
  nickname: string;
  onCancel: () => void;
}) {
  const [confirm, setConfirm] = useState("");
  const [state, action, pending] = useActionState<DeleteState, FormData>(
    deleteAccount,
    {},
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="text-sm text-fg">
        칩, 칩 변동 내역, 게임 기록이 모두 지워지고 되돌릴 수 없어요.
      </p>
      <p className="text-sm text-fg">
        같은 구글 계정으로 다시 가입해도 가입 보너스는 다시 받을 수 없어요.
      </p>
      <label className="flex flex-col gap-2 text-sm">
        확인을 위해 닉네임({nickname})을 입력해 주세요.
        <input
          name="confirm"
          autoComplete="off"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="w-full min-w-0 rounded-lg border border-line bg-transparent px-3 py-2 text-fg outline-none focus:border-accent"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={confirm !== nickname || pending}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg disabled:opacity-50"
        >
          탈퇴하기
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-line px-4 py-2 text-sm text-muted"
        >
          취소
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-accent">
          {state.error}
        </p>
      )}
    </form>
  );
}
