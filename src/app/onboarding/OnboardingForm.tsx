"use client";

import { useActionState } from "react";
import { completeOnboarding, type OnboardingState } from "./actions";

export default function OnboardingForm() {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(
    completeOnboarding,
    {},
  );
  const link = "text-accent underline";

  return (
    <form action={action} className="flex w-full flex-col gap-4">
      <label className="flex flex-col gap-2 text-sm">
        닉네임
        <input
          name="nickname"
          required
          minLength={2}
          maxLength={12}
          autoComplete="off"
          defaultValue={state.values?.nickname ?? ""}
          className="rounded-lg border border-line bg-transparent px-3 py-2 text-fg outline-none focus:border-accent"
        />
        <span className="text-xs text-muted">2~12자, 한글·영문·숫자·_만 쓸 수 있어요.</span>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="age" required defaultChecked={state.values?.age ?? false} className="accent-accent" />
        만 19세 이상입니다
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="terms" required defaultChecked={state.values?.terms ?? false} className="accent-accent" />
        <span>
          <a href="/terms" className={link}>이용약관</a>과{" "}
          <a href="/privacy" className={link}>개인정보 수집·이용</a>에 동의합니다
        </span>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-accent px-4 py-3 font-medium text-bg disabled:opacity-50"
      >
        시작하기
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-accent">
          {state.error}
        </p>
      )}
    </form>
  );
}
