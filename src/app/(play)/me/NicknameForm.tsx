"use client";

import { useActionState } from "react";
import { formatKstDateTime } from "@/lib/format";
import { changeNickname, type NicknameState } from "./actions";

export default function NicknameForm({
  nickname,
  changeableAt,
}: {
  nickname: string;
  changeableAt: string | null;
}) {
  const [state, action, pending] = useActionState<NicknameState, FormData>(
    changeNickname,
    {},
  );
  const locked = changeableAt !== null;

  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-2 text-sm">
        닉네임
        <input
          key={nickname}
          name="nickname"
          required
          minLength={2}
          maxLength={12}
          autoComplete="off"
          disabled={locked}
          defaultValue={state.value ?? nickname}
          className="w-full min-w-0 rounded-lg border border-line bg-transparent px-3 py-2 text-fg outline-none focus:border-accent disabled:opacity-50"
        />
        <span className="text-xs text-muted">
          2~12자, 한글·영문·숫자·_만 쓸 수 있어요. 7일에 한 번 바꿀 수 있어요.
        </span>
      </label>
      {locked && (
        <p className="text-sm text-muted">
          {formatKstDateTime(changeableAt)}부터 바꿀 수 있어요.
        </p>
      )}
      <button
        type="submit"
        disabled={locked || pending}
        className="self-start rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg disabled:opacity-50"
      >
        바꾸기
      </button>
      {state.done && (
        <p role="status" className="text-sm text-fg">
          닉네임을 바꿨어요.
        </p>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-accent">
          {state.error}
        </p>
      )}
    </form>
  );
}
