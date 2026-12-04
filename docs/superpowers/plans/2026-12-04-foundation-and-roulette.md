# 1차 계획: 기반 + 룰렛 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 구글·카카오로 로그인하고 온보딩을 마친 사람이 출석·구제 칩을 받고, 서버가 판정하는 룰렛을 실제 칩으로 플레이할 수 있는 사이트를 만든다.

**Architecture:** Next.js(App Router) 화면과 Supabase로 구성한다. 칩을 바꾸는 모든 일은 Postgres의 `SECURITY DEFINER` 함수 안에서 한 트랜잭션으로 처리하고, 브라우저는 테이블에 쓸 권한이 없다. DB 함수는 PGlite(브라우저·Node용 Postgres)로 로컬에서 테스트한다. 이 컴퓨터에 Docker가 없어 `supabase start`를 쓸 수 없기 때문이다.

**Tech Stack:** Next.js (최신, App Router, TypeScript strict), Tailwind CSS v4, `@supabase/supabase-js`, `@supabase/ssr`, Supabase CLI(`supabase` devDependency), Vitest, `@electric-sql/pglite`, Testing Library + jsdom, npm. 개발 환경은 Node 26, npm 11, Windows.

**Spec:** `docs/superpowers/specs/2026-12-04-play-money-casino-design.md`

### 전체 로드맵 (이 문서는 1번)

1. **기반 + 룰렛 (이 계획)**: 프로젝트 골격, DB 스키마·경제 함수, 로그인·온보딩, 로비, 게임 공통 틀, 룰렛
2. 플링코·슬롯·마인즈
3. 주간 랭킹(pg_cron 스냅샷 포함), `/ranking`, `/me`(전적·칩 내역·닉네임 변경·탈퇴와 재가입 차단 해시 기록)
4. 쇼케이스 스크롤 첫 화면(Three.js 블랙홀), `/intro`, 저사양 정지 이미지
5. 운영·출시: 약관·개인정보처리방침 페이지, 링크 미리보기(OG), 오류 감시, Vercel 배포, 유료 플랜 전환, 관리자 잔액 정정 함수(`admin_adjust`)와 운영 SQL 문서

## Global Constraints

- 현금 충전, 환전, 회원 간 칩 이동 기능과 그 우회로를 만들지 않는다.
- 칩 잔액·원장·게임 기록은 `SECURITY DEFINER` 함수만 바꾼다. `anon`과 `authenticated` 역할에는 테이블 INSERT/UPDATE/DELETE 권한이 없다.
- 난수는 `extensions.gen_random_bytes`만 쓴다. `random()`은 금지다.
- 배율 = 돌려받는 총액 ÷ 베팅액이며 원금을 포함한다. 소수가 나오면 지급액은 내림(floor)한다(스펙이 빌더에게 맡긴 부분의 결정).
- 하루와 주의 경계는 `Asia/Seoul` 기준이다.
- 설정값은 `app_settings`에서 읽고 코드에 고정하지 않는다. 초기값:

  | 키 | 값 |
  |---|---|
  | `min_bet` | 100 |
  | `max_bet` | 5000 |
  | `signup_bonus` | 10000 |
  | `daily_base` | 1000 |
  | `daily_step` | 100 |
  | `daily_max` | 2000 |
  | `rescue_amount` | 500 |
  | `rescue_cooldown` | `1 hour` |
  | `min_bet_interval` | `300 milliseconds` |

- 칩 버튼은 100 / 500 / 1,000 / 5,000 네 개다.
- DB 함수의 오류는 `raise exception using message = '<code>'`로 낸다. 코드 목록은 Task 6의 `messageFor` 표가 기준이다.
- UI는 한국어만 쓴다.
- 색: 배경 `#050505`, 글자 `#ece6dc`, 포인트 `#e9c27a`, 보조 글자 `#a59c8e`, 선 `#1c1915`
- 글꼴: Cormorant Garamond(영문 제목), Noto Serif KR(한글 제목), Manrope(영문 본문), Pretendard(한글 본문), IBM Plex Mono(숫자·라벨)
- 사이트 이름은 임시로 `HORIZON`, 화폐 이름은 `칩`이다.
- 레퍼런스 사이트의 이름(VOIDEN), 문구, 이미지, 코드를 쓰지 않는다.
- 비밀값은 git에 올리지 않는다. `.env*.local`은 무시 목록에 넣고, service role 키는 프론트엔드 코드에 절대 넣지 않는다.

## Review Focus

1. **연타와 중복 요청**: "돌리기"를 빠르게 두 번 누르면 두 번째 요청은 `too_fast`로 거절되고, 잔액은 음수가 되지 않는다. 테스트는 Task 3에 있다.
2. **출석 날짜 경계**: 한국 시간 23:59와 다음 날 00:01은 서로 다른 날이고, UTC 자정(한국 09:00)은 날짜가 바뀌는 시점이 아니다. 테스트는 Task 3(`_kst_date`)과 Task 4(`_daily_amount`)에 있다.
3. **로그인이 풀린 상태의 요청**: 세션이 만료된 채 RPC를 부르면 거절되고, 화면은 로그인으로 보낸다. 테스트는 Task 4(anon 거절)와 Task 6(`resolveAccess`)에 있다.
4. **닉네임 경계값**: 앞뒤 공백, 이모지, 대소문자만 다른 중복("Nova"와 "nova"), 금칙어가 가운데 섞인 경우. 테스트는 Task 4에 있다.
5. **잘못된 룰렛 요청**: 음수·0·소수 금액, 범위 밖 숫자, 모르는 베팅 종류, 21개 이상의 베팅, 총액 초과는 모두 칩을 빼기 전에 거절된다. 테스트는 Task 5에 있다.

---

### Task 1: 프로젝트 골격과 저장소

**Files:**
- Create: Next.js 앱 일체(`package.json`, `src/app/*`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`)
- Create: `vitest.config.ts`, `tests/unit/smoke.test.ts`, `.gitignore`, `.env.example`, `supabase/config.toml`(`supabase init`으로 생성)

**Interfaces:**
- Produces:
  - npm 스크립트 `dev`, `build`, `lint`, `test`(= `vitest run`)
  - 경로 별칭 `@/*` → `src/*`

- [ ] **Step 1: 앱 생성.** `E:\claude\web`에 `npx create-next-app@latest . --ts --app --tailwind --eslint --src-dir --import-alias "@/*" --use-npm`를 실행한다. 이미 있는 `docs/`, `.superpowers/`는 그대로 둔다.
- [ ] **Step 2: 개발 의존성 설치.** `npm i -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @electric-sql/pglite supabase`를 설치하고, `npm i @supabase/supabase-js @supabase/ssr pretendard`를 설치한다.
- [ ] **Step 3: Vitest 설정.** `vitest.config.ts`의 기본 environment는 `node`로 둔다. 컴포넌트 테스트는 파일 맨 위에 `// @vitest-environment jsdom`을 쓴다. `@` 별칭을 연결하고, include는 `tests/**/*.test.ts?(x)`로 한다.
- [ ] **Step 4: 스모크 테스트.** `tests/unit/smoke.test.ts`에 `expect(1 + 1).toBe(2)`를 쓰고 `npm test`를 실행한다. 기대 결과: 1 passed.
- [ ] **Step 5: Supabase 폴더.** `npx supabase init`을 실행해 `supabase/config.toml`을 만든다.
- [ ] **Step 6: 무시 목록과 환경 변수 예시.**
  - `.gitignore`에 `node_modules`, `.next`, `.env*.local`, `.superpowers/`, `supabase/.temp`, `supabase/.branches`가 들어 있는지 확인한다.
  - `.env.example`에는 값 없이 `NEXT_PUBLIC_SUPABASE_URL=`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=`만 둔다.
- [ ] **Step 7: 확인.** `npm run build`와 `npm run lint`를 실행한다. 기대 결과: 둘 다 오류 없음.
- [ ] **Step 8: git 시작과 첫 커밋.** `git init -b main` 후 `git add -A`, 그리고 `git commit -m "chore: scaffold Next.js app with Supabase and Vitest tooling"`.
- [ ] **Step 9: GitHub 저장소.** 사용자가 정한 공개 범위(`--public` 또는 `--private`)로 `gh repo create <이름> --source . --push`를 실행한다. 사용자가 공개 범위와 이름을 정하지 않았다면 이 단계는 건너뛰고 보고한다.

---

### Task 2: DB 테스트 환경과 핵심 스키마

**Files:**
- Create: `supabase/migrations/20261204000100_core_schema.sql`
- Create: `tests/db/bootstrap.sql`, `tests/db/supabase-grants.sql`, `tests/db/harness.ts`
- Test: `tests/db/schema.test.ts`

**Interfaces:**
- Produces (`tests/db/harness.ts`):
  ```ts
  export type TestDb = { query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>; close(): Promise<void> };
  export async function createTestDb(): Promise<TestDb>;            // bootstrap → supabase-grants → migrations(파일명 순), 마지막에 min_bet_interval을 0으로
  export async function createUser(t: TestDb, opts?: { provider?: string; providerId?: string }): Promise<string>; // auth.users + auth.identities, uuid 반환
  export async function asUser<T>(t: TestDb, uid: string | null, sql: string, params?: unknown[]): Promise<T[]>;   // 트랜잭션 안에서 set local role(authenticated|anon) + request.jwt.claim.sub
  export async function onboardDirect(t: TestDb, uid: string, nickname: string, balance: number): Promise<void>;   // 테스트용: 슈퍼유저로 닉네임·onboarded_at·balance를 설정하고, balance > 0이면 같은 금액의 ledger `signup_bonus` 행도 넣는다(원장 합 = 잔액 유지)
  ```
- Produces (스키마, 이후 모든 Task가 사용):
  - `public.app_settings`: 단일 행(`id smallint primary key check (id = 1)`). 열은 Global Constraints의 키와 같은 이름이고, `min_bet_interval`·`rescue_cooldown`은 `interval`, 나머지는 `integer`다.
  - `public.profiles`:
    `id uuid pk references auth.users on delete cascade`, `nickname text`(`unique index on lower(nickname)`), `balance bigint not null default 0 check (balance >= 0)`, `onboarded_at timestamptz`, `is_banned boolean not null default false`, `daily_streak int not null default 0`, `last_daily_date date`, `last_rescue_at timestamptz`, `last_bet_at timestamptz`, `created_at timestamptz not null default now()`
  - `public.ledger`:
    `id bigint generated always as identity pk`, `user_id uuid not null references profiles on delete cascade`, `kind text not null check (kind in ('signup_bonus','daily','rescue','bet','payout','admin_adjust'))`, `amount bigint not null`(베팅은 음수), `balance_after bigint not null`, `round_id uuid`, `created_at timestamptz not null default now()`
  - `public.game_rounds`:
    `id uuid pk default gen_random_uuid()`, `user_id uuid not null references profiles on delete cascade`, `game text not null check (game in ('roulette','plinko','slots','mines'))`, `bet bigint not null`, `payout bigint`, `multiplier numeric(12,4)`, `status text not null check (status in ('active','settled'))`, `detail jsonb`, `created_at`, `settled_at`
  - `public.banned_words(word text pk)`: 초기값 `'관리자'`, `'운영자'`, `'admin'`, `'gm'`
  - 트리거 `on_auth_user_created`: `auth.users`에 행이 생기면 `profiles`에 잔액 0, 닉네임 null 행을 만든다.
  - RLS를 모든 테이블에 켠다.
    - SELECT 정책: `profiles`·`ledger`·`game_rounds`는 본인 것만(`auth.uid()`), `app_settings`는 `authenticated` 전체
    - `anon`과 `authenticated`에서 모든 테이블의 insert/update/delete 권한을 revoke한다. `anon`은 select도 revoke한다.

- [ ] **Step 1: bootstrap 작성.** `tests/db/bootstrap.sql`에서 Supabase 환경을 흉내 낸다.
  - schema `auth`
  - `auth.users(id uuid pk, email text, created_at timestamptz default now())`
  - `auth.identities(id uuid pk default gen_random_uuid(), user_id uuid references auth.users on delete cascade, provider text not null, provider_id text not null)`
  - `auth.uid()` = `nullif(current_setting('request.jwt.claim.sub', true), '')::uuid`
  - 역할 `anon`, `authenticated`, `service_role` (DO 블록으로 없을 때만 생성)
  - schema `extensions`와 `create extension pgcrypto with schema extensions`

  `tests/db/supabase-grants.sql`에서는 Supabase 기본값을 흉내 낸다. `grant usage on schema public`을 실행하고, `alter default privileges in schema public grant all on tables, sequences, functions to anon, authenticated`로 앞으로 만들어질 객체에 권한을 준다. 마이그레이션 **전에** 실행해야, 마이그레이션의 revoke가 실제로 효과가 있는지 테스트로 확인할 수 있다.
- [ ] **Step 2: harness 작성.** PGlite를 `extensions: { pgcrypto }`(`@electric-sql/pglite/contrib/pgcrypto`)로 띄운다. 설치된 PGlite에 pgcrypto contrib가 없으면 여기서 멈추고 보고한다.
- [ ] **Step 3: 실패하는 테스트 작성** (`tests/db/schema.test.ts`)
  - `new auth user gets a profile with zero balance`: `createUser` → `profiles.balance === 0`, `nickname === null`
  - `user reads only own profile`: 두 사용자 생성 → `asUser(a, 'select id from profiles')`가 a의 행 1개만 반환
  - `user cannot update own balance`: `asUser(a, 'update profiles set balance = 999999 where id = $1', [a])`가 `/permission denied/`로 reject
  - `user cannot insert ledger rows`: ledger insert가 `/permission denied/`로 reject
  - `anon cannot read profiles`: `asUser(null, 'select * from profiles')`가 `/permission denied/`로 reject
  - `authenticated reads app_settings`: `max_bet === 5000`, `signup_bonus === 10000`
- [ ] **Step 4: 실패 확인.** `npx vitest run tests/db/schema.test.ts`. 기대 결과: FAIL (테이블 없음)
- [ ] **Step 5: 마이그레이션 작성.** 위 Produces 그대로 `20261204000100_core_schema.sql`을 쓴다.
- [ ] **Step 6: 통과 확인.** 같은 명령을 실행한다. 기대 결과: 6 passed
- [ ] **Step 7: 커밋.** `git commit -m "feat(db): core schema with RLS and PGlite test harness"`

---

### Task 3: 경제 공통 함수 (내부용)

**Files:**
- Create: `supabase/migrations/20261204000200_economy_core.sql`
- Test: `tests/db/economy.test.ts`

**Interfaces:**
- Consumes: Task 2 스키마, `createTestDb`, `createUser`, `onboardDirect`
- Produces (모두 `security definer`, `set search_path = ''`. `public`·`anon`·`authenticated`에서 execute를 revoke한다):
  - `public._kst_date(p_ts timestamptz) returns date` (immutable)
  - `public._random_int(p_max int) returns int`: [0, p_max) 범위의 균등 난수
  - `public._begin_round(p_uid uuid, p_game text, p_bet bigint) returns uuid`: 라운드 id를 반환한다. 오류 코드는 확인 순서대로 다음과 같다.
    `not_authenticated`(p_uid null) → `not_onboarded` → `banned` → `bet_below_min` → `bet_above_max` → `too_fast`(`now() - last_bet_at < min_bet_interval`) → `insufficient_balance`
    성공하면 프로필 행을 `for update`로 잠근 뒤 잔액에서 베팅액을 빼고, ledger에 `bet`(음수), game_rounds에 `active` 행을 넣고, `last_bet_at = now()`로 설정한다.
  - `public._settle_round(p_round_id uuid, p_payout bigint, p_multiplier numeric, p_detail jsonb) returns bigint`: 새 잔액을 반환한다.
    활성 라운드가 아니면 `round_not_active`. `p_payout > 0`이면 잔액에 더하고 ledger에 `payout`을 넣는다. 라운드를 `settled`로 바꾸고 `payout`, `multiplier`, `detail`, `settled_at`을 채운다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `kst date rolls over at 15:00 UTC`: `_kst_date('2026-12-04 14:59:59+00') = '2026-12-04'`, `_kst_date('2026-12-04 15:00:00+00') = '2026-12-05'`
  - `random int stays in range and covers it`: `_random_int(37)`을 5,000번 → 모든 값이 0..36이고 37개 값이 모두 한 번 이상 나온다.
  - `begin round deducts bet and logs it`: 잔액 10,000에서 500을 걸면 잔액 9,500, ledger `bet` −500(`balance_after` 9,500), 라운드 `active`
  - `begin round rejects invalid bets without touching balance`: 아래 각 경우에 해당 코드로 reject되고 잔액이 그대로다.
    - 50 → `bet_below_min`
    - 5,100 → `bet_above_max`
    - 잔액 300에서 500 → `insufficient_balance`
    - `is_banned = true` → `banned`
    - 온보딩 전 → `not_onboarded`
  - `rejects second bet inside min_bet_interval`: `min_bet_interval = '1 hour'`로 바꾼 뒤 두 번째 호출 → `too_fast`
  - `settle credits payout once`: 정산 후 잔액 = 9,500 + 1,000, ledger에 `payout` +1,000 한 줄, 같은 라운드를 다시 정산하면 `round_not_active`
  - `zero payout writes no payout row`
  - `ledger sum equals balance`: `onboardDirect`(잔액 10,000) 후 베팅·정산을 여러 번 해도 `sum(amount) = balance`
  - `authenticated cannot call internal functions`: `asUser(a, 'select public._begin_round(...)')`가 `/permission denied/`로 reject
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/economy.test.ts`. 기대 결과: FAIL
- [ ] **Step 3: 구현.** `_random_int`는 편향 없는 거절 샘플링으로 만든다.
  ```sql
  -- limit = 2^32 - (2^32 % p_max); loop: x := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint; exit when x < limit; return x % p_max
  ```
- [ ] **Step 4: 통과 확인.** 같은 명령을 실행한다. 기대 결과: 전부 passed
- [ ] **Step 5: 커밋.** `git commit -m "feat(db): bet/settle primitives with rate limit, ban and KST date"`

---

### Task 4: 온보딩, 출석, 구제, 내 상태

**Files:**
- Create: `supabase/migrations/20261204000300_onboarding_rewards.sql`
- Test: `tests/db/onboarding.test.ts`, `tests/db/rewards.test.ts`

**Interfaces:**
- Consumes: Task 3 내부 함수
- Produces:
  - `public.deleted_identities(identity_hash text pk, deleted_at timestamptz not null default now())`: RLS를 켜고 정책은 두지 않는다. 기록은 3차 계획에서 한다.
  - 내부 함수 `public._identity_hash(p_uid uuid) returns text`: `auth.identities`의 첫 행(`order by id`)으로 `encode(extensions.digest(provider || ':' || provider_id, 'sha256'), 'hex')`를 계산한다.
  - 내부 함수 `public._daily_amount(p_last date, p_streak int, p_today date, out amount int, out streak int)`: `p_last = p_today`이면 `already_claimed`. `p_last = p_today - 1`이면 streak+1, 아니면 1. `amount = least(daily_base + (streak-1)*daily_step, daily_max)`
  - RPC (`authenticated`에만 execute grant):
    - `complete_onboarding(p_nickname text, p_age_confirmed boolean, p_terms_agreed boolean) returns bigint`: 잔액을 반환한다.
      닉네임은 `btrim` 후 검사한다. 오류는 확인 순서대로 `not_authenticated` → `already_onboarded` → `consent_required`(둘 중 하나라도 false) → `nickname_length`(`char_length` 2~12 밖) → `nickname_chars`(`'^[가-힣A-Za-z0-9_]+$'` 불일치) → `nickname_banned`(금칙어가 대소문자 무시 부분 문자열로 포함) → `nickname_taken`
      성공하면 `onboarded_at = now()`, 닉네임을 저장한다. `_identity_hash`가 `deleted_identities`에 없을 때만 `signup_bonus`를 지급하고 ledger `signup_bonus`를 남긴다.
    - `claim_daily() returns jsonb`: `{ amount, streak, balance }`를 반환한다. ledger `daily`를 남기고, `last_daily_date`와 `daily_streak`를 갱신한다.
    - `claim_rescue() returns jsonb`: `{ amount, balance }`를 반환한다.
      `balance >= min_bet`이면 `rescue_not_needed`. 쿨다운 중이면 `rescue_cooldown`이고, `detail`에 다음 가능 시각(ISO 8601)을 넣는다. 성공하면 ledger `rescue`를 남기고 `last_rescue_at = now()`로 설정한다.
    - `get_my_status() returns jsonb`: 키는 `balance`, `nickname`, `onboarded`, `daily_claimed_today`, `daily_streak`, `next_daily_amount`, `rescue_available`, `rescue_available_at`, `min_bet`, `max_bet`이다.
      `next_daily_amount`는 오늘 받았으면 내일 연속 출석 시 받을 금액, 아니면 오늘 받을 금액이다. `rescue_available_at`은 쿨다운 중일 때 그 시각이고, 아니면 null이다.

- [ ] **Step 1: 실패하는 테스트 작성** (`onboarding.test.ts`)
  - `onboarding grants signup bonus`: 잔액 10,000, ledger `signup_bonus` +10,000
  - `nickname rules`: 아래 각 입력이 해당 코드로 reject된다.

    | 입력 | 코드 |
    |---|---|
    | `' a '` | `nickname_length` |
    | `'abcdefghijklm'` (13자) | `nickname_length` |
    | `'nova🌟'` | `nickname_chars` |
    | `'나는운영자다'` | `nickname_banned` |
    | `'ADMIN1'` | `nickname_banned` |

  - `nickname uniqueness ignores case`: 사용자 a가 `'Nova'`로 가입한 뒤 사용자 b의 `'nova'` → `nickname_taken`
  - `trims surrounding spaces`: `'  별먼지  '` → 저장된 닉네임 `'별먼지'`
  - `consent required`: `(…, true, false)` → `consent_required`
  - `cannot onboard twice` → `already_onboarded`
  - `rejoin with deleted identity gets no bonus`: `deleted_identities`에 해당 해시를 넣고 온보딩 → 잔액 0, `signup_bonus` 행 없음
- [ ] **Step 2: 실패하는 테스트 작성** (`rewards.test.ts`)
  - `_daily_amount table`:

    | 입력 (p_last, p_streak, p_today) | 결과 |
    |---|---|
    | (null, 0, d) | (1000, 1) |
    | (d−1, 1, d) | (1100, 2) |
    | (d−1, 10, d) | (2000, 11) |
    | (d−1, 11, d) | (2000, 12) |
    | (d−2, 5, d) | (1000, 1) |
    | (d, 3, d) | `already_claimed` |

  - `claim daily once per day`: 첫 호출 +1,000, 두 번째 호출 `already_claimed`, 잔액은 한 번만 늘어난다.
  - `rescue only when broke`: 잔액 10,000 → `rescue_not_needed`. 잔액을 50으로 맞추고 호출 → 550, ledger `rescue`
  - `rescue cooldown`: 다시 50으로 맞추고 호출 → `rescue_cooldown`, error detail이 ISO 시각. `last_rescue_at`을 `now() - interval '61 minutes'`로 바꾸면 성공
  - `status reflects state`: 출석 전 `daily_claimed_today = false`, `next_daily_amount = 1000`. 출석 후 `true`, `1100`
  - `anon cannot claim`: `asUser(null, 'select claim_daily()')` reject
- [ ] **Step 3: 실패 확인.** `npx vitest run tests/db/onboarding.test.ts tests/db/rewards.test.ts`. 기대 결과: FAIL
- [ ] **Step 4: 마이그레이션 구현.** 위 Produces 그대로 작성한다.
- [ ] **Step 5: 통과 확인.** 같은 명령을 실행한다. 기대 결과: 전부 passed
- [ ] **Step 6: 커밋.** `git commit -m "feat(db): onboarding, daily attendance, rescue and status RPCs"`

---

### Task 5: 룰렛 서버 함수

**Files:**
- Create: `supabase/migrations/20261204000400_roulette.sql`
- Test: `tests/db/roulette.test.ts`

**Interfaces:**
- Consumes: `_begin_round`, `_settle_round`, `_random_int`
- Produces:
  - 베팅 JSON 형식: `[{ "type": "red"|"black"|"odd"|"even"|"low"|"high"|"number", "number"?: 0..36, "amount": 양의 정수 }]`
  - 내부 함수 `public._validate_roulette_bets(p_bets jsonb) returns bigint`: 총액을 반환한다. 다음 경우는 모두 `invalid_bets`다.
    - 배열이 아님, 빈 배열, 21개 이상
    - 모르는 type
    - `number` 타입인데 number가 없거나 0..36 밖
    - amount가 양의 정수가 아님
  - 내부 함수 `public._roulette_payout(p_bets jsonb, p_result int) returns bigint` (immutable)
    - 빨강 숫자: `{1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36}`
    - red/black/odd/even/low(1–18)/high(19–36)은 이기면 amount × 2
    - number는 맞으면 amount × 36
    - 결과가 0이면 number 0을 제외한 모든 베팅이 진다.
  - RPC `play_roulette(p_bets jsonb) returns jsonb`: `{ round_id, result, color: 'red'|'black'|'green', payout, multiplier, balance }`를 반환한다.
    순서: validate → `_begin_round(auth.uid(), 'roulette', total)` → `_random_int(37)` → payout → `_settle_round(round, payout, round(payout::numeric / total, 4), {bets, result})`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `payout table`:

    | 베팅 | 결과 | 지급 |
    |---|---|---|
    | red 100 | 1 | 200 |
    | red 100 | 2 | 0 |
    | red 100 | 0 | 0 |
    | number 17 / 100 | 17 | 3600 |
    | even 100 | 0 | 0 |
    | low 100 | 18 | 200 |
    | low 100 | 19 | 0 |
    | high 100 | 19 | 200 |
    | number 0 / 100 | 0 | 3600 |
    | [red 100, number 32 / 100] | 32 | 3800 |

  - `rejects malformed bets before charging`: 각각 `invalid_bets`, 잔액 그대로
    - `[]`
    - 같은 베팅 21개
    - `{type:'blue', amount:100}`
    - `{type:'number', number:37, amount:100}`
    - amount −100 / 0 / 100.5
  - `rejects total over max`: red 3,000 + black 3,000 → `bet_above_max`, 잔액 그대로
  - `play_roulette settles consistently`: 온보딩한 사용자로 `play_roulette([{type:'red',amount:500}])` 실행 후 다음을 확인한다.
    - 반환한 `balance` = 이전 − 500 + `payout`
    - `result`가 0..36이고, `color`가 결과와 맞는다.
    - game_rounds 행이 `settled`이고 `detail->>'result'`가 반환값과 같다.
    - ledger 합계 = 잔액
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/roulette.test.ts`. 기대 결과: FAIL
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.** 같은 명령을 실행한다. 기대 결과: 전부 passed. 이어서 `npm test`로 전체를 다시 확인한다.
- [ ] **Step 5: 커밋.** `git commit -m "feat(db): server-side roulette with validated bets"`

---

### Task 6: Supabase 연결, 로그인, 접근 제어, 온보딩 화면

**Files:**
- Create: `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/proxy.ts`
  - 설치된 Next.js가 아직 `middleware.ts` 이름을 쓰면 그 이름으로 만든다.
- Create: `src/lib/routing.ts`, `src/lib/guard.ts`, `src/lib/errors.ts`, `src/lib/types.ts`
- Create: `src/app/login/page.tsx`, `src/app/login/LoginButtons.tsx`, `src/app/auth/callback/route.ts`, `src/app/onboarding/page.tsx`, `src/app/onboarding/OnboardingForm.tsx`, `src/app/onboarding/actions.ts`, `src/app/actions.ts`
- Test: `tests/unit/routing.test.ts`, `tests/unit/errors.test.ts`

**Interfaces:**
- Consumes: RPC `complete_onboarding`, `get_my_status`
- Produces:
  - `createClient()`: 브라우저용(`client.ts`), 서버용(`server.ts`, `async`). 둘 다 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 쓴다.
  - `type MyStatus` (`types.ts`): `get_my_status`의 키를 camelCase로 바꾼 것. `rescueAvailableAt: string | null`
  - `resolveAccess(i: { path: string; signedIn: boolean; onboarded: boolean }): string | null`: 이동할 경로를 반환한다. 이동이 없으면 null.
  - `enforceAccess(path: string): Promise<MyStatus | null>` (`guard.ts`): 사용자와 상태를 조회하고 `resolveAccess` 결과가 있으면 `redirect()`한다. 로그인한 경우 상태를 반환한다.
  - `messageFor(code: string): string`
  - 서버 액션 `completeOnboarding(prev: { error?: string }, form: FormData): Promise<{ error?: string }>`, `signOut(): Promise<void>`

- [ ] **Step 1: 실패하는 테스트 작성** (`routing.test.ts`). `resolveAccess` 표:

  | path | signedIn | onboarded | 결과 |
  |---|---|---|---|
  | `/` | false | false | null |
  | `/` | true | true | `/lobby` |
  | `/` | true | false | `/onboarding` |
  | `/login` | true | true | `/lobby` |
  | `/login` | true | false | `/onboarding` |
  | `/onboarding` | false | false | `/login` |
  | `/onboarding` | true | true | `/lobby` |
  | `/lobby` | false | false | `/login` |
  | `/games/roulette` | true | false | `/onboarding` |
  | `/games/roulette` | true | true | null |
  | `/me` | false | false | `/login` |

- [ ] **Step 2: 실패하는 테스트 작성** (`errors.test.ts`)
  - 아래 표의 모든 코드에 대해 `messageFor(code)`가 표의 문구와 정확히 같다.
  - 모르는 코드는 `'잠시 후 다시 시도해 주세요.'`를 반환한다.

  | 코드 | 문구 |
  |---|---|
  | `not_authenticated` | 로그인이 필요해요. |
  | `not_onboarded` | 가입 절차를 먼저 마쳐 주세요. |
  | `banned` | 이용이 정지된 계정이에요. |
  | `bet_below_min` | 최소 베팅 금액보다 적어요. |
  | `bet_above_max` | 한 판 최대 베팅 금액을 넘었어요. |
  | `too_fast` | 조금 천천히 눌러 주세요. |
  | `insufficient_balance` | 칩이 부족해요. |
  | `round_not_active` | 이미 끝난 판이에요. |
  | `nickname_length` | 닉네임은 2~12자로 정해 주세요. |
  | `nickname_chars` | 닉네임은 한글, 영문, 숫자, _만 쓸 수 있어요. |
  | `nickname_banned` | 쓸 수 없는 단어가 들어 있어요. |
  | `nickname_taken` | 이미 쓰고 있는 닉네임이에요. |
  | `consent_required` | 만 19세 이상 확인과 약관 동의가 필요해요. |
  | `already_onboarded` | 이미 가입을 마쳤어요. |
  | `already_claimed` | 오늘 출석 칩은 이미 받았어요. |
  | `rescue_not_needed` | 칩이 최소 베팅 금액보다 적을 때만 받을 수 있어요. |
  | `rescue_cooldown` | 구제 칩은 1시간에 한 번 받을 수 있어요. |
  | `invalid_bets` | 베팅 내용이 올바르지 않아요. |

- [ ] **Step 3: 실패 확인.** `npx vitest run tests/unit/routing.test.ts tests/unit/errors.test.ts`. 기대 결과: FAIL
- [ ] **Step 4: 함수 구현.** `routing.ts`와 `errors.ts`를 구현하고 같은 명령으로 PASS를 확인한다.
- [ ] **Step 5: Supabase 클라이언트와 세션 갱신.** `client.ts`, `server.ts`, `proxy.ts`를 `@supabase/ssr` 공식 Next.js 예제 방식으로 만든다. proxy는 세션 갱신만 하고, matcher에서 `_next`·정적 파일은 제외한다.
- [ ] **Step 6: 로그인 화면.**
  - `/login`에 버튼 두 개("구글로 계속하기", "카카오로 계속하기")를 둔다. 각 버튼은 `signInWithOAuth({ provider: 'google' | 'kakao', options: { redirectTo: \`${location.origin}/auth/callback\` } })`를 호출한다.
  - `/auth/callback`은 `exchangeCodeForSession(code)` 후 `/lobby`로 보낸다. 실패하면 `/login?error=oauth`로 보내고, 로그인 화면은 이 경우 "로그인에 실패했어요. 다시 시도해 주세요."를 보여준다.
- [ ] **Step 7: 온보딩 화면.**
  - 구성: 닉네임 입력(2~12자 안내), 체크박스 "만 19세 이상입니다", 체크박스 "이용약관과 개인정보 수집·이용에 동의합니다"(링크 `/terms`, `/privacy`. 페이지는 5차 계획), "시작하기" 버튼
  - 서버 액션이 `complete_onboarding`을 호출한다. 성공하면 `redirect('/lobby')`, 실패하면 `messageFor(error.message)`를 폼 아래에 보여준다.
  - 화면 진입 시 `enforceAccess('/onboarding')`를 호출한다.
- [ ] **Step 8: 확인.** `npm run build`와 `npm test`를 실행한다. 기대 결과: 둘 다 통과
- [ ] **Step 9: 커밋.** `git commit -m "feat(auth): Google/Kakao login, access rules and onboarding"`

---

### Task 7: 화면 뼈대, 상단 바, 로비

**Files:**
- Modify: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- Create: `src/lib/format.ts`, `src/lib/daily.ts`, `src/games/catalog.ts`
- Create: `src/components/BalanceProvider.tsx`, `src/components/TopBar.tsx`, `src/components/MenuOverlay.tsx`
- Create: `src/app/(play)/layout.tsx`, `src/app/(play)/lobby/page.tsx`, `src/app/(play)/lobby/DailyCard.tsx`, `src/app/(play)/lobby/RescueCard.tsx`, `src/app/(play)/lobby/GameTiles.tsx`
- Test: `tests/unit/format.test.ts`, `tests/unit/daily.test.ts`

**Interfaces:**
- Consumes: `enforceAccess`, `MyStatus`, `messageFor`, `signOut`, RPC `claim_daily`, `claim_rescue`
- Produces:
  - `formatChips(n: number): string`: `12400` → `'12,400'`
  - `formatSigned(n: number): string`: `1500` → `'+1,500'`, `-300` → `'-300'`, `0` → `'0'`
  - `dailyLabel(s: Pick<MyStatus, 'dailyClaimedToday' | 'nextDailyAmount'>): string`
    - 받기 전: `'출석하고 1,100칩 받기'`
    - 받은 뒤: `'오늘 출석 완료 · 내일 1,200칩'`
  - `type GameInfo = { slug: 'roulette'|'plinko'|'slots'|'mines'; titleEn: string; titleKo: string; rule: string; maxMultiplier: string | null; available: boolean }`
  - `GAMES: GameInfo[]` (순서 고정):

    | slug | titleEn | titleKo | rule | maxMultiplier | available |
    |---|---|---|---|---|---|
    | roulette | Roulette | 룰렛 | 숫자나 색에 걸고 돌린다 | `36×` | true |
    | plinko | Plinko | 플링코 | 공을 떨어뜨려 떨어진 칸의 배율만큼 받는다 | `9×` | false |
    | slots | Slots | 슬롯 | 버튼 하나 누르고 그림 3개를 맞춘다 | null | false |
    | mines | Mines | 마인즈 | 지뢰를 피해 칸을 열수록 배율이 오르고, 언제든 멈출 수 있다 | `2,277×` | false |

  - `BalanceProvider({ initial: number, children })`, `useBalance(): { balance: number; setBalance(n: number): void }`

- [ ] **Step 1: 실패하는 테스트 작성.** `format.test.ts`와 `daily.test.ts`에 위 예시 값을 그대로 assert한다.
- [ ] **Step 2: 실패 확인 후 구현, 통과 확인.** `npx vitest run tests/unit/format.test.ts tests/unit/daily.test.ts`
- [ ] **Step 3: 글꼴과 색.**
  - `layout.tsx`에서 `next/font/google`로 Cormorant Garamond(400·500), Manrope(400·600), IBM Plex Mono(400·500), Noto Serif KR(400·500)을 불러온다. Pretendard는 `next/font/local`로 `node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2`를 불러온다.
  - `globals.css`의 `@theme`에 색 5개(Global Constraints)와 글꼴 변수 `--font-serif-en`, `--font-serif-ko`, `--font-sans`, `--font-mono`를 등록한다.
  - `<html lang="ko">`
- [ ] **Step 4: 상단 바.**
  - 왼쪽: 고정폭 글씨로 `HORIZON`(로비로 가는 링크)
  - 가운데: 금색 `◆ {formatChips(balance)}`
  - 오른쪽: `MENU` 버튼으로 `MenuOverlay`를 연다. 메뉴 항목은 "로비"와 "로그아웃"이다. 1차에는 내 정보·랭킹·쇼케이스 다시 보기 항목을 넣지 않는다.
- [ ] **Step 5: (play) 레이아웃.** `(play)` 아래 모든 경로는 "로그인과 온보딩 완료"라는 같은 규칙을 쓴다. 그래서 레이아웃(서버 컴포넌트)이 `enforceAccess('/lobby')`로 보호하고 상태를 받아, `BalanceProvider initial={status.balance}`와 `TopBar`로 감싼다. 그 아래 page에서는 `enforceAccess`를 다시 부르지 않는다.
- [ ] **Step 6: 로비.**
  - `DailyCard`: `dailyLabel` 버튼을 누르면 `claim_daily`를 호출하고, 성공하면 `setBalance`와 함께 "+1,000" 같은 짧은 표시를 띄운다. 받은 뒤에는 버튼을 비활성화한다.
  - `RescueCard`: 잔액이 `minBet`보다 적을 때만 보인다. `rescueAvailable`이면 "구제 칩 500 받기" 버튼을, 아니면 `rescueAvailableAt`까지 남은 분을 "N분 뒤에 받을 수 있어요"로 보여준다.
  - `GameTiles`: `GAMES`로 타일 4개를 만든다. 세리프 영문 이름, 한글 이름, 규칙 한 줄을 넣고, `available`이면 `/games/{slug}` 링크, 아니면 흐리게 하고 "준비 중" 표시를 단다.
  - 랭킹 자리에는 "주간 랭킹은 곧 열려요"를 둔다(3차 계획에서 교체).
  - 레이아웃은 시안 `structure.html`의 B 로비를 따른다: PC는 타일 2×2와 오른쪽 랭킹 열, 휴대폰은 한 열이다.
- [ ] **Step 7: 임시 첫 화면.** `src/app/page.tsx`는 `enforceAccess('/')` 후 검은 배경, 세리프 `HORIZON`, "입장하기"(→ `/login`)만 보여준다. 4차 계획에서 쇼케이스로 교체한다.
- [ ] **Step 8: 확인.** `npm run build`와 `npm test`를 실행한다. 기대 결과: 통과
- [ ] **Step 9: 커밋.** `git commit -m "feat(ui): theme, top bar, lobby with attendance and rescue"`

---

### Task 8: 게임 공통 틀 컴포넌트

**Files:**
- Create: `src/components/game/GameFrame.tsx`, `BetBar.tsx`, `ResultPop.tsx`, `RecentResults.tsx`
- Test: `tests/unit/BetBar.test.tsx`, `tests/unit/ResultPop.test.tsx`

**Interfaces:**
- Consumes: `GameInfo`, `formatChips`, `formatSigned`
- Produces:
  - `CHIP_VALUES = [100, 500, 1000, 5000] as const` (`BetBar.tsx`에서 export)
  - `GameFrame(props: { game: GameInfo; board: ReactNode; recent: ReactNode; betBar: ReactNode; pop: ReactNode })`
    - PC: 왼쪽 위에 세리프 `titleEn`(크게)과 고정폭 `titleKo · 최대 maxMultiplier`, 그 아래 `rule`. 가운데에 board, 오른쪽 열에 recent, 아래에 고정 betBar
    - 휴대폰(< 768px): 제목과 규칙 → board → recent(한 줄) → 아래 고정 betBar
  - `BetBar(props: { selected: number; onSelect(v: number): void; betLabel: string; actionLabel: string; onAction(): void; busy: boolean; disabled: boolean })`: 칩 버튼 4개는 `aria-pressed`로 선택 상태를 표시한다. 실행 버튼은 `disabled || busy`일 때 비활성이고, busy이면 `aria-busy="true"`
  - `ResultPop(props: { payout: number | null })`: null이면 아무것도 그리지 않는다. 0보다 크면 금색으로 크게 `formatSigned(payout)`를 보여주고, 0이면 보조색으로 "다음 기회에"를 보여준다. 약 1.6초 뒤 사라진다. `prefers-reduced-motion`이면 움직임 없이 나타났다 사라진다.
  - `RecentResults(props: { items: { label: string; highlight: boolean }[] })`: 최대 10개까지 보여준다.

- [ ] **Step 1: 실패하는 테스트 작성** (jsdom)
  - `BetBar renders four chips and reports selection`: 칩 4개가 렌더링되고, '500' 클릭 시 `onSelect(500)`가 호출되며, `selected=500`이면 그 버튼만 `aria-pressed="true"`
  - `BetBar action is blocked when disabled or busy`: `disabled`일 때 클릭해도 `onAction`이 호출되지 않고, `busy`일 때 `aria-busy="true"`
  - `ResultPop shows signed payout`: `payout=1500` → '+1,500' 텍스트, `payout=0` → '다음 기회에', `payout=null` → 빈 렌더링
- [ ] **Step 2: 실패 확인 후 구현, 통과 확인.** `npx vitest run tests/unit/BetBar.test.tsx tests/unit/ResultPop.test.tsx`
- [ ] **Step 3: 커밋.** `git commit -m "feat(ui): shared game frame, bet bar and result pop"`

---

### Task 9: 룰렛 화면

**Files:**
- Create: `src/games/roulette/table.ts`, `src/games/roulette/wheel.ts`
- Create: `src/games/roulette/RouletteWheel.tsx`, `src/games/roulette/RouletteTable.tsx`
- Create: `src/app/(play)/games/roulette/page.tsx`, `src/app/(play)/games/roulette/RouletteGame.tsx`
- Test: `tests/unit/roulette-table.test.ts`, `tests/unit/roulette-wheel.test.ts`

**Interfaces:**
- Consumes: `GameFrame`, `BetBar`, `CHIP_VALUES`, `ResultPop`, `RecentResults`, `useBalance`, `messageFor`, `GAMES`, RPC `play_roulette` (접근 제어는 Task 7의 `(play)` 레이아웃이 처리)
- Produces:
  - `table.ts`:
    ```ts
    type BetTarget = { type: 'red' | 'black' | 'odd' | 'even' | 'low' | 'high' } | { type: 'number'; number: number };
    type RouletteBet = BetTarget & { amount: number };
    const RED_NUMBERS: ReadonlySet<number>;   // Task 5와 같은 18개
    function colorOf(n: number): 'red' | 'black' | 'green';
    function sameTarget(a: BetTarget, b: BetTarget): boolean;
    function addChip(bets: RouletteBet[], target: BetTarget, chip: number): RouletteBet[];  // 같은 칸이면 금액을 더하고, 새 배열을 반환
    function totalBet(bets: RouletteBet[]): number;
    ```
  - `wheel.ts`:
    - `WHEEL_ORDER`(유럽식 순서, 정확히): `[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]`
    - `angleFor(result: number): number`: 칸 중심 각도(도) = `WHEEL_ORDER.indexOf(result) * 360 / 37`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `colorOf`: 0 → green, 1 → red, 2 → black, 36 → red
  - `RED_NUMBERS.size === 18`
  - `addChip merges same target`: red에 100을 두 번 놓으면 `[{type:'red', amount:200}]`. 원래 배열은 바뀌지 않는다.
  - `addChip keeps numbers separate`: number 7과 number 8은 별도 항목이다.
  - `totalBet`: 위 결과의 합
  - `WHEEL_ORDER` 길이 37, 0..36이 모두 한 번씩 나온다.
  - `angleFor(0) === 0`, `angleFor(32)`는 `360/37`에 근접(`toBeCloseTo`)
- [ ] **Step 2: 실패 확인 후 구현, 통과 확인.** `npx vitest run tests/unit/roulette-table.test.ts tests/unit/roulette-wheel.test.ts`
- [ ] **Step 3: 휠 컴포넌트.** `RouletteWheel({ result: number | null; spinKey: number; onDone(): void })`
  - SVG 휠에 37칸을 `colorOf` 색으로 칠하고 숫자를 표시한다. 빨강은 `#8e2b22`, 검정은 `#141210`, 0은 `#2f5a3a`다.
  - `spinKey`가 바뀌면 여러 바퀴를 돈 뒤 `angleFor(result)`에서 멈춘다(약 4초, ease-out). 그다음 `onDone`을 호출한다.
  - `prefers-reduced-motion`이면 즉시 멈춘 위치로 가고 `onDone`을 호출한다.
- [ ] **Step 4: 베팅 판 컴포넌트.** `RouletteTable({ bets: RouletteBet[]; onPlace(target: BetTarget): void; disabled: boolean })`
  - 칸 구성: 0 한 칸, 1–36을 3줄×12칸으로, 그 아래 바깥 베팅 6칸("1–18", "짝", "빨강", "검정", "홀", "19–36")
  - 칩이 놓인 칸에는 금액 배지를 단다.
  - 휴대폰에서는 판을 세로(12줄×3칸)로 돌린다.
- [ ] **Step 5: 게임 연결.** `RouletteGame`(client)
  - 상태: `bets`, `selectedChip`(기본 100), `busy`, `spinKey`, `result`, `pendingPayout`, `recent`, `error`
  - 칸을 누르면 `addChip(bets, target, selectedChip)`. 베팅 바 옆에 "지우기" 버튼을 둔다.
  - "돌리기"는 `supabase.rpc('play_roulette', { p_bets: bets })`를 호출한다. 응답이 오면 `result`와 `spinKey`를 갱신하고, 휠이 멈추면(`onDone`) `setBalance(res.balance)`, `ResultPop`에 `payout`, `recent` 맨 앞에 결과(`label`은 숫자, `highlight`는 `payout > 0`)를 넣는다.
  - 베팅은 판에 그대로 두어서 같은 베팅으로 바로 다시 돌릴 수 있게 한다.
  - 비활성 조건: `totalBet === 0`, `busy`, `totalBet > balance`
  - 오류는 `messageFor(error.message)`로 베팅 바 위에 보여준다. `not_authenticated`이면 `/login`으로 보낸다.
  - `betLabel`은 `베팅 ◆ {formatChips(total)}`, `actionLabel`은 `'돌리기'`다.
  - page는 `GameFrame`에 `GAMES[0]`(룰렛)를 넘긴다.
- [ ] **Step 6: 확인.** `npm run build`와 `npm test`를 실행한다. 기대 결과: 통과
- [ ] **Step 7: 커밋.** `git commit -m "feat(roulette): betting table, spinning wheel and server play"`

---

### Task 10: Supabase 개발 프로젝트 연결과 실제 동작 확인

이 Task는 사용자의 계정과 외부 콘솔을 다룬다. 각 단계 전에 사용자에게 확인을 받는다.

**Files:**
- Create: `.env.local` (git 무시), `docs/setup.md`

**Interfaces:**
- Consumes: 모든 마이그레이션, 전체 앱

- [ ] **Step 1: 개발용 Supabase 프로젝트 만들기.** 사용자 승인 후, 사용자 조직에 무료 프로젝트 `horizon-dev`를 만든다. 리전은 서울(`ap-northeast-2`)이다. 비밀번호는 사용자가 정하고 채팅에 남기지 않는다.
- [ ] **Step 2: 마이그레이션 적용.** `npx supabase login`(사용자가 직접) → `npx supabase link --project-ref <ref>` → `npx supabase db push`. 기대 결과: 마이그레이션 4개가 적용된다.
- [ ] **Step 3: 보안 점검.** Supabase 보안 advisor를 실행한다. 기대 결과: RLS 누락, security definer 경고 중 이 계획이 의도하지 않은 항목이 없어야 한다.
- [ ] **Step 4: OAuth 설정 (사용자가 콘솔에서 직접).**
  - Google Cloud Console에서 OAuth 클라이언트를, Kakao Developers에서 앱을 만든다. 리디렉션 URI는 `https://<ref>.supabase.co/auth/v1/callback`이다.
  - Supabase Auth → Providers에 각 Client ID와 Secret을 입력한다.
  - 카카오는 개발 단계에서 이메일 동의 항목이 없어도 가입되도록 "이메일 없는 사용자 허용" 설정을 켠다. 해당 설정이 없으면 비즈 앱 전환이 필요하다고 보고한다.
  - Site URL은 `http://localhost:3000`, Redirect URLs에는 `http://localhost:3000/auth/callback`을 넣는다.
- [ ] **Step 5: 환경 변수.** `.env.local`에 프로젝트 URL과 publishable 키를 넣는다. `git status`에 `.env.local`이 보이지 않는지 확인한다.
- [ ] **Step 6: 실제 흐름 확인** (`npm run dev`, 휴대폰 너비 375px와 PC 둘 다)
  - 구글 로그인 → 온보딩(닉네임, 동의) → 로비 잔액 10,000
  - 출석 → +1,000, 버튼 비활성
  - 룰렛에서 빨강 500 → 휠이 돌고 결과 표시, 잔액 갱신
  - SQL로 `select sum(amount) from ledger where user_id = …`가 잔액과 같은지 확인
  - 로그아웃 → `/lobby` 접근 시 `/login`으로 이동
  - 카카오 로그인으로 같은 흐름을 한 번 더 확인
- [ ] **Step 7: 설정 문서.** 위 단계를 비밀값 없이 `docs/setup.md`에 기록한다.
- [ ] **Step 8: 커밋과 푸시.** `git commit -m "docs: setup guide for Supabase dev project and OAuth"`. GitHub 저장소가 있으면 `git push`.
