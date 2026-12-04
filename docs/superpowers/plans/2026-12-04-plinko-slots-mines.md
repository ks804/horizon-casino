# 2차 계획: 플링코 · 슬롯 · 마인즈 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 1차에서 넘긴 정리 항목을 마치고, 서버가 판정하는 플링코·슬롯·마인즈를 로비에서 열어 실제 칩으로 플레이할 수 있게 한다.

**Architecture:** 1차와 같다. 게임마다 `SECURITY DEFINER` RPC(마인즈는 4개)가 한 트랜잭션 안에서 잠금 → 차감 → 난수 → 지급 → 기록을 하고, 화면은 서버가 돌려준 결과대로 연출만 한다. 마인즈의 지뢰 위치는 클라이언트 권한이 전혀 없는 별도 테이블 `mines_boards`에 둔다. 그래서 판이 끝나기 전에는 어떤 응답에도 실리지 않는다. 게임 규칙 상수(배율표, 릴 순서)는 `src/games/<slug>/rules.ts`에 한 번 적고, DB 테스트가 SQL 쪽 값과 같은지 대조한다.

**Tech Stack:** 1차와 같다. Next.js 16.5(App Router, `cacheComponents`, `partialPrefetching`), TypeScript strict, Tailwind CSS v4, `@supabase/ssr` 0.12, Vitest, PGlite, Testing Library + jsdom를 쓴다. 새 의존성은 없다.

**Spec:** `docs/superpowers/specs/2026-12-04-play-money-casino-design.md` (5.3 게임 화면 공통, 5.4 게임 4개, 5.8 보안)

**이전 계획:** `docs/superpowers/plans/2026-12-04-foundation-and-roulette.md`. 1차에서 만든 함수와 화면 패턴을 그대로 쓴다. 넘겨받은 항목의 원문은 PR #1(https://github.com/ks804/horizon-casino/pull/1) 본문의 "다음 계획으로 넘긴 것"에 있다.

### 전체 로드맵 (이 문서는 2번)

1. 기반 + 룰렛 (완료, PR #1)
2. **플링코·슬롯·마인즈 + 1차에서 넘긴 항목 (이 계획)**
3. 주간 랭킹(pg_cron 스냅샷 포함), `/ranking`, `/me`
4. 쇼케이스 스크롤 첫 화면(Three.js), `/intro`
5. 운영·출시: 약관, OG, 오류 감시, Vercel, 유료 플랜, `admin_adjust`

## Global Constraints

- 현금 충전, 환전, 회원 간 칩 이동 기능과 그 우회로를 만들지 않는다.
- 칩 잔액·원장·게임 기록은 `SECURITY DEFINER` 함수만 바꾼다. `anon`과 `authenticated` 역할에는 테이블 INSERT/UPDATE/DELETE 권한이 없다.
- 새 테이블은 RLS를 켠다. `mines_boards`는 클라이언트에게 SELECT도 주지 않는다.
- 난수는 `public._random_int(n)`(0..n−1, 내부적으로 `extensions.gen_random_bytes`)만 쓴다. `random()`은 금지다.
- 배율 = 돌려받는 총액 ÷ 베팅액이며 원금을 포함한다. 지급액은 내림(floor)한다. `game_rounds.multiplier`에는 룰렛처럼 `round(payout::numeric / bet, 4)`를 저장한다. 마인즈는 예외로 아래 "결정"의 배율을 저장한다.
- 설정값은 `app_settings`에서 읽는다(`min_bet` 100, `max_bet` 5000, `min_bet_interval` 300ms). 플링코·슬롯·마인즈의 한 판 베팅액은 칩 버튼으로 고른 금액 하나다.
- 칩 버튼은 100 / 500 / 1,000 / 5,000 네 개다.
- 이미 적용한 마이그레이션 `20261204000100`~`0500`은 고치지 않는다. 바꿀 함수는 새 마이그레이션에서 `create or replace`한다. 새 파일 번호는 `20261204000600`부터 쓴다.
- 모든 `SECURITY DEFINER` 함수는 `set search_path = ''`로 만든다. 이름이 `_`로 시작하는 내부 함수는 클라이언트가 실행할 수 없다(불변식 테스트가 지킨다). 새 RPC를 `authenticated`에 열 때마다 `tests/db/invariants.test.ts`의 M7 허용 목록에 이름을 더한다.
- DB 함수의 오류는 `raise exception using message = '<code>'`로 낸다. 새 코드는 같은 작업에서 `src/lib/errors.ts`의 `MESSAGES`에 한국어 문구와 함께 넣는다.
- 화면 코드에 원시 hex 색을 쓰지 않는다. 테마 토큰(`bg`, `fg`, `accent`, `muted`, `line`)을 Tailwind 클래스나 `var(--color-*)`로 쓴다. 예외는 Task 5의 가드 테스트 허용 목록에 오른 게임 고유 색 파일뿐이다.
- 서버 결과는 연출이 끝난 뒤에 보여 준다. 연출 중에 페이지를 떠나면 잔액만 서버 값으로 맞춘다(Task 3의 `useHeldRound`).
- UI는 한국어만 쓴다. 사이트 이름은 `HORIZON`, 화폐 이름은 `칩`이다.
- 색: 배경 `#050505`, 글자 `#ece6dc`, 포인트 `#e9c27a`, 보조 글자 `#a59c8e`, 선 `#1c1915`
- 글꼴: Cormorant Garamond(영문 제목), Noto Serif KR(한글 제목), Manrope(영문 본문), Pretendard(한글 본문), IBM Plex Mono(숫자·라벨)
- 레퍼런스 사이트(VOIDEN)의 이름, 문구, 이미지, 코드를 쓰지 않는다. 그림은 외부 파일 없이 SVG로 직접 그린다.
- 비밀값은 git에 올리지 않는다. 저장소가 공개이므로 문서에는 프로젝트 ref 대신 `<ref>`를 쓴다.
- Next.js 코드를 쓰기 전에 `node_modules/next/dist/docs/`에서 해당 문서를 읽는다(AGENTS.md).

## 결정 (스펙이 빌더에게 맡긴 부분)

- **슬롯 배당표.** 릴마다 21칸짜리 띠를 쓰고 그림은 6종이다.

  | 그림 (키) | 이름 | 띠에 있는 칸 수 | 3개 같을 때 |
  |---|---|---|---|
  | `star` | 별 | 7 | 4× |
  | `planet` | 행성 | 5 | 11× |
  | `moon` | 달 | 4 | 20× |
  | `comet` | 혜성 | 3 | 40× |
  | `galaxy` | 은하 | 1 | 200× |
  | `blackhole` | 블랙홀 | 1 | 500× |

  - 별이 정확히 2개면 1.5×다.
  - 기대 환급률은 8,894/9,261 = 96.04%, 당첨 빈도는 2,619/9,261 = 28.28%다. 스펙의 목표(약 96%, 25~30%) 안이다.
  - 띠 순서(0번부터): `star, planet, star, moon, star, comet, planet, star, moon, galaxy, star, planet, comet, star, moon, planet, blackhole, star, comet, moon, planet`
- **마인즈 배율과 반올림.**
  - C(25,k)/C(22,k) = 25·24·23 / ((25−k)(24−k)(23−k))이므로, k칸 열었을 때 지급액 = floor(bet × 13662 / ((25−k)(24−k)(23−k)))다. 13662 = 0.99 × 13800이다. 정수 연산만 쓰므로 반올림 오차가 없다.
  - 저장·응답하는 배율은 13662 / ((25−k)(24−k)(23−k))를 소수 넷째 자리로 반올림한 값이다(1.1250, 1.2857, 1.4786 … 2277.0000).
  - 화면 배율은 둘째 자리까지 보인다(1.13×). 멈추면 받을 칩은 서버가 준 금액(`cashout`)을 그대로 보여 준다. 100칩에 1칸이면 113이 아니라 112다.
  - 멈추기는 한 칸 이상 연 뒤에만 된다. 0칸에서 멈추면 0.99배라 의미가 없다.
- **마인즈 버려진 판.** 진행 중인 판은 만료 없이 남고, 다시 들어오면 이어서 한다. 베팅액은 시작할 때 이미 빠졌다.
- **주간 경계 (3차 계획에서 적용).** 판은 끝난(settled) 시각이 속한 주에 센다. 마인즈 판을 일요일에 시작해 월요일에 멈추면 그 판의 베팅과 지급은 모두 새 주에 들어간다. 3차 랭킹 쿼리는 원장의 `round_id`로 `game_rounds.settled_at`을 찾아 쓴다.
- **연타 제한.** 플링코·슬롯 실행과 마인즈 시작은 `_begin_round`의 `too_fast`(300ms)를 그대로 쓴다. 마인즈의 칸 열기와 멈추기에는 간격 제한이 없다. 같은 칸이나 같은 판을 두 번 처리하는 일은 잠금과 상태 확인이 막는다.
- **잠금 순서.** 프로필과 판을 함께 잠그는 모든 함수는 프로필 → 판 → (마인즈) 보드 순서로 잠근다. 마인즈는 시작과 정산이 서로 다른 트랜잭션이라 순서가 섞이면 교착이 생긴다.
- **연출 시간.**
  - 플링코: 공은 한 번에 하나다. 떨어지는 동안 버튼이 잠긴다. 공 연출은 `DROP_MS = 2000`이다.
  - 슬롯: 릴이 1400 / 1800 / 2200ms에 차례로 멈춘다(`SPIN_MS = 2200`).
  - `prefers-reduced-motion`이면 룰렛 휠처럼 연출 없이 바로 결과를 보여 준다.
- **개발 DB 반영은 마지막에 한 번.** 마이그레이션 0600~1000은 Task 12에서 한꺼번에 개발 Supabase에 적용한다. 그 전까지 화면 작업은 단위 테스트로만 확인한다.

## Review Focus

1. **마인즈 연타와 두 탭**: 같은 칸을 빠르게 두 번 누르거나 두 탭에서 동시에 멈추면, 두 번째 요청은 `mines_already_revealed`나 `round_not_active`로 거절된다. 지급은 한 번뿐이다. 테스트: Task 10 `the same cell twice is rejected`, `cash-out pays once`.
2. **지뢰 위치 노출**: 판이 끝나기 전에는 RPC 응답, 테이블 조회, `game_rounds.detail` 어디에서도 지뢰 위치를 알 수 없다. 테스트: Task 10 `start charges the bet and hides the mines`, `players cannot read the board`, `mines_current resumes the active round`.
3. **남의 판 건드리기**: 다른 사람의 `round_id`로 열기나 멈추기를 부르면 `round_not_active`이고 아무것도 바뀌지 않는다. 판이 있는지도 알려 주지 않는다. 테스트: Task 10 `cannot touch another player's round`.
4. **잘못된 금액과 칸 번호**: 0, 음수, 99, 5,001칩과 범위 밖 칸(−1, 25, null)은 칩을 빼기 전에 거절된다. 테스트: Task 6·8·10의 `rejects bad amounts before charging`, Task 10 `bad cells are rejected`.
5. **연출 중 이탈과 재접속**: 공이 떨어지거나 릴이 도는 중에 로비로 나가도 잔액은 서버 결과로 맞춰진다. 마인즈는 창을 닫았다 다시 열면 이어서 한다. 테스트: Task 3 `useHeldRound`, Task 7 `commits the settled balance when unmounted mid-drop`, Task 11 `resumes the round passed in from the server`.

---

### Task 1: 잠금 순서 통일 (`_lock_player`)

**Files:**
- Create: `supabase/migrations/20261204000600_lock_order.sql`
- Test: `tests/db/economy.test.ts` (추가)

**Interfaces:**
- Consumes: `_begin_round(p_uid uuid, p_game text, p_bet bigint) returns uuid`, `_settle_round(p_round_id uuid, p_payout bigint, p_multiplier numeric, p_detail jsonb) returns bigint` (`0400` 버전)
- Produces:
  - `public._lock_player(p_uid uuid) returns public.profiles`
    - 프로필 행을 `for update`로 잠그고 그 행을 돌려준다.
    - uid가 null이면 `not_authenticated`, 행이 없거나 온보딩 전이면 `not_onboarded`, 정지 계정이면 `banned`다.
  - `_begin_round`: 시그니처와 동작은 그대로다. 첫 단계(프로필 잠금과 세 가지 확인)를 `_lock_player` 호출로 바꾼다.
  - `_settle_round`: 시그니처와 동작은 그대로다. 잠금 순서만 바꾼다.
    1. 판의 `user_id`를 잠금 없이 읽는다. 판이 없으면 `round_not_active`다.
    2. 프로필을 `for update`로 잠근다. 정지·온보딩 확인은 하지 않는다. 이미 시작한 판은 끝까지 정산한다.
    3. 판을 `for update`로 잠그고 `active`인지 확인한다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `_lock_player rejects missing, unonboarded and banned players`: 슈퍼유저로 호출한다.
    - `null` → `not_authenticated`
    - 가입만 하고 온보딩 전인 사용자 → `not_onboarded`
    - `is_banned = true`인 온보딩 사용자 → `banned`
    - 정상 사용자 → 돌려받은 행의 `id`가 같다.
  - 기존 `economy`·`roulette` 테스트는 고치지 않고 그대로 통과해야 한다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/economy.test.ts`. 기대 결과: FAIL (`_lock_player` 없음)
- [ ] **Step 3: 구현.** 마이그레이션에서 `_lock_player`를 만들고 `_begin_round`·`_settle_round`를 `create or replace`한다. `_lock_player`는 `public, anon, authenticated`에서 실행 권한을 뺀다.
- [ ] **Step 4: 통과 확인.** `npm test`. 기대 결과: 전부 passed
- [ ] **Step 5: 커밋.** `git commit -m "refactor(db): lock the profile before the round in every settle path"`

---

### Task 2: 잔액 버전 (서버 잔액과 화면 잔액 맞추기)

다른 탭에서 잃고 따서 서버 잔액이 예전과 같은 숫자로 돌아오면, 지금의 `BalanceProvider`는 그 값을 놓친다. 원장의 최신 id를 버전으로 써서 고친다.

**Files:**
- Create: `supabase/migrations/20261204000700_balance_version.sql`
- Modify: `src/lib/types.ts`, `src/components/BalanceProvider.tsx`, `src/app/(play)/layout.tsx`, `tests/unit/RouletteGame.test.tsx` (`BalanceProvider`에 `version={1}` 전달)
- Test: `tests/db/rewards.test.ts` (추가), `tests/unit/BalanceProvider.test.tsx` (새 파일)

**Interfaces:**
- Produces:
  - `get_my_status()`가 돌려주는 jsonb에 `balance_version`을 더한다. 이 사용자의 원장 최신 `id`이고, 행이 없으면 0이다. 나머지 키는 그대로다. 반환형이 jsonb 그대로이므로 `create or replace`로 바꾸고 권한은 유지된다.
  - `MyStatusRow.balance_version: number`, `MyStatus.balanceVersion: number`
  - `BalanceProvider({ initial: number; version: number; children })`
    - `version`이 마지막으로 받아들인 값과 다를 때만 `initial`을 받아들인다.
    - `version`이 같으면 `initial`이 바뀌어도 화면 잔액을 그대로 둔다.
  - `(play)/layout.tsx`: `<BalanceProvider initial={status.balance} version={status.balanceVersion}>`

- [ ] **Step 1: 실패하는 테스트 작성**
  - DB `get_my_status reports the latest ledger id as balance_version`
    - 온보딩한 사용자의 `balance_version` = 그 사용자 원장의 `max(id)` (없으면 0)
    - `claim_daily` 뒤에 값이 커진다.
    - 다른 사용자가 출석해도 이 값은 그대로다.
  - `BalanceProvider` (jsdom, `useBalance`로 잔액을 보여 주고 바꾸는 테스트용 자식 컴포넌트)
    - `adopts the server balance when the version changes, even if the number is the same`: initial 10000 / version 1 → 자식이 `setBalance(9900)` → initial 10000 / version 2로 다시 렌더 → `10000`
    - `keeps the local balance while the version stays the same`: initial 10000 / version 1 → `setBalance(9900)` → 같은 props로 다시 렌더 → `9900`
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/rewards.test.ts tests/unit/BalanceProvider.test.tsx`. 기대 결과: FAIL
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.** `npm test`, `npx tsc --noEmit`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "fix(balance): adopt the server balance by ledger version"`

---

### Task 3: 룰렛 화면 테스트와 판 보류 훅

결과를 연출이 끝날 때까지 쥐고 있다가 언마운트되면 잔액만 맞추는 로직이 지금은 `RouletteGame` 안에 있다. 플링코·슬롯도 같은 로직이 필요하므로 훅으로 뽑는다. 1차에서 넘긴 "휠과 게임 컴포넌트 테스트"도 이 작업에서 쓴다.

**Files:**
- Create: `src/components/game/useHeldRound.ts`
- Modify: `src/app/(play)/games/roulette/RouletteGame.tsx` (`roundRef`·`mountedRef`와 언마운트 effect를 훅으로 교체)
- Test: `tests/unit/useHeldRound.test.tsx`, `tests/unit/RouletteWheel.test.tsx`, `tests/unit/RouletteTable.test.tsx` (새 파일). `tests/unit/RouletteGame.test.tsx`는 Task 2의 변경 말고는 고치지 않고 그대로 통과해야 한다.

**Interfaces:**
- Consumes: `useBalance(): { balance: number; setBalance(n: number): void }`
- Produces: `useHeldRound<T extends { balance: number }>(): { hold(round: T): void; release(): T | null }`
  - `hold`: 연출이 끝날 때까지 결과를 쥔다. 컴포넌트가 이미 언마운트됐다면 바로 `setBalance(round.balance)`한다.
  - `release`: 쥔 결과를 돌려주고 비운다. 없으면 null이다. 잔액 반영은 부른 쪽이 한다.
  - 언마운트될 때 쥔 결과가 있으면 그 `balance`로 `setBalance`한다.
  - Task 7(플링코)과 Task 9(슬롯)가 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `useHeldRound`: `BalanceProvider` 안에서 훅을 쓰는 테스트용 컴포넌트를 렌더한다. 언마운트는 Provider를 남기고 그 컴포넌트만 뺀다.
    - `commits the held balance when unmounted`: `hold({ balance: 9900 })` → 언마운트 → 잔액 `9900`
    - `release hands the round over once and nothing is committed on unmount`: `hold` → `release()`가 그 값을 돌려준다 → 다시 `release()`하면 null → 언마운트 → 잔액 `10000` 그대로
    - `hold after unmount commits immediately`
  - `RouletteWheel` (fake timers)
    - `calls onDone once per spin, after the spin time`: `spinKey` 1, `result` 17 → 3,999ms까지 0회, 4,000ms에 1회. 이어서 회전판 요소에 `transitionend`를 보내도 1회 그대로다.
    - `does not call onDone before the first spin`: `spinKey` 0 → 10초가 지나도 0회
  - `RouletteTable`
    - `places a chip on the pressed target`: "빨강" → `onPlace({ type: "red" })`, "17" → `onPlace({ type: "number", number: 17 })`
    - `blocks placing while disabled`: `disabled`면 버튼이 모두 disabled이고, 눌러도 `onPlace`가 불리지 않는다.
  - 휠·테이블 테스트는 지금 동작을 고정하는 테스트라 처음부터 통과할 수 있다. 실패하면 컴포넌트를 고친다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/useHeldRound.test.tsx`. 기대 결과: FAIL (모듈 없음)
- [ ] **Step 3: 구현.** 훅을 만들고 `RouletteGame`이 훅을 쓰도록 바꾼다.
- [ ] **Step 4: 통과 확인.** `npm test`. 기대 결과: `RouletteGame.test.tsx`를 포함해 전부 passed
- [ ] **Step 5: 커밋.** `git commit -m "refactor(game): share held-round logic and cover the roulette UI"`

---

### Task 4: 오류 처리 다듬기 (네트워크, 뒤로 가기, 닉네임)

**Files:**
- Modify: `src/lib/errors.ts`, `src/app/(play)/games/roulette/RouletteGame.tsx`, `src/app/(play)/lobby/DailyCard.tsx`, `src/app/(play)/lobby/RescueCard.tsx`, `src/app/login/LoginButtons.tsx`, `src/app/onboarding/actions.ts`, `src/app/onboarding/OnboardingForm.tsx`
- Test: `tests/unit/errors.test.ts`, `tests/unit/LoginButtons.test.tsx` (추가), `tests/unit/OnboardingForm.test.tsx`, `tests/unit/onboarding-action.test.ts` (새 파일)

**Interfaces:**
- Produces (`src/lib/errors.ts`):
  - `type RpcError = { message: string; code?: string }`
  - `isNetworkError(e: RpcError): boolean`
    - `e.code === ""`이면 true다. postgrest-js는 fetch가 실패했을 때만 빈 `code`를 준다(`node_modules/@supabase/postgrest-js/dist/index.mjs`의 `res.catch` 경로, 메시지는 `"TypeError: Failed to fetch"` 꼴).
    - `navigator.onLine === false`여도 true다.
  - `describeError(e: RpcError): string`: 네트워크 오류면 `"인터넷 연결을 확인해 주세요."`, 아니면 `messageFor(e.message)`
  - `needsRefresh(e: RpcError): boolean`: 시그니처가 문자열에서 오류 객체로 바뀐다. 네트워크 오류면 false다. 그 밖에는 지금처럼 `not_authenticated`이거나 모르는 코드일 때 true다.
  - `messageFor(code)`와 `isKnownCode(code)`는 그대로 둔다.
  - RPC 호출부는 모두 `setError(describeError(rpcError))`와 `if (needsRefresh(rpcError)) router.refresh()`로 쓴다. `catch` 블록은 `navigator.onLine === false`면 새로고침하지 않는다.
- Produces (온보딩):
  - `type OnboardingState = { error?: string; values?: { nickname: string; age: boolean; terms: boolean } }`
  - `completeOnboarding(prev: OnboardingState, form: FormData): Promise<OnboardingState>`: 오류를 돌려줄 때 보낸 값을 `values`로 함께 돌려준다. 닉네임은 trim하기 전 원문이다.
  - 폼은 `defaultValue={state.values?.nickname ?? ""}`, `defaultChecked={state.values?.age ?? false}`처럼 그 값을 다시 채운다. React 19는 액션이 끝나면 폼을 초기화하기 때문이다.
- Produces (로그인 버튼): `pageshow` 이벤트의 `persisted`가 true면 대기 상태를 푼다. 구글 화면에서 뒤로 가기로 돌아온 경우다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `errors`
    - `treats a failed fetch as a network error`: `{ message: "TypeError: Failed to fetch", code: "" }`
      - `isNetworkError` true, `needsRefresh` false
      - `describeError` = `"인터넷 연결을 확인해 주세요."`
    - `treats being offline as a network error`: `vi.stubGlobal("navigator", { onLine: false })` 상태에서 `{ message: "permission denied", code: "42501" }` → `needsRefresh` false
    - `still refreshes on session loss`
      - `{ message: "permission denied for function play_roulette", code: "42501" }` → true
      - `{ message: "not_authenticated", code: "P0001" }` → true
      - `{ message: "too_fast", code: "P0001" }` → false
  - `LoginButtons` `re-enables the button after returning from the back-forward cache`: 응답이 오지 않는 상태로 클릭 → disabled → `window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))` → enabled
  - `OnboardingForm` `keeps what the player typed when the server rejects it`
    - `@/app/onboarding/actions`를 mock한다. 응답은 `{ error: "이미 쓰고 있는 닉네임이에요.", values: { nickname: "Nova", age: true, terms: true } }`다.
    - "Nova"를 입력하고 두 체크박스를 켠 뒤 제출한다.
    - 오류 문구가 보이고, 입력칸 값은 `"Nova"`, 체크박스 둘 다 켜져 있다.
  - `onboarding action` `returns the submitted values with the error`
    - `@/lib/supabase/server`를 mock한다. `auth.getClaims`는 claims를 주고, `rpc`는 `{ error: { message: "nickname_taken" } }`를 준다.
    - 닉네임 `" Nova "`, age `on`, terms `on`을 보낸다.
    - 기대 결과: `{ error: "이미 쓰고 있는 닉네임이에요.", values: { nickname: " Nova ", age: true, terms: true } }`
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/errors.test.ts tests/unit/LoginButtons.test.tsx tests/unit/OnboardingForm.test.tsx tests/unit/onboarding-action.test.ts`. 기대 결과: FAIL
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.** `npm test`, `npx tsc --noEmit`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "fix(ui): skip refresh when offline, survive bfcache, keep onboarding input"`

---

### Task 5: 화면 공통 정리 (베팅 바, 색, 전역 오류, 페이지 이동)

**Files:**
- Modify: `src/components/game/BetBar.tsx`, `src/app/login/page.tsx`, `src/app/onboarding/OnboardingForm.tsx`, `src/games/roulette/RouletteWheel.tsx`, `src/app/(play)/lobby/page.tsx`
- Create: `src/app/global-error.tsx`
- Test: `tests/unit/BetBar.test.tsx` (추가), `tests/unit/no-raw-hex.test.ts`, `tests/unit/play-pages-suspense.test.ts`, `tests/unit/GlobalError.test.tsx` (새 파일)

**Interfaces:**
- Produces:
  - `BetBar`에 새 prop `chipsDisabled?: boolean`(기본 false)를 더한다. 칩 4개만 잠그고 실행 버튼은 그대로 둔다. Task 11(마인즈)이 진행 중인 판 동안 쓴다.
  - `BetBar` 배치
    - 칩 4개는 `role="group" aria-label="칩 선택"` 안에 한 줄로 놓는다.
    - 베팅 표시와 실행 버튼은 다른 한 줄의 양 끝에 놓는다.
    - `md` 이상에서는 세 요소가 한 줄이다.
    - 375px에서 칩 줄과 버튼 줄이 각각 한 줄을 넘지 않는다.
  - 원시 hex 가드
    - `src/` 아래 `.ts`/`.tsx`에서 `#` 다음에 16진수 3자리나 6자리가 오는 곳을 찾는다.
    - 허용 목록은 `src/games/roulette/wheel.ts`(포켓 색) 하나로 시작한다. 게임 고유 색 파일을 더할 때만 늘린다.
    - `login/page.tsx`, `OnboardingForm.tsx`, `RouletteWheel.tsx`의 hex는 테마 토큰으로 바꾼다. SVG 속성에는 `var(--color-line)`처럼 쓴다.
  - `(play)` 페이지 가드: `src/app/(play)/**/page.tsx`마다 `<Suspense`가 있어야 한다. 데이터를 기다리는 부분을 Suspense 안에 두고 바깥 껍데기는 바로 보이게 한다. 룰렛 페이지와 같은 모양이다. 로비 페이지를 이 모양으로 바꾼다.
  - `global-error.tsx`
    - `node_modules/next/dist/docs/app/api-reference/file-conventions/error.md`의 Global Error 절을 따른다.
    - `"use client"`이고 props는 `{ error: unknown; retry: () => void }`다. `<html lang="ko"><body>`를 직접 그린다.
    - 전역 스타일이 따라오지 않으므로 `./globals.css`를 가져와 테마 클래스를 쓴다.
    - 문구와 버튼은 `src/app/error.tsx`와 같다: "문제가 생겼어요. 잠시 후 다시 시도해 주세요.", "다시 시도"(`retry()` 호출), "처음으로". 루트 레이아웃이 없는 상태이므로 "처음으로"는 `<a href="/">`로 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `BetBar` `keeps the chips on one row and the bet label beside the action`
    - "칩 선택" group 안에 버튼이 4개 있다.
    - 베팅 표시 글자의 부모 요소 안에 실행 버튼이 있고, 그 부모는 group 밖이다.
  - `BetBar` `chipsDisabled locks the chips but not the action`: 칩 4개는 disabled, 실행 버튼은 enabled
  - `no raw hex colors in src`: 허용 목록 밖의 위반(파일:줄) 목록이 `[]`
  - `every (play) page renders its data inside Suspense`: `src/app/(play)` 아래 `page.tsx`가 1개 이상 있고 모두 `<Suspense`를 포함한다.
  - `GlobalError` `renders its own document with retry and a way home`: `react-dom/server`의 `renderToStaticMarkup`으로 그린 문자열에 `lang="ko"`, "다시 시도", `href="/"`가 들어 있다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/BetBar.test.tsx tests/unit/no-raw-hex.test.ts tests/unit/play-pages-suspense.test.ts tests/unit/GlobalError.test.tsx`. 기대 결과: FAIL
- [ ] **Step 3: 구현.** 로비 페이지를 바꾸기 전에 `node_modules/next/dist/docs/`에서 `cacheComponents`와 Suspense 관련 문서를 읽는다.
- [ ] **Step 4: 통과 확인.** `npm test`, `npm run lint`, `npm run build`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "fix(ui): two-row bet bar, theme tokens, global error, instant lobby shell"`

---

### Task 6: 플링코 서버

**Files:**
- Create: `supabase/migrations/20261204000800_plinko.sql`, `src/games/plinko/rules.ts`
- Modify: `tests/db/invariants.test.ts` (M7 허용 목록에 `play_plinko`)
- Test: `tests/db/plinko.test.ts`

**Interfaces:**
- Consumes: `_begin_round`, `_settle_round`, `_random_int(n int) returns int`
- Produces:
  - `src/games/plinko/rules.ts`: `PLINKO_ROWS = 8`, `PLINKO_MULTIPLIERS = [9, 2, 1.2, 0.9, 0.5, 0.9, 1.2, 2, 9] as const` (칸 0이 맨 왼쪽)
  - `public._plinko_multiplier(p_slot int) returns numeric` (immutable): 위 표, 칸 0..8
  - `public._plinko_payout(p_bet bigint, p_slot int) returns bigint` (immutable): `floor(p_bet * _plinko_multiplier(p_slot))`
  - RPC `play_plinko(p_amount bigint) returns jsonb`
    - 반환: `{ round_id, path: int[8] (0 = 왼쪽, 1 = 오른쪽), slot: 0..8 (= path의 합), payout, multiplier, balance }`
    - 순서: `_begin_round(auth.uid(), 'plinko', p_amount)` → `_random_int(2)` 8번 → slot → payout → `_settle_round(round, payout, round(payout::numeric / p_amount, 4), { path, slot })`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `multipliers match the client table`: 칸 0..8마다 `_plinko_multiplier(slot)` = `PLINKO_MULTIPLIERS[slot]` (`@/games/plinko/rules`에서 가져온다)
  - `expected return is 253/256`: 경로 256개 전부(0..255의 비트 8개)에 대해 `_plinko_payout(100, 비트 합)`을 더하면 25,300이다.
  - `floors fractional payouts`: `_plinko_payout(101, 3)` = 90, `_plinko_payout(100, 4)` = 50
  - `rejects bad amounts before charging`: 0, −100, 99 → `bet_below_min`. 5,001 → `bet_above_max`. 잔액과 판 수는 그대로다.
  - `play_plinko settles consistently`: 온보딩한 사용자가 `play_plinko(500)` 실행
    - `path`는 0/1 8개, `slot` = path의 합
    - `payout` = `_plinko_payout(500, slot)`, `balance` = 이전 − 500 + `payout`
    - game_rounds 행이 `settled`이고 `detail`의 `path`·`slot`이 반환값과 같다.
    - ledger 합계 = 잔액
  - `anon cannot play`: `asUser(t, null, …)` → 오류, 판이 생기지 않는다.
  - M7 허용 목록에 `play_plinko`를 넣는다(함수가 생기기 전까지 실패).
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/plinko.test.ts tests/db/invariants.test.ts`. 기대 결과: FAIL
- [ ] **Step 3: 구현.** `play_plinko`는 `public, anon`에서 실행 권한을 빼고 `authenticated`에 준다.
- [ ] **Step 4: 통과 확인.** `npm test`. 기대 결과: 전부 passed
- [ ] **Step 5: 커밋.** `git commit -m "feat(db): server-side plinko"`

---

### Task 7: 플링코 화면

**Files:**
- Create: `src/games/plinko/board.ts`, `src/games/plinko/PlinkoBoard.tsx`, `src/app/(play)/games/plinko/PlinkoGame.tsx`, `src/app/(play)/games/plinko/page.tsx`
- Modify: `src/games/catalog.ts` (plinko `available: true`, `gameBySlug` 추가), `src/lib/format.ts` (`formatMultiplier` 추가)
- Test: `tests/unit/plinko-board.test.ts`, `tests/unit/PlinkoGame.test.tsx` (새 파일), `tests/unit/format.test.ts` (추가)

**Interfaces:**
- Consumes: `PLINKO_ROWS`, `PLINKO_MULTIPLIERS`, `play_plinko`의 반환형 (Task 6). `useHeldRound` (Task 3). `describeError`, `needsRefresh` (Task 4). `BetBar`, `GameFrame`, `ResultPop`, `RecentResults`
- Produces:
  - `gameBySlug(slug: GameInfo["slug"]): GameInfo` (`src/games/catalog.ts`)
  - `formatMultiplier(m: number): string` (`src/lib/format.ts`): 소수 둘째 자리까지 반올림하고, 끝의 0을 지우고, 천 단위 쉼표를 넣고, 뒤에 "×"를 붙인다. Task 9와 11도 쓴다.
  - `plinkoWaypoints(path: readonly number[]): { row: number; col: number }[]` (`src/games/plinko/board.ts`)
    - 길이는 path 길이 + 1이고, 첫 점은 `{ row: 0, col: 0 }`이다.
    - i번째 점의 col은 path 앞 i개의 합이다. 공이 지나는 자리다.
    - 화면 x좌표는 `PlinkoBoard`가 `col − row / 2`에 비례해 계산한다.
  - `DROP_MS = 2000` (`src/games/plinko/board.ts`)
  - `PlinkoBoard({ path: number[] | null; dropKey: number; onLanded(): void })`
    - `dropKey`가 바뀔 때마다 path대로 공을 떨어뜨리고, 끝나면 `onLanded`를 한 번 부른다.
    - 끝은 `RouletteWheel`처럼 타이머로 보장한다. reduced-motion이면 바로 끝낸다.
    - 핀 8줄과 받는 칸 9개를 그리고, 칸마다 `formatMultiplier`로 배율을 적는다. 공이 떨어진 칸을 강조한다.
  - `PlinkoGame({ game, minBet, maxBet })`
    - 실행 버튼 문구는 "떨어뜨리기", 베팅 표시는 `베팅 ◆ {선택한 칩}`이다.
    - RPC는 `play_plinko({ p_amount: 선택한 칩 })`이다.
    - 결과는 `useHeldRound`로 쥐었다가 `onLanded`에서 꺼낸다. 그때 잔액, `ResultPop`, 최근 결과를 반영한다. 최근 결과 라벨은 `formatMultiplier(multiplier)`, 강조는 `payout > bet`이다.
    - 잔액 부족 안내와 최소 베팅 미만일 때의 "로비에서 구제 칩 받기" 링크는 룰렛과 같다.
  - `page.tsx`: 룰렛 페이지와 같은 모양으로, `enforceAccess("/games/plinko")`와 `gameBySlug("plinko")`를 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `formatMultiplier`: 9 → `"9×"`, 1.2 → `"1.2×"`, 0.5 → `"0.5×"`, 1.125 → `"1.13×"`, 1.2857 → `"1.29×"`, 2277 → `"2,277×"`
  - `plinkoWaypoints`
    - `[1,1,0,1,0,0,1,1]` → 9개, col 순서 `[0,1,2,2,3,3,3,4,5]`
    - `[0,0,0,0,0,0,0,0]` → 마지막 col 0
  - `PlinkoGame` (`RouletteGame.test.tsx`와 같은 mock, fake timers)
    - `drops with the selected chip and shows the balance only after landing`
      - 칩 "500"을 고르고 "떨어뜨리기"를 누르면 `rpc("play_plinko", { p_amount: 500 })`가 불린다.
      - 응답 `{ round_id: "r1", path: [1,1,0,1,0,0,1,1], slot: 5, payout: 600, multiplier: 1.2, balance: 10100 }` 직후 잔액은 `10000`이다.
      - `DROP_MS` + 100ms 뒤 잔액 `10100`, ResultPop에 `+600`이 보인다.
    - `commits the settled balance when unmounted mid-drop`: 응답 직후 게임만 언마운트하면 잔액이 `10100`이 된다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/format.test.ts tests/unit/plinko-board.test.ts tests/unit/PlinkoGame.test.tsx`. 기대 결과: FAIL
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.** `npm test`, `npm run lint`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "feat(plinko): playable plinko board"`

---

### Task 8: 슬롯 서버

**Files:**
- Create: `supabase/migrations/20261204000900_slots.sql`, `src/games/slots/rules.ts`
- Modify: `tests/db/invariants.test.ts` (M7 허용 목록에 `play_slots`)
- Test: `tests/db/slots.test.ts`

**Interfaces:**
- Consumes: `_begin_round`, `_settle_round`, `_random_int`
- Produces:
  - `src/games/slots/rules.ts`
    - `type SlotSymbol = "star" | "planet" | "moon" | "comet" | "galaxy" | "blackhole"`
    - `SLOT_NAMES: Record<SlotSymbol, string>`: 별, 행성, 달, 혜성, 은하, 블랙홀
    - `SLOT_STRIP: readonly SlotSymbol[]`: "결정"의 21칸 순서
    - `SLOT_THREE_OF_A_KIND: Record<SlotSymbol, number>`: 4, 11, 20, 40, 200, 500
    - `SLOT_TWO_STARS = 1.5`
  - `public._slots_strip() returns text[]` (immutable): 같은 21칸
  - `public._slots_payout(p_bet bigint, p_reels text[]) returns bigint` (immutable)
    - 세 그림이 같으면 그 그림의 배율, 아니고 별이 정확히 2개면 1.5, 아니면 0이다.
    - 지급액은 `floor(p_bet × 배율)`이다.
  - RPC `play_slots(p_amount bigint) returns jsonb`
    - 반환: `{ round_id, stops: int[3] (0..20), reels: text[3], payout, multiplier, balance }`
    - 순서: `_begin_round(auth.uid(), 'slots', p_amount)` → 릴마다 `_random_int(21)` → `reels[i]` = 띠의 `stops[i]`번 칸 → payout → `_settle_round(round, payout, round(payout::numeric / p_amount, 4), { stops, reels })`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `strip matches the client`: `_slots_strip()` = `SLOT_STRIP`. 그림별 칸 수는 7/5/4/3/1/1이다.
  - `paytable`

    | 릴 | 베팅 | 지급 |
    |---|---|---|
    | star star star | 100 | 400 |
    | star star planet | 100 | 150 |
    | planet star star | 100 | 150 |
    | star star comet | 101 | 151 |
    | star planet moon | 100 | 0 |
    | planet planet moon | 100 | 0 |
    | planet planet planet | 100 | 1,100 |
    | moon moon moon | 100 | 2,000 |
    | comet comet comet | 100 | 4,000 |
    | galaxy galaxy galaxy | 100 | 20,000 |
    | blackhole blackhole blackhole | 5,000 | 2,500,000 |

  - `expected return and hit rate`: 21³ = 9,261개 조합 전부에 대해 `_slots_payout(100, …)`을 더하면 889,400이고, 지급이 0보다 큰 조합은 2,619개다.
  - `rejects bad amounts before charging`: 0, −100, 99 → `bet_below_min`. 5,001 → `bet_above_max`. 잔액과 판 수는 그대로다.
  - `play_slots settles consistently`: `play_slots(500)` 실행
    - `reels[i]` = `SLOT_STRIP[stops[i]]`
    - `payout` = `_slots_payout(500, reels)`, `balance` = 이전 − 500 + `payout`
    - game_rounds 행이 `settled`이고 `detail`이 반환값과 같다.
    - ledger 합계 = 잔액
  - M7 허용 목록에 `play_slots`를 넣는다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/slots.test.ts tests/db/invariants.test.ts`. 기대 결과: FAIL
- [ ] **Step 3: 구현.** 권한은 `play_plinko`와 같다.
- [ ] **Step 4: 통과 확인.** `npm test`. 기대 결과: 전부 passed
- [ ] **Step 5: 커밋.** `git commit -m "feat(db): server-side slots"`

---

### Task 9: 슬롯 화면

**Files:**
- Create: `src/games/slots/reel.ts`, `src/games/slots/SlotSymbolIcon.tsx`, `src/games/slots/SlotReels.tsx`, `src/games/slots/SlotPaytable.tsx`, `src/app/(play)/games/slots/SlotsGame.tsx`, `src/app/(play)/games/slots/page.tsx`
- Modify: `src/games/catalog.ts` (slots `available: true`, `maxMultiplier: "500×"`)
- Test: `tests/unit/slots-reel.test.ts`, `tests/unit/SlotsGame.test.tsx` (새 파일)

**Interfaces:**
- Consumes: `SLOT_STRIP`, `SLOT_NAMES`, `SLOT_THREE_OF_A_KIND`, `SLOT_TWO_STARS`, `play_slots`의 반환형 (Task 8). `useHeldRound` (Task 3). `formatMultiplier`, `gameBySlug` (Task 7). `describeError`, `needsRefresh` (Task 4)
- Produces:
  - `src/games/slots/reel.ts`
    - `REEL_STOP_MS = [1400, 1800, 2200] as const`, `SPIN_MS = 2200`
    - `nextReelPosition(prev: number, stop: number, turns: number): number`: `prev + turns × 21` 이상이면서 21로 나눈 나머지가 `stop`인 가장 작은 값. 위치는 칸 단위이고 계속 커진다.
  - `SlotSymbolIcon({ symbol: SlotSymbol })`: 그림마다 모양이 다른 SVG다. `role="img"`와 `aria-label`(한국어 이름)을 달고 테마 색만 쓴다.
  - `SlotReels({ stops: number[] | null; spinKey: number; onDone(): void })`
    - 릴 3개가 `REEL_STOP_MS`에 차례로 멈춰 `stops` 칸을 가운데 줄에 보인다.
    - 마지막 릴이 멈추면 `onDone`을 한 번 부른다. reduced-motion이면 바로 멈춘다.
  - `SlotPaytable`: 배당표 7줄(같은 그림 3개 6줄과 별 2개 1줄)을 그림과 `formatMultiplier`로 보여 준다.
  - `SlotsGame({ game, minBet, maxBet })`
    - 실행 버튼 문구는 "돌리기", RPC는 `play_slots({ p_amount: 선택한 칩 })`이다.
    - 결과 보류와 잔액 반영은 플링코와 같다.
    - 최근 결과 라벨은 `formatMultiplier(multiplier)`, 강조는 `payout > 0`이다.
  - `page.tsx`: `enforceAccess("/games/slots")`, `gameBySlug("slots")`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `nextReelPosition`
    - `(0, 5, 3)` → 68, `(68, 5, 3)` → 131
    - 여러 `prev`·`stop`에 대해 결과 ≥ `prev + 63`이고 결과 % 21 = `stop`
  - `SlotsGame` (fake timers)
    - `spins with the selected chip and reveals the result after the reels stop`
      - `rpc("play_slots", { p_amount: 100 })`가 불린다.
      - 응답 `{ round_id: "s1", stops: [0, 2, 4], reels: ["star","star","star"], payout: 400, multiplier: 4, balance: 10300 }` 직후 잔액은 `10000`이다.
      - `SPIN_MS` + 100ms 뒤 잔액 `10300`, ResultPop에 `+400`이 보인다.
    - `the paytable lists all seven wins`: 배당표에 `500×`와 `1.5×`를 포함해 7줄이 있다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/slots-reel.test.ts tests/unit/SlotsGame.test.tsx`. 기대 결과: FAIL
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.** `npm test`, `npm run lint`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "feat(slots): playable slot machine"`

---

### Task 10: 마인즈 서버

**Files:**
- Create: `supabase/migrations/20261204001000_mines.sql`
- Modify: `tests/db/invariants.test.ts` (M7 허용 목록에 `mines_cashout`, `mines_current`, `mines_reveal`, `mines_start`), `src/lib/errors.ts`, `tests/unit/errors.test.ts`
- Test: `tests/db/mines.test.ts`

**Interfaces:**
- Consumes: `_lock_player` (Task 1), `_begin_round`, `_settle_round`, `_random_int`
- Produces:
  - 테이블 `public.mines_boards`
    - 열: `round_id uuid primary key references public.game_rounds (id) on delete cascade`, `mines smallint[] not null`, `revealed smallint[] not null default '{}'`
    - RLS를 켜고 정책은 두지 않는다. `anon`, `authenticated`의 권한을 모두 뺀다.
  - 부분 유니크 인덱스 `game_rounds_one_active_mines on public.game_rounds (user_id) where game = 'mines' and status = 'active'`. 진행 중인 판 하나 규칙의 안전망이다.
  - `public._mines_payout(p_bet bigint, p_k int) returns bigint` (immutable): k가 0이면 0, 아니면 `p_bet * 13662 / ((25 − k)(24 − k)(23 − k))` (bigint 나눗셈이 곧 내림)
  - `public._mines_multiplier(p_k int) returns numeric` (immutable): k가 0이면 null, 아니면 `round(13662::numeric / ((25 − k)(24 − k)(23 − k)), 4)`
  - `public._mines_state(p_round_id uuid) returns jsonb`: 마인즈 RPC 4개가 모두 이 모양 `MinesState`를 돌려준다.

    ```
    { round_id, bet, status: 'active' | 'settled', revealed: int[] (연 순서),
      multiplier: number | null,      -- 진행 중: k칸 배율(k = 0이면 null), 끝남: 저장된 배율(지뢰면 0)
      cashout: number,                -- 진행 중: 지금 멈추면 받을 칩(k = 0이면 0), 끝남: payout
      next_multiplier: number | null, -- 진행 중이고 k < 22일 때 k+1칸 배율, 그 밖에는 null
      outcome: 'mine' | 'cashout' | 'cleared' | null,
      mines: int[] | null, hit: int | null, payout: number | null, balance: number }
    ```

    - `mines`와 `hit`는 끝난 판에서만 채운다.
    - 진행 중인 판의 `game_rounds.detail`에는 `{ "revealed": [...] }`만 쓴다. 끝날 때 detail은 `{ mines, revealed, hit, outcome }`이다.
  - RPC `mines_start(p_amount bigint) returns jsonb`
    1. `_lock_player(auth.uid())`
    2. 이 사용자에게 진행 중인 마인즈 판이 있으면 `mines_in_progress`
    3. `_begin_round(uid, 'mines', p_amount)`
    4. 서로 다른 칸 3개를 `_random_int(25)`로 뽑는다. 겹치면 다시 뽑는다. 보드를 저장한다.
    5. `_mines_state`를 돌려준다.
  - RPC `mines_reveal(p_round_id uuid, p_cell int) returns jsonb`
    1. `_lock_player(uid)`
    2. 판을 `for update`로 잠근다. 이 사용자의 마인즈 판이 아니거나 `active`가 아니면 `round_not_active`다. 남의 판도 같은 코드다.
    3. 칸이 null이거나 0..24 밖이면 `mines_invalid_cell`
    4. 보드를 `for update`로 잠근다. 이미 연 칸이면 `mines_already_revealed`
    5. revealed에 칸을 더하고 결과를 나눈다.
       - 지뢰: `_settle_round(round, 0, 0, { mines, revealed, hit: cell, outcome: 'mine' })`
       - 안전하고 22번째 칸: `_settle_round(round, _mines_payout(bet, 22), _mines_multiplier(22), { …, outcome: 'cleared' })`
       - 그 밖의 안전한 칸: `game_rounds.detail`의 revealed를 갱신한다.
    6. `_mines_state`를 돌려준다.
  - RPC `mines_cashout(p_round_id uuid) returns jsonb`
    - 잠금과 소유 확인은 `mines_reveal`의 1~2와 같다.
    - 연 칸이 0개면 `mines_nothing_revealed`
    - `_settle_round(round, _mines_payout(bet, k), _mines_multiplier(k), { …, outcome: 'cashout' })` 뒤 `_mines_state`를 돌려준다.
  - RPC `mines_current() returns jsonb`: uid가 null이면 `not_authenticated`. 진행 중인 마인즈 판이 있으면 그 `_mines_state`, 없으면 SQL null
  - `src/lib/errors.ts`의 새 코드

    | 코드 | 문구 |
    |---|---|
    | `mines_in_progress` | 진행 중인 판이 있어요. 이어서 해 주세요. |
    | `mines_invalid_cell` | 열 수 없는 칸이에요. |
    | `mines_already_revealed` | 이미 연 칸이에요. |
    | `mines_nothing_revealed` | 한 칸 이상 열어야 멈출 수 있어요. |

- [ ] **Step 1: 실패하는 테스트 작성.** 지뢰 위치는 슈퍼유저로 `mines_boards`를 읽어 고른다. 베팅은 100칩이다.
  - `multiplier ladder matches the spec`
    - `_mines_multiplier`: 1 → 1.1250, 2 → 1.2857, 3 → 1.4786, 22 → 2277.0000
    - `_mines_payout`: (100, 1) → 112, (100, 22) → 227,700, (5000, 22) → 11,385,000, (100, 0) → 0
  - `start charges the bet and hides the mines`
    - 잔액이 100 줄어든다.
    - 반환: `status` active, `revealed` [], `cashout` 0, `multiplier` null, `next_multiplier` 1.125, `mines` null
    - 보드에는 0..24 안의 서로 다른 칸 3개가 있다.
    - game_rounds의 `detail` = `{"revealed": []}`
  - `players cannot read the board`: `asUser`로 `select * from mines_boards` → permission denied. `has_table_privilege('authenticated', 'public.mines_boards', 'SELECT')` = false
  - `one active round at a time`: 두 번째 `mines_start` → `mines_in_progress`, 잔액 그대로
  - `revealing safe cells raises the cash-out`: 안전한 칸 2개를 연다.
    - `revealed` [a, b], `multiplier` 1.2857, `cashout` 128, `next_multiplier` 1.4786
    - `detail`에는 revealed만 있다.
  - `the same cell twice is rejected`: `mines_already_revealed`, 상태는 그대로다.
  - `hitting a mine loses the bet and reveals the board`
    - `status` settled, `outcome` mine, `payout` 0, `hit` = 그 칸, `mines` = 보드의 3칸
    - 잔액은 시작 때 빠진 그대로이고, 원장에 payout 행이 없다.
    - 이후 `mines_reveal`과 `mines_cashout`은 `round_not_active`다.
  - `cash-out pays once`: 안전한 칸 1개 후 멈추기 → `payout` 112, 잔액 +112. 두 번째 멈추기 → `round_not_active`. 원장의 payout 행은 1개다.
  - `cash-out needs at least one revealed cell`: `mines_nothing_revealed`
  - `clearing all 22 safe cells pays out automatically`: 22번째 안전한 칸에서 `status` settled, `outcome` cleared, `payout` 227,700
  - `cannot touch another player's round`: 다른 사용자가 reveal/cashout → `round_not_active`. 보드와 두 사람의 잔액은 그대로다.
  - `bad cells are rejected`: −1, 25, null → `mines_invalid_cell`
  - `rejects bad amounts before charging`: 0, 99 → `bet_below_min`. 5,001 → `bet_above_max`. 판이 생기지 않는다.
  - `mines_current resumes the active round`
    - 진행 중이면 같은 `round_id`와 `revealed`를 돌려주고, `mines`는 null이다.
    - 판이 끝난 뒤에는 null이다.
    - anon은 오류다.
  - `ledger stays consistent`: 위 흐름 뒤 ledger 합계 = 잔액
  - `errors`: 새 코드 4개의 문구. `needsRefresh({ message: "mines_in_progress", code: "P0001" })`는 false다.
  - M7 허용 목록에 마인즈 RPC 4개를 넣는다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/mines.test.ts tests/db/invariants.test.ts tests/unit/errors.test.ts`. 기대 결과: FAIL
- [ ] **Step 3: 구현.** 잠금 순서는 프로필 → 판 → 보드다("결정" 참고). 권한은 `play_plinko`와 같다.
- [ ] **Step 4: 통과 확인.** `npm test`. 기대 결과: 전부 passed
- [ ] **Step 5: 커밋.** `git commit -m "feat(db): server-side mines with a hidden board"`

---

### Task 11: 마인즈 화면

**Files:**
- Create: `src/games/mines/types.ts`, `src/games/mines/MinesBoard.tsx`, `src/app/(play)/games/mines/MinesGame.tsx`, `src/app/(play)/games/mines/page.tsx`
- Modify: `src/games/catalog.ts` (mines `available: true`)
- Test: `tests/unit/MinesBoard.test.tsx`, `tests/unit/MinesGame.test.tsx` (새 파일)

**Interfaces:**
- Consumes: `MinesState` 모양과 마인즈 RPC 4개, 새 오류 코드 (Task 10). `BetBar`의 `chipsDisabled` (Task 5). `formatMultiplier`, `gameBySlug` (Task 7). `describeError`, `needsRefresh` (Task 4)
- Produces:
  - `type MinesState` (`src/games/mines/types.ts`): Task 10의 JSON 모양 그대로다. 숫자는 `number`, `round_id`는 `string`이다.
  - `MinesBoard({ state: MinesState | null; onReveal(cell: number): void; disabled: boolean })`
    - 5×5 버튼이다. 칸 번호는 왼쪽 위가 0이고, 행 우선으로 센다.
    - 접근 가능한 이름은 `"{행}행 {열}열"`(1부터)이다. 연 칸에는 상태를 덧붙인다: 안전한 칸 "안전", 지뢰 "지뢰", 판을 끝낸 지뢰 "터진 지뢰" (예: "2행 3열 안전").
    - 진행 중인 판에서 아직 안 연 칸만 누를 수 있다. `disabled`면 모두 잠긴다.
  - `MinesGame({ game, minBet, maxBet, initial: MinesState | null })`
    - **판이 없거나 끝난 상태**: 칩을 고를 수 있다. 실행 버튼은 "시작하기"이고 `mines_start({ p_amount: 선택한 칩 })`를 부른다. 잔액은 응답의 `balance`로 바로 바꾼다.
    - **진행 중**
      - 칩을 잠근다(`chipsDisabled`).
      - 칸을 누르면 `mines_reveal({ p_round_id, p_cell })`을 부른다. 요청 중에는 칸과 버튼을 모두 잠근다.
      - 실행 버튼은 연 칸이 없으면 "멈추기"(disabled), 있으면 `멈추기 ◆ {cashout}`이고 `mines_cashout({ p_round_id })`를 부른다.
      - 베팅 표시는 `베팅 ◆ {bet} · 다음 {formatMultiplier(next_multiplier)}`다. `next_multiplier`가 null이면 앞부분만 쓴다.
    - **판이 끝나면**(지뢰, 멈추기, 전부 열기)
      - 잔액을 바꾸고 `ResultPop`에 payout을 띄운다. 0이면 "다음 기회에"다.
      - 최근 결과 라벨은 지뢰면 "지뢰", 아니면 `formatMultiplier(multiplier)`다. 강조는 `payout > 0`이다.
      - 보드는 지뢰 위치를 보여 준 채 다음 시작까지 둔다.
    - `mines_in_progress`를 받으면 `mines_current()`로 진행 중인 판을 불러와 이어서 한다. `round_not_active`를 받으면 `mines_current()`로 다시 맞춘다. null이면 판이 없는 상태가 된다.
    - 연출 보류가 없으므로 `useHeldRound`는 쓰지 않는다.
  - `page.tsx`: Suspense 안에서 `enforceAccess("/games/mines")`를 부르고, 서버 클라이언트로 `rpc("mines_current")`를 읽어 `initial`로 넘긴다. 오류면 throw해서 `error.tsx`가 받는다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `MinesBoard` `labels cells by row and column and only lets hidden cells be pressed`
    - 진행 중, `revealed` [7] → "2행 3열 안전"은 disabled, "1행 1열"은 enabled이고 누르면 `onReveal(0)`
    - 끝난 판, `mines` [3, 7, 12], `hit` 7 → "1행 4열 지뢰", "2행 3열 터진 지뢰", "3행 3열 지뢰"가 있고 모든 칸이 disabled
  - `MinesGame` (`RouletteGame.test.tsx`와 같은 mock)
    - `starting charges the bet and locks the chips`: "시작하기" → `rpc("mines_start", { p_amount: 100 })` → 잔액 `9900`, 칩 버튼 4개 disabled, "멈추기" disabled
    - `a safe reveal offers the server's cash-out amount`: reveal 응답 `revealed` [7], `cashout` 112, `next_multiplier` 1.2857 → "2행 3열 안전", 버튼 "멈추기 ◆ 112", 베팅 표시에 "다음 1.29×"
    - `hitting a mine ends the round and shows every mine`: 응답 settled / mine / `mines` [3, 7, 12] / `hit` 7 / `payout` 0 → 지뢰 3칸 표시, ResultPop "다음 기회에", 실행 버튼 "시작하기", 칩 다시 enabled
    - `cashing out pays and updates the balance`: 응답 settled / cashout / `payout` 112 / `balance` 10012 → 잔액 `10012`, ResultPop `+112`
    - `resumes the round passed in from the server`: `initial`이 진행 중이고 `revealed` [0, 1]이면 두 칸이 "안전"이고, 칩은 잠기고, 버튼은 "멈추기 ◆ {cashout}"
    - `loads the current round when the server says one is in progress`: 시작 → `mines_in_progress` 오류 → `rpc("mines_current")`가 불리고 그 판이 보인다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/MinesBoard.test.tsx tests/unit/MinesGame.test.tsx`. 기대 결과: FAIL
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.** `npm test`, `npm run lint`, `npm run build`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "feat(mines): playable mines board with resume"`

---

### Task 12: 개발 DB 반영과 실제 흐름 확인

**Files:**
- Modify: `docs/setup.md` (점검 목록)
- DB: 개발 Supabase 프로젝트에 마이그레이션 0600~1000 적용

- [ ] **Step 1: 전체 확인.** `npm test`, `npm run lint`, `npm run build`. 기대 결과: 전부 통과
- [ ] **Step 2: 마이그레이션 적용.**
  - Supabase MCP `apply_migration`으로 0600, 0700, 0800, 0900, 1000을 순서대로 적용한다. name은 파일 이름에서 번호 뒤 부분이다(예: `lock_order`).
  - 적용 뒤 `supabase_migrations.schema_migrations`의 version을 파일 번호로 맞춘다(1차 R38과 같은 방식).
  - `list_migrations`로 10개 모두 파일과 같은 번호인지 확인한다.
- [ ] **Step 3: 보안 advisor.** `get_advisors`(security)를 실행한다. 새 경고가 없어야 한다. `mines_boards`의 "RLS enabled, no policy"는 의도한 것이다(클라이언트가 읽으면 안 되는 테이블).
- [ ] **Step 4: 점검 목록 갱신.** `docs/setup.md`에 다음을 더한다.
  - 플링코: 떨어뜨리면 공이 경로대로 내려가 강조된 칸에 멈추고, 그 뒤에 잔액이 바뀐다.
  - 슬롯: 릴이 차례로 멈춘 뒤에 결과와 잔액이 바뀐다. 배당표가 보인다.
  - 마인즈: 시작하면 베팅이 빠지고, 칸을 열 때마다 "멈추기 ◆ 금액"이 오른다. 지뢰를 열면 지뢰 3개가 모두 보인다. 진행 중에 로비로 나갔다 오면 이어서 한다.
  - 휴대폰 너비(375px)에서 네 게임의 베팅 바가 칩 한 줄, 베팅 표시와 버튼 한 줄로 보인다.
  - 개발자 도구에서 네트워크를 끊고 실행하면 "인터넷 연결을 확인해 주세요."가 뜨고 화면이 새로고침되지 않는다.
- [ ] **Step 5: 실제 흐름 확인.**
  - `npm run dev`로 띄운 브라우저에서 위 목록과 1차 목록을 확인한다.
  - SQL로 원장 합계와 잔액이 어긋난 행이 0개인지 확인한다.
  - 진행 중인 마인즈 판의 `detail`에 `mines` 키가 없는지 확인한다.
- [ ] **Step 6: 커밋.** `git commit -m "docs: add plinko, slots and mines to the manual checklist"`
