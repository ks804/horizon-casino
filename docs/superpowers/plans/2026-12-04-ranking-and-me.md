# 3차 계획: 주간 랭킹 · 내 정보 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 게임 결과로 매기는 주간 랭킹(로비 상위 5명, `/ranking`, 매주 지난주 기록 저장)과 `/me`(출석 현황, 게임 전적, 칩 변동 내역, 닉네임 변경, 회원 탈퇴)를 연다. 1차에서 3차로 넘긴 세 가지도 마친다.

**Architecture:** 1·2차와 같다. 랭킹은 `game_rounds`에서 정산된 판을 한국 시간 주 단위로 모아 `SECURITY DEFINER` RPC가 계산한다. 다른 사람의 닉네임은 이 RPC만 읽고, 응답에는 순위·닉네임·순수익·내 줄 표시만 싣는다. 지난주 상위 10명은 `ranking_weeks`·`ranking_entries`에 저장한다. 매주 pg_cron이 만들고, 빠진 주는 랭킹 RPC가 처음 불릴 때 만든다. 탈퇴는 `SECURITY DEFINER` 함수가 로그인 계정 식별값의 해시를 남긴 뒤 `auth.users` 행을 지워, 프로필·원장·게임 기록을 연쇄 삭제한다. `/me`의 칩 변동 내역은 RLS(본인 행만)로 `ledger`·`game_rounds`를 직접 읽고, 집계가 필요한 게임 전적만 RPC를 쓴다.

**Tech Stack:** 1·2차와 같다. Next.js 16.5(App Router, `cacheComponents`, `partialPrefetching`), TypeScript strict, Tailwind CSS v4, `@supabase/ssr` 0.12, Vitest, PGlite, Testing Library + jsdom를 쓴다. 새 npm 의존성은 없다. Supabase 쪽에서 `pg_cron` 확장을 켠다(개발 DB에 설치는 안 됐고 쓸 수 있다, 1.6.4).

**Spec:** `docs/superpowers/specs/2026-12-04-play-money-casino-design.md` (5.1 사이트 지도, 5.5 화폐 경제, 5.6 주간 랭킹, 5.7 로그인과 계정, 5.10 운영 도구)

**이전 계획:** `docs/superpowers/plans/2026-12-04-foundation-and-roulette.md`, `docs/superpowers/plans/2026-12-04-plinko-slots-mines.md`. 1차에서 넘긴 항목의 원문은 PR #1(https://github.com/ks804/horizon-casino/pull/1) 본문의 "3차 계획에서"에 있다. 주간 경계는 2차 계획의 "결정"에서 이미 정했다.

### 전체 로드맵 (이 문서는 3번)

1. 기반 + 룰렛 (완료, PR #1)
2. 플링코·슬롯·마인즈 (완료, PR #2, 다듬기 PR #3)
3. **주간 랭킹(pg_cron 스냅샷 포함), `/ranking`, `/me` + 1차에서 넘긴 세 가지 (이 계획)**
4. 쇼케이스 스크롤 첫 화면(Three.js), `/intro`
5. 운영·출시: 약관, OG, 오류 감시, Vercel, 유료 플랜, `admin_adjust`

## Global Constraints

- 현금 충전, 환전, 회원 간 칩 이동 기능과 그 우회로를 만들지 않는다. 랭킹에는 보상이 없다(순위 표시만).
- 칩 잔액·원장·게임 기록은 `SECURITY DEFINER` 함수만 바꾼다. `anon`과 `authenticated` 역할에는 테이블 INSERT/UPDATE/DELETE 권한이 없다.
- 새 테이블은 RLS를 켠다. `ranking_weeks`·`ranking_entries`는 클라이언트에게 SELECT도 주지 않는다(랭킹 RPC만 읽는다).
- 다른 사람의 `user_id`, 이메일, 잔액을 어떤 응답에도 싣지 않는다. 랭킹 응답의 한 줄은 `rank`, `nickname`, `net`, `me` 네 키뿐이다.
- 이미 적용한 마이그레이션 `20261204000100`~`1000`은 고치지 않는다. 바꿀 함수는 새 마이그레이션에서 `create or replace`한다. 새 파일 번호는 `20261204001100`부터 쓴다.
- 모든 `SECURITY DEFINER` 함수는 `set search_path = ''`로 만든다. 이름이 `_`로 시작하는 내부 함수는 `_kst_date`처럼 `security definer`로 만들고(`immutable`·`stable`이어도), 클라이언트가 실행할 수 없다(불변식 테스트가 둘 다 지킨다). 새 RPC를 `authenticated`에 열 때마다 `tests/db/invariants.test.ts`의 M7 허용 목록에 이름을 더한다. `anon`이 실행할 수 있는 함수는 계속 0개다.
- DB 함수의 오류는 `raise exception using message = '<code>'`로 낸다. 클라이언트에 닿는 새 코드는 같은 작업에서 `src/lib/errors.ts`의 `MESSAGES`에 한국어 문구와 함께 넣는다.
- 한국 시간(`Asia/Seoul`) 기준: 하루는 00:00에, 한 주는 월요일 00:00에 시작한다. DB에서는 `public._kst_date`와 이 계획의 `public._kst_week_start`만 쓴다.
- 설정값은 `app_settings`에서 읽는다. 이 계획에서 더하는 값은 `nickname_cooldown`(7일) 하나다.
- `(play)` 아래 새 페이지는 기존 페이지처럼 `<Suspense>` 안의 async 컴포넌트에서 `enforceAccess("<경로>")`를 부른다(가드 테스트가 지킨다).
- 화면 코드에 원시 hex 색을 쓰지 않는다. 테마 토큰(`bg`, `fg`, `accent`, `muted`, `line`)을 Tailwind 클래스나 `var(--color-*)`로 쓴다.
- UI는 한국어만 쓴다. 사이트 이름은 `HORIZON`, 화폐 이름은 `칩`이다. 금액 앞에는 `◆`를 붙이고 `formatChips`·`formatSigned`로 쓴다.
- 비밀값은 git에 올리지 않는다. 저장소가 공개이므로 문서에는 프로젝트 ref 대신 `<ref>`를 쓴다. service role 키는 쓰지 않는다(탈퇴도 DB 함수로 한다).
- Next.js 코드를 쓰기 전에 `node_modules/next/dist/docs/`에서 해당 문서를 읽는다(AGENTS.md). 서버 액션 뒤 화면 갱신은 `app/getting-started/mutating-data.md`의 `refresh()`(`next/cache`)를 쓴다.

## 결정 (스펙이 빌더에게 맡긴 부분과 1차에서 넘긴 항목)

- **순수익과 주간 경계.** 한 판의 순수익은 `payout − bet`이다. 판은 정산된 시각(`game_rounds.settled_at`)이 속한 주에 센다(2차 계획의 결정). 진행 중인 마인즈 판은 끝날 때까지 어느 주에도 들어가지 않는다. 스펙 5.5는 랭킹이 원장을 쓴다고 했지만, 원장의 베팅·당첨 줄은 판의 `bet`·`payout`과 같으므로 원장 대신 `game_rounds`를 바로 모은다(결과는 같고, 마인즈 판을 정산 시각 한 곳에서 셀 수 있다). 출석·가입 보너스·구제·관리자 정정은 판이 아니라서 자연히 빠진다.
- **랭킹에 드는 사람.** 그 주에 정산된 판이 한 판 이상 있고 정지되지 않은 회원이다. 순수익이 0이거나 음수여도 순위에 든다.
- **동점.** 순수익이 같으면 그 합계에 먼저 도달한 사람, 즉 그 주 마지막 판이 먼저 끝난 사람이 앞이다. 그래도 같으면 `user_id` 순이다. 순위 번호는 겹치지 않는다(1, 2, 3 …).
- **표시 개수.** 로비는 상위 5명, `/ranking`은 상위 100명이다. 스펙 5.1의 "이번 주 랭킹 전체"를 100명으로 끊는 것은 제 결정이다(회원이 늘어도 한 화면이 무거워지지 않게). 내 순위는 목록 밖이어도 따로 보여 준다.
- **로그인 전 랭킹.** 볼 수 없다. `/ranking`도 로그인과 온보딩이 필요하다. `anon`이 실행할 수 있는 함수 0개라는 불변식을 지키고, 닉네임 공개 범위를 회원으로 한정하기 위해서다. 로그인 전 첫인상은 4차 쇼케이스가 맡는다.
- **지난주 기록(스냅샷).**
  - 매주 월요일 00:05(한국 시간) = 일요일 15:05 UTC에 pg_cron이 지난주 상위 10명을 저장한다. 작업 이름은 `weekly-ranking-snapshot`이다.
  - 랭킹 RPC는 지난주 기록이 없으면 그 자리에서 만든다. 무료 플랜 일시정지로 예약 작업이 건너뛰어져도 기록이 비지 않는다.
  - 기록이 없는 주(정산된 판 0개)도 `ranking_weeks`에 행을 남겨 다시 계산하지 않는다.
  - 끝나지 않은 주(이번 주)는 저장하지 않는다.
- **탈퇴한 사용자.** 스냅샷에는 닉네임을 저장하지 않고 `user_id`만 둔다(`on delete set null`). 탈퇴하면 그 줄의 `user_id`가 비고 응답의 `nickname`이 `null`이 되며, 화면은 "탈퇴한 사용자"로 쓴다. 닉네임을 바꾸면 지난주 기록에도 새 닉네임이 보인다.
- **닉네임 변경.** 규칙은 온보딩과 같다(2~12자, 한글·영문·숫자·`_`, 금칙어, 대소문자 무시 중복 금지). 7일에 한 번이다(`app_settings.nickname_cooldown`). 온보딩에서 정한 첫 닉네임은 이 횟수에 들지 않는다. 지금 닉네임과 똑같으면 거절하고 횟수를 쓰지 않는다. 정지 계정은 바꿀 수 없다.
- **탈퇴.**
  - `/me`에서 "회원 탈퇴"를 누르면 안내와 입력칸이 펼쳐지고, 지금 닉네임을 그대로 입력해야 "탈퇴하기"가 눌린다. 서버 액션도 입력값을 한 번 더 확인한다.
  - 탈퇴하면 계정, 칩, 원장, 게임 기록, 진행 중인 마인즈 판이 모두 지워진다. 지난주 기록의 그 줄은 "탈퇴한 사용자"로 남는다.
  - 남기는 것은 로그인 계정 식별값(`provider:provider_id`)의 SHA-256 해시, 탈퇴 날짜, 정지 여부다. 사용자의 모든 로그인 계정을 남긴다(1차에서 넘긴 `_identity_hash` 여러 계정 처리).
  - 스펙 5.7은 "해시와 탈퇴 날짜만" 남긴다고 했다. 정지 여부 한 칸은 제 결정으로 더한다. 이게 없으면 정지된 사람이 탈퇴하고 다시 가입해 정지를 풀 수 있다.
  - 같은 계정으로 다시 가입하면 가입 보너스 없이 0칩에서 시작하고, 파산 구제는 바로 받을 수 있다(스펙 5.7). 정지된 채 탈퇴했다면 정지 상태로 시작한다. 이 보관 내용은 5차의 개인정보처리방침에 적는다.
  - 탈퇴 직후 `signOut({ scope: "local" })`로 쿠키만 지우고 `/`로 보낸다. 서버 쪽 세션은 `auth.users` 삭제가 연쇄로 지운다.
- **연속 출석 표시(1차에서 넘긴 항목).** 하루를 거르면 다음 출석 때 1일부터 다시 시작한다(스펙 5.5, 이미 `_daily_amount`가 그렇게 한다). 화면에 보이는 `get_my_status.daily_streak`는 마지막 출석일이 오늘이나 어제일 때만 저장된 값이고, 그보다 오래됐으면 0이다.
- **뷰 불변식(1차에서 넘긴 항목).** `public`의 뷰는 모두 `security_invoker = true`여야 한다. 지금은 뷰가 없지만 불변식 테스트로 앞으로를 막는다.
- **칩 변동 내역.** 최근 50건을 새것부터 보여 준다. 종류 라벨은 가입 보너스 / 출석 / 구제 칩 / `<게임> 베팅` / `<게임> 당첨` / 관리자 정정이다. 페이지 넘김은 이번에 만들지 않는다.
- **게임 전적.** 게임 4개마다 정산된 판 수, 건 칩, 받은 칩, 순수익, 최고 배율을 보여 준다. 해 본 적 없는 게임은 0판으로 보인다.
- **개발 DB 반영은 마지막에 한 번.** 마이그레이션 1100~1400은 Task 7에서 한꺼번에 개발 Supabase에 적용한다. 그 전까지는 PGlite 테스트와 단위 테스트로만 확인한다. PGlite에는 pg_cron이 없으므로 예약 작업 마이그레이션은 확장이 있을 때만 작업을 만든다.

## Review Focus

1. **한 주의 경계**: 한국 시간 일요일 23:59:59에 끝난 판은 그 주에, 월요일 00:00:00에 끝난 판은 새 주에 들어간다. 시작은 지난주, 정산은 이번 주인 마인즈 판은 이번 주다. 테스트: Task 1 `weeks start at Monday 00:00 KST`, `only rounds settled in that week count`.
2. **랭킹으로 새는 정보와 정지 계정**: 랭킹 응답에는 순위·닉네임·순수익·내 줄 표시 외의 키가 없고, 정지 계정은 이번 주와 새 스냅샷 어디에도 없다. 클라이언트는 스냅샷 테이블을 읽을 수 없다. 테스트: Task 1 `ranking rows carry only rank, nickname, net and me`, `banned players are left out`, `clients cannot read the snapshot tables`.
3. **지난주 기록이 비거나 두 번 생기는 일**: 예약 작업과 RPC가 같은 주를 저장해도 한 벌만 남는다. 예약 작업이 건너뛴 주는 RPC가 채운다. 이번 주는 저장되지 않는다. 테스트: Task 1 `snapshot is taken once per week`, `get_weekly_ranking fills in a missed snapshot`, `snapshot refuses a week that is not over`.
4. **탈퇴하고 다시 가입하기**: 같은 구글 계정으로 다시 가입하면 0칩이고 원장에 가입 보너스 줄이 없다. 정지된 채 탈퇴했다면 정지 상태다. 지운 사람의 원장·판·마인즈 보드는 남지 않고, 지난주 기록에는 이름 없이 남는다. 다른 사람의 데이터는 그대로다. 테스트: Task 3 전부.
5. **닉네임 변경 우회**: 대소문자만 다른 남의 닉네임, 금칙어, 같은 이름, 7일 안의 두 번째 변경은 거절되고, 실패한 시도는 횟수를 쓰지 않는다. 테스트: Task 2 `change_nickname applies the onboarding rules`, `rejects a taken name ignoring case`, `same name is refused without using the cooldown`, `one change per cooldown`.

---

### Task 1: 주간 랭킹 서버와 예약 작업

**Files:**
- Create: `supabase/migrations/20261204001100_ranking.sql`, `supabase/migrations/20261204001200_ranking_schedule.sql`
- Modify: `tests/db/invariants.test.ts` (M7 허용 목록에 `get_weekly_ranking`, 뷰 불변식 추가)
- Test: `tests/db/ranking.test.ts` (새 파일)

**Interfaces:**
- Consumes: `public._kst_date(timestamptz)`, `game_rounds`(`status`, `bet`, `payout`, `settled_at`), `profiles`(`nickname`, `is_banned`)
- Produces:
  - `public._kst_week_start(p_ts timestamptz) returns date` (immutable): 그 시각이 속한 한국 시간 주의 월요일. `date_trunc('week', p_ts at time zone 'Asia/Seoul')::date`
  - 테이블 `public.ranking_weeks(week_start date primary key, created_at timestamptz not null default now())`
  - 테이블 `public.ranking_entries(week_start date not null references public.ranking_weeks on delete cascade, rank smallint not null check (rank between 1 and 10), user_id uuid references public.profiles on delete set null, net bigint not null, primary key (week_start, rank))`
  - 두 테이블 모두 RLS를 켜고 `public, anon, authenticated`에서 모든 권한을 뺀다.
  - 인덱스 `game_rounds_settled_at_idx on public.game_rounds (settled_at) where status = 'settled'`
  - `public._weekly_standings(p_week_start date) returns table (rank bigint, user_id uuid, net bigint)` (stable)
    - 범위: `settled_at >= (p_week_start::timestamp at time zone 'Asia/Seoul')`이고 `< ((p_week_start + 7)::timestamp at time zone 'Asia/Seoul')`인 `status = 'settled'` 판
    - 정지되지 않은 프로필만, 사용자별 `sum(payout − bet)`
    - 순위: `row_number() over (order by net desc, max(settled_at) asc, user_id)`
  - `public._snapshot_weekly_ranking(p_week_start date) returns boolean`
    - `p_week_start >= _kst_week_start(now())`이면 `week_not_over`다. 클라이언트에 닿지 않는 내부 코드라 `MESSAGES`에 넣지 않는다.
    - `ranking_weeks`에 `on conflict do nothing`으로 넣고, 넣었을 때만 `_weekly_standings`의 상위 10명을 `ranking_entries`에 넣고 true를 돌려준다. 이미 있으면 false다. 같은 주를 동시에 저장해도 기본 키가 한 쪽만 통과시킨다.
  - `public.get_weekly_ranking(p_limit int default 100) returns jsonb` (volatile, `authenticated`에 실행 권한)
    - `auth.uid()`가 null이면 `not_authenticated`
    - `p_limit`은 `least(greatest(coalesce(p_limit, 100), 1), 100)`으로 자른다.
    - 먼저 `_snapshot_weekly_ranking(_kst_week_start(now()) - 7)`을 부른다(빠진 지난주 채우기).
    - 반환 모양:

      ```json
      {
        "week_start": "2026-11-30",
        "top": [{ "rank": 1, "nickname": "Nova", "net": 3400, "me": false }],
        "me": { "rank": 12, "net": -500 },
        "last_week": {
          "week_start": "2026-11-23",
          "top": [{ "rank": 1, "nickname": null, "net": 9000, "me": false }]
        }
      }
      ```

    - `top`은 이번 주 상위 `p_limit`명, `me`는 이번 주에 내가 순위에 없으면 `null`이다.
    - `last_week.top`은 `ranking_entries`에서 읽는다. `user_id`가 null이면 `nickname`이 null이고 `me`는 false다.
  - `20261204001200_ranking_schedule.sql`: `pg_available_extensions`에 `pg_cron`이 있을 때만 실행하는 `do` 블록이다.
    - `create extension if not exists pg_cron with schema pg_catalog;`
    - `grant usage on schema cron to postgres; grant all privileges on all tables in schema cron to postgres;` (Supabase 문서의 설치 방법)
    - `cron.schedule('weekly-ranking-snapshot', '5 15 * * 0', $$select public._snapshot_weekly_ranking(public._kst_week_start(now()) - 7)$$)`
    - pg_cron이 없으면(PGlite) 아무것도 하지 않는다. 같은 이름으로 다시 부르면 작업을 덮어쓰므로 여러 번 적용해도 작업은 하나다.

- [ ] **Step 1: 실패하는 테스트 작성** (`tests/db/ranking.test.ts`)
  - 테스트용 도우미: 슈퍼유저로 `game_rounds`에 정산된 판을 넣는다. `insert into public.game_rounds (user_id, game, bet, payout, multiplier, status, created_at, settled_at) values ($1, 'slots', $2, $3, round($3::numeric / $2, 4), 'settled', $4, $4)`. 사용자는 `createUser` + `onboardDirect`로 만든다.
  - `weeks start at Monday 00:00 KST`: `_kst_week_start('2026-12-06 14:59:59+00')` = `2026-11-30`, `_kst_week_start('2026-12-06 15:00:00+00')` = `2026-12-07`, `_kst_week_start('2026-11-29 15:00:00+00')` = `2026-11-30`
  - `standings rank by net, earlier finisher first on ties`: 지난 주(`W = _kst_week_start(now()) - 14`)에 A는 +500(100→600), B도 +500이지만 A보다 1분 늦게 끝남, C는 −100. 결과는 A 1위, B 2위, C 3위다.
  - `only rounds settled in that week count`: W 주에 정산된 판만 센다.
    - W 시작 1초 전에 끝난 판, W+7 시작 시각에 끝난 판은 빠진다.
    - `status = 'active'`(`payout`, `settled_at` null) 판은 빠진다.
    - `created_at`이 W 이전이고 `settled_at`이 W 안인 판은 들어간다.
  - `banned players are left out`: 순수익 1위인 사용자를 `is_banned = true`로 바꾸면 `_weekly_standings`에도, 그 뒤 저장한 스냅샷에도 없다.
  - `snapshot is taken once per week`: W 주에 12명이 판을 끝내면 첫 호출은 true이고 `ranking_entries`가 10행이다. 두 번째 호출은 false이고 행이 그대로다. 판이 없는 주(W − 7)도 true이고 `ranking_weeks` 행만 생긴다.
  - `snapshot refuses a week that is not over`: `_snapshot_weekly_ranking(_kst_week_start(now()))` → `week_not_over`
  - `get_weekly_ranking shows this week, my rank and last week`: `settled_at = now()`인 판으로 이번 주를 만든다.
    - `top`이 순수익 순이고, 호출한 사람의 줄만 `me: true`다.
    - `p_limit = 1`로 부른 2위 사용자는 `top` 길이가 1이고 `me`가 `{ rank: 2, net: <값> }`이다.
    - 이번 주 판이 없는 사용자는 `me`가 null이다.
    - `week_start`가 `_kst_week_start(now())`와 같다.
  - `get_weekly_ranking fills in a missed snapshot`: `settled_at = now() - interval '7 days'`인 판을 넣고 스냅샷 없이 호출하면 `ranking_weeks`에 지난주 행이 생기고 `last_week.top`에 그 사용자가 있다.
  - `ranking rows carry only rank, nickname, net and me`: `top`과 `last_week.top`의 모든 줄의 키가 정확히 `["me", "net", "nickname", "rank"]`다. 최상위 키는 `["last_week", "me", "top", "week_start"]`다.
  - `limit is clamped to 1..100`: `p_limit` 0 → 1명, 1000 → 최대 100명(101명을 만들어 확인), null → 100명
  - `clients cannot read the snapshot tables`: `authenticated`로 `select * from public.ranking_entries`와 `ranking_weeks`가 권한 오류다.
  - `requires a signed-in caller`: `asUser(t, null, ...)` → 권한 오류(`anon`에는 실행 권한이 없다)
  - `invariants.test.ts`
    - M7 목록에 `get_weekly_ranking`을 더한다.
    - 새 테스트 `every public view runs as the invoker`: `pg_class`의 `relkind = 'v'`인 `public` 뷰 중 `reloptions`에 `security_invoker=true`가 없는 것이 0개다.
    - fixture DB에서 `create view public.fixture_definer as select 1 as x`를 만들면 이 검사가 그 뷰를 잡는다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/ranking.test.ts tests/db/invariants.test.ts`. 기대 결과: FAIL (`_kst_week_start` 없음)
- [ ] **Step 3: 구현.** 두 마이그레이션을 만든다. `_` 함수 셋은 `public, anon, authenticated`에서 실행 권한을 빼고, `get_weekly_ranking(int)`은 `public, anon`에서 빼고 `authenticated`에 준다.
- [ ] **Step 4: 통과 확인.** `npm test`. 기대 결과: 전부 passed
- [ ] **Step 5: 커밋.** `git commit -m "feat(db): weekly ranking with a stored top ten per week"`

---

### Task 2: 내 정보 서버 (연속 출석, 닉네임 변경, 게임 전적)

**Files:**
- Create: `supabase/migrations/20261204001300_profile.sql`
- Modify: `src/lib/types.ts`, `src/lib/errors.ts`, `tests/db/invariants.test.ts` (M7에 `change_nickname`, `get_my_game_stats`)
- Test: `tests/db/profile.test.ts` (새 파일), `tests/db/rewards.test.ts` (추가), `tests/unit/errors.test.ts` (추가)

**Interfaces:**
- Consumes: `_lock_player(uuid)`, `_kst_date`, `get_my_status()`(`0700` 버전), `banned_words`
- Produces:
  - `alter table public.app_settings add column nickname_cooldown interval not null default interval '7 days'`
  - `alter table public.profiles add column nickname_changed_at timestamptz`
  - `public._validate_nickname(p_nickname text) returns text` (stable): `btrim`한 닉네임을 돌려준다. 실패하면 `complete_onboarding`과 같은 순서로 `nickname_length`(null이거나 2~12자 밖) → `nickname_chars`(`^[가-힣A-Za-z0-9_]+$` 아님) → `nickname_banned`(금칙어가 대소문자 무시 부분 문자열로 들어 있음)다.
  - `public.change_nickname(p_nickname text) returns jsonb` (`authenticated`)
    - `_lock_player(auth.uid())`로 잠근다(정지면 `banned`).
    - `_validate_nickname`으로 검사한다. 지금 닉네임과 정확히 같으면 `nickname_unchanged`다.
    - `nickname_changed_at + nickname_cooldown > now()`이면 `nickname_cooldown`이고, `detail`은 다음 가능 시각이다(`rescue_cooldown`과 같은 `YYYY-MM-DDTHH24:MI:SS.USZ` UTC 형식).
    - 바꾸면서 `unique_violation`이 나면 `nickname_taken`이다.
    - 성공하면 `nickname_changed_at = now()`이고 `{ "nickname": "<새 닉네임>", "changeable_at": "<now() + cooldown>" }`을 돌려준다.
  - `get_my_status()`를 `create or replace`한다. 나머지 키는 그대로이고 둘이 바뀐다.
    - `daily_streak`: `last_daily_date >= 오늘(KST) − 1`일 때만 저장된 값, 아니면 0
    - 새 키 `nickname_changeable_at`: `nickname_changed_at + nickname_cooldown`이 미래면 그 시각, 아니면 null
  - `public.get_my_game_stats() returns jsonb` (stable, `authenticated`)
    - `auth.uid()`가 null이면 `not_authenticated`다.
    - 길이 4인 배열을 `roulette, plinko, slots, mines` 순서로 돌려준다. 각 원소는 `{ "game", "rounds", "wagered", "returned", "net", "best_multiplier" }`이다.
    - 정산된 내 판만 센다. 판이 없으면 숫자는 0이고 `best_multiplier`는 null이다.
  - `MyStatusRow.nickname_changeable_at: string | null`, `MyStatus.nicknameChangeableAt: string | null`, `toMyStatus`에 반영한다.
  - `MESSAGES`
    - `nickname_unchanged`: "지금 쓰는 닉네임과 같아요."
    - `nickname_cooldown`: "닉네임은 7일에 한 번 바꿀 수 있어요."

- [ ] **Step 1: 실패하는 테스트 작성**
  - `rewards.test.ts` / `streak shows 0 after a missed day`: 오늘(KST)을 기준으로 `daily_streak = 5`이고 `last_daily_date`가 오늘 → 5, 어제 → 5, 그제 → 0. 그제인 경우 `claim_daily`의 `streak`은 1이다(기존 동작 확인).
  - `profile.test.ts`
    - `change_nickname applies the onboarding rules`: `"a"` → `nickname_length`, `"별 하나"` → `nickname_chars`, `"운영자123"` → `nickname_banned`. 셋 다 닉네임과 `nickname_changed_at`이 그대로다.
    - `rejects a taken name ignoring case`: 다른 사용자가 `Nova`일 때 `nova` → `nickname_taken`
    - `same name is refused without using the cooldown`: 지금 이름 그대로 → `nickname_unchanged`이고, 바로 이어서 다른 이름으로 바꾸면 성공한다.
    - `one change per cooldown`
      - 첫 변경은 성공하고 `changeable_at`이 지금부터 7일 뒤(±1분)다.
      - 바로 두 번째 변경은 `nickname_cooldown`이고 오류의 `detail`이 그 시각이다.
      - `nickname_changed_at`을 8일 전으로 옮기면 다시 바꿀 수 있다.
    - `trims and returns the new nickname`: `"  Orbit  "` → `{ nickname: "Orbit" }`
    - `banned players cannot change nickname` → `banned`
    - `get_my_status reports when the nickname can change next`: 바꾸기 전 null, 바꾼 뒤 `changeable_at`과 같은 시각
    - `game stats count only the caller's settled rounds`
      - 나는 슬롯 2판(100→0, 100→600), 마인즈 진행 중 1판을 둔다. 다른 사용자는 룰렛 1판을 둔다.
      - 결과는 길이 4다. 슬롯은 `rounds 2, wagered 200, returned 600, net 400, best_multiplier 6`이다.
      - 룰렛·플링코·마인즈는 `rounds 0`이고 `best_multiplier`는 null이다.
  - `errors.test.ts`: 두 새 코드의 문구가 위와 같다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/profile.test.ts tests/db/rewards.test.ts tests/unit/errors.test.ts`. 기대 결과: FAIL
- [ ] **Step 3: 구현.** 마이그레이션, 권한(`_validate_nickname`은 클라이언트 실행 불가, RPC 둘은 `authenticated`만), M7 목록, `types.ts`, `errors.ts`
- [ ] **Step 4: 통과 확인.** `npm test`, `npm run lint`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "feat(db): nickname changes, game stats and a streak that resets on screen"`

---

### Task 3: 회원 탈퇴 서버와 재가입 처리

**Files:**
- Create: `supabase/migrations/20261204001400_account_deletion.sql`
- Modify: `tests/db/onboarding.test.ts` (108·124행의 `_identity_hash` 사용을 `_identity_hashes`로), `tests/db/invariants.test.ts` (M7에 `delete_my_account`)
- Test: `tests/db/account.test.ts` (새 파일)

**Interfaces:**
- Consumes: `_validate_nickname` (Task 2), `get_weekly_ranking`·`ranking_entries` (Task 1), `deleted_identities`, `complete_onboarding`(`0500` 버전)
- Produces:
  - `alter table public.deleted_identities add column was_banned boolean not null default false`
  - `public._identity_hashes(p_uid uuid) returns setof text` (stable): 그 사용자의 모든 `auth.identities` 행마다 `encode(extensions.digest(provider || ':' || provider_id, 'sha256'), 'hex')`
  - `complete_onboarding(text, boolean, boolean)`을 `create or replace`한다. 시그니처, 오류 코드, 반환값은 그대로다.
    - 닉네임 검사는 `_validate_nickname`을 쓴다.
    - 내 해시 중 하나라도 `deleted_identities`에 있으면 가입 보너스를 주지 않는다.
    - 그중 `was_banned`가 하나라도 true면 프로필을 `is_banned = true`로 온보딩한다.
  - `public.delete_my_account() returns void` (`authenticated`)
    - `auth.uid()`가 null이거나 프로필이 없으면 `not_authenticated`다.
    - 프로필을 `for update`로 잠근다. 정지 계정도 탈퇴할 수 있다.
    - `_identity_hashes`의 모든 해시를 `deleted_identities`에 넣는다. `on conflict (identity_hash) do update set deleted_at = now(), was_banned = deleted_identities.was_banned or excluded.was_banned`
    - `delete from auth.users where id = auth.uid()`로 지운다. 프로필·원장·판·마인즈 보드는 FK로 연쇄 삭제되고, `ranking_entries.user_id`는 null이 된다.
    - 개발 DB에서 함수 소유자 `postgres`가 `auth.users`에 DELETE 권한이 있음을 확인했다. `auth.identities`·`auth.sessions`는 `on delete cascade`다.
  - `drop function public._identity_hash(uuid);` (새 `complete_onboarding` 다음에)

- [ ] **Step 1: 실패하는 테스트 작성** (`tests/db/account.test.ts`)
  - `deleting removes the account and its records`: 온보딩하고 슬롯 1판, 마인즈 진행 중 1판(`mines_start`)을 둔 사용자가 `delete_my_account`를 부른다. 그 `id`의 `auth.users`·`profiles`·`ledger`·`game_rounds`·`mines_boards` 행이 모두 0개다.
  - `only the caller is deleted`: 다른 사용자의 프로필·원장·판은 그대로다.
  - `rejoining with the same Google account gets no signup bonus`
    - `createUser(t, { provider: "google", providerId: "g-1" })`로 만든 사용자가 `complete_onboarding`으로 10,000칩을 받고 탈퇴한다.
    - 같은 `providerId`로 새 사용자를 만들어 온보딩하면 반환값과 잔액이 0이고, 원장에 `signup_bonus` 줄이 없다.
    - 그 새 사용자가 바로 `claim_rescue`를 부르면 성공하고 잔액이 구제 칩만큼이 된다.
  - `every linked identity is remembered`: 첫 사용자에게 `auth.identities`를 하나 더(`provider 'kakao'`, `provider_id 'k-9'`) 넣고 탈퇴한다. `kakao`/`k-9` 하나만 가진 새 사용자도 보너스가 없다.
  - `a banned player who deletes and rejoins starts banned`: 정지 상태로 탈퇴하고 같은 계정으로 다시 온보딩하면 `is_banned`가 true다. 정지 안 된 사람의 재가입은 false다.
  - `deleted players appear without a name in last week`: 지난주(`now() - interval '7 days'`)에 판을 끝낸 두 사람의 스냅샷을 `get_weekly_ranking`으로 만든 뒤 한 사람이 탈퇴한다. 다른 사람이 다시 부르면 `last_week.top`에 그 줄이 `nickname: null`로 남고 순위와 `net`은 그대로다.
  - `signed-out callers cannot delete`: `asUser(t, null, "select public.delete_my_account()")` → 권한 오류
  - `onboarding.test.ts`의 두 테스트는 `public._identity_hash($1)` 대신 `(select h from public._identity_hashes($1) h limit 1)`을 쓰고, 기대값은 그대로다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/db/account.test.ts tests/db/onboarding.test.ts`. 기대 결과: FAIL
- [ ] **Step 3: 구현.** 마이그레이션, 권한(`_identity_hashes`는 클라이언트 실행 불가, `delete_my_account()`는 `authenticated`만), M7 목록
- [ ] **Step 4: 통과 확인.** `npm test`. 기대 결과: 전부 passed
- [ ] **Step 5: 커밋.** `git commit -m "feat(db): account deletion that remembers every linked identity"`

---

### Task 4: 랭킹 화면 (로비 카드, `/ranking`, 메뉴)

**Files:**
- Create: `src/lib/ranking.ts`, `src/lib/queries.ts`, `src/components/ranking/RankingTable.tsx`, `src/app/(play)/ranking/page.tsx`, `src/app/(play)/lobby/LobbyRanking.tsx`
- Modify: `src/app/(play)/lobby/page.tsx`, `src/lib/routing.ts`, `src/components/MenuOverlay.tsx`, `src/lib/format.ts`
- Test: `tests/unit/ranking.test.ts`, `tests/unit/RankingTable.test.tsx`, `tests/unit/MenuOverlay.test.tsx` (새 파일), `tests/unit/format.test.ts`, `tests/unit/routing.test.ts` (추가)

**Interfaces:**
- Consumes: `get_weekly_ranking(p_limit)` (Task 1), `enforceAccess`, `createClient`(server), `formatSigned`
- Produces:
  - `src/lib/ranking.ts`
    - `type RankRow = { rank: number; nickname: string | null; net: number; me: boolean }`
    - `type WeeklyRanking = { weekStart: string; top: RankRow[]; me: { rank: number; net: number } | null; lastWeek: { weekStart: string; top: RankRow[] } }`
    - `type WeeklyRankingRow`(RPC의 snake_case 모양), `toWeeklyRanking(r: WeeklyRankingRow): WeeklyRanking`
    - `DELETED_NAME = "탈퇴한 사용자"`
  - `src/lib/queries.ts` (서버 컴포넌트 전용 조회): `getWeeklyRanking(limit: number): Promise<WeeklyRanking>`. RPC 오류는 `throw new Error(error.message)`로 오류 화면에 맡긴다.
  - `formatWeekRange(weekStart: string): string` (`src/lib/format.ts`): `YYYY-MM-DD` 월요일 → `"11월 30일 ~ 12월 6일"`. 날짜 계산만 하고 시간대 변환은 하지 않는다.
  - `RankingTable({ rows: RankRow[]; label: string; emptyText: string })`
    - `rows`가 비면 `emptyText` 문단만 그린다.
    - 아니면 `aria-label={label}`인 `<ol>`에 줄마다 `{rank}위`, 닉네임(null이면 `DELETED_NAME`), `◆ {formatSigned(net)}`을 그린다.
    - `me` 줄은 `aria-current="true"`이고 닉네임 뒤에 `(나)`를 붙이며 `text-accent`로 강조한다.
  - `LobbyRanking()` (async 서버 컴포넌트): `getWeeklyRanking(5)`
    - 상위 5명(`emptyText` "이번 주 기록이 아직 없어요.")을 그린다.
    - 내 순위가 6위 이하면 `"내 순위 {rank}위 · ◆ {formatSigned(net)}"` 한 줄을 더한다.
    - "전체 랭킹 보기" 링크(`/ranking`)를 둔다.
  - 로비의 `aside` 틀과 제목 "주간 랭킹"은 그대로 두고, 그 안에 `<Suspense fallback={<p className="text-sm text-muted">랭킹을 불러오는 중이에요.</p>}>`로 `LobbyRanking`을 둔다. "주간 랭킹은 곧 열려요" 문구는 없앤다. 랭킹을 기다리느라 출석·게임 타일이 늦게 뜨지 않는다.
  - `/ranking` 페이지: `<Suspense>` 안에서 `enforceAccess("/ranking")`를 부른 뒤 `getWeeklyRanking(100)`으로 그린다.
    - 제목 "주간 랭킹"
    - `"이번 주 · {formatWeekRange(weekStart)}"`
    - 규칙 한 줄: "이번 주에 끝난 판의 받은 칩 − 건 칩으로 순위를 매겨요. 출석·구제 칩은 세지 않고, 월요일 0시(한국 시간)에 새로 시작해요."
    - 내 순위 카드: `"내 순위 {rank}위 · ◆ {formatSigned(net)}"`, 없으면 "이번 주에 끝난 판이 아직 없어요."
    - 이번 주 표(`label` "이번 주 순위")
    - `"지난주 상위 10명 · {formatWeekRange(lastWeek.weekStart)}"` 표(`emptyText` "지난주 기록이 없어요.")
  - `resolveAccess`: `/ranking`을 보호 경로에 더한다(로그인 → 온보딩 순서는 `/lobby`와 같다).
  - `MenuOverlay`: 로비와 로그아웃 사이에 "랭킹"(`/ranking`), "내 정보"(`/me`) 링크를 같은 모양으로 더한다. 누르면 메뉴가 닫힌다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `format.test.ts`: `formatWeekRange("2026-11-30")` → `"11월 30일 ~ 12월 6일"`, `"2026-12-28"` → `"12월 28일 ~ 1월 3일"`
  - `ranking.test.ts`: snake_case 응답이 위 타입으로 바뀌고, `me: null`과 `nickname: null`이 그대로 지나간다.
  - `RankingTable.test.tsx`
    - 세 줄이 순서대로 `"1위"`, `"2위"`, `"3위"`다.
    - `nickname: null` 줄은 "탈퇴한 사용자"로 보인다.
    - `net: -500`은 `"◆ -500"`, `3400`은 `"◆ +3,400"`이다.
    - `me` 줄만 `aria-current="true"`이고 `"(나)"`가 있다.
    - 빈 배열이면 목록 없이 `emptyText`만 보인다.
  - `routing.test.ts`: `["/ranking", false, false, "/login"]`, `["/ranking", true, false, "/onboarding"]`, `["/ranking", true, true, null]`
  - `MenuOverlay.test.tsx`: `open={false}`로 그려도 `getAllByRole("link", { hidden: true })`의 `href`가 `/lobby`, `/ranking`, `/me` 순서다.
  - `play-pages-suspense` 가드 테스트는 고치지 않는다. 새 페이지가 저절로 검사된다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/format.test.ts tests/unit/ranking.test.ts tests/unit/RankingTable.test.tsx tests/unit/routing.test.ts tests/unit/MenuOverlay.test.tsx`. 기대 결과: FAIL
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.** `npm test`, `npm run lint`, `npm run build`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "feat(ranking): weekly ranking in the lobby and on its own page"`

---

### Task 5: `/me` 화면 (출석 현황, 게임 전적, 칩 변동 내역)

**Files:**
- Create: `src/app/(play)/me/page.tsx`, `src/app/(play)/me/AttendanceSummary.tsx`, `src/app/(play)/me/GameStats.tsx`, `src/app/(play)/me/ChipHistory.tsx`, `src/lib/ledger.ts`
- Modify: `src/lib/queries.ts`, `src/lib/format.ts`
- Test: `tests/unit/ledger.test.ts`, `tests/unit/AttendanceSummary.test.tsx`, `tests/unit/GameStats.test.tsx`, `tests/unit/ChipHistory.test.tsx` (새 파일), `tests/unit/format.test.ts`

**Interfaces:**
- Consumes: `get_my_status`의 `dailyStreak`·`dailyClaimedToday`·`nextDailyAmount` (Task 2), `get_my_game_stats()` (Task 2), RLS로 본인 행만 보이는 `ledger`·`game_rounds`, `gameBySlug`
- Produces:
  - `src/lib/queries.ts`
    - `type GameStat = { game: GameInfo["slug"]; rounds: number; wagered: number; returned: number; net: number; bestMultiplier: number | null }`
    - `getGameStats(): Promise<GameStat[]>`: `rpc("get_my_game_stats")`
    - `type ChipHistoryRow = { id: number; kind: LedgerKind; amount: number; balanceAfter: number; game: GameInfo["slug"] | null; createdAt: string }`
    - `getChipHistory(limit = 50): Promise<ChipHistoryRow[]>`
      - `from("ledger").select("id, kind, amount, balance_after, round_id, created_at").order("id", { ascending: false }).limit(limit)`로 읽는다.
      - `round_id`가 있는 줄의 게임은 `from("game_rounds").select("id, game").in("id", ids)` 한 번으로 찾는다. `ledger.round_id`에는 FK가 없어 임베드 조회를 쓸 수 없다.
    - 오류는 `throw`한다.
  - `src/lib/ledger.ts`
    - `type LedgerKind = "signup_bonus" | "daily" | "rescue" | "bet" | "payout" | "admin_adjust"`
    - `ledgerLabel(kind: LedgerKind, game: GameInfo["slug"] | null): string`: `가입 보너스`, `출석`, `구제 칩`, `{titleKo} 베팅`, `{titleKo} 당첨`, `관리자 정정`. 게임을 모르는 베팅·당첨은 `베팅`·`당첨`이다.
  - `formatKstDateTime(iso: string): string` (`src/lib/format.ts`): 한국 시간 `"12월 4일 16:05"`(24시간제, 분은 두 자리). `Intl.DateTimeFormat`의 `formatToParts`로 조립한다(브라우저마다 다른 기본 문장형을 피한다).
  - `AttendanceSummary({ dailyStreak, dailyClaimedToday, nextDailyAmount })`
    - 첫 줄: `"연속 {n}일 출석 중"`, 0이면 "연속 출석 기록이 없어요."
    - 둘째 줄: 받았으면 `"오늘 출석 완료 · 내일 ◆ {next}"`, 아니면 `"오늘 출석하면 ◆ {next}"`와 로비 링크 "로비에서 받기"(`/lobby`)
  - `GameStats({ stats: GameStat[] })`: 게임마다 한 줄이다. 칸은 `titleKo`, `{rounds}판`, `건 칩 ◆ {wagered}`, `받은 칩 ◆ {returned}`, `순수익 ◆ {formatSigned(net)}`, `최고 {formatMultiplier(best)}`(없으면 `–`)이다. 휴대폰에서는 줄마다 두 줄로 접힌다.
  - `ChipHistory({ rows: ChipHistoryRow[] })`
    - `aria-label="칩 변동 내역"` 목록이다.
    - 줄마다 `ledgerLabel`, `formatKstDateTime(createdAt)`, `◆ {formatSigned(amount)}`, `잔액 ◆ {balanceAfter}`을 보인다.
    - 비면 "아직 칩 변동이 없어요."다.
    - 목록 아래에 "최근 50건까지 보여요."를 둔다.
  - `/me` 페이지: `<Suspense>` 안에서 먼저 `enforceAccess("/me")`를 기다리고(로그인 전이면 여기서 `/login`으로 간다), 그다음 `getGameStats()`와 `getChipHistory()`를 `Promise.all`로 함께 기다린다. 셋을 한꺼번에 기다리면 로그인 전 사용자에게 이동 대신 조회 오류 화면이 먼저 뜰 수 있다. 출석 현황과 닉네임은 `enforceAccess`가 돌려준 `MyStatus`에서 읽는다.
    - 섹션 순서는 제목 "내 정보"(아래에 닉네임) → 출석 현황 → 게임 전적 → 칩 변동 내역이다.
    - Task 6의 닉네임 변경·탈퇴 자리는 이 작업에서 비워 둔다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `format.test.ts`: `formatKstDateTime("2026-12-04T07:05:00Z")` → `"12월 4일 16:05"`, `"2026-12-06T15:00:00Z"` → `"12월 7일 00:00"`
  - `ledger.test.ts`: 여섯 종류의 라벨, `("bet", "mines")` → `"마인즈 베팅"`, `("payout", null)` → `"당첨"`
  - `AttendanceSummary.test.tsx`
    - 3일·받음·1,300 → `"연속 3일 출석 중"`, `"오늘 출석 완료 · 내일 ◆ 1,300"`
    - 0일·안 받음·1,000 → "연속 출석 기록이 없어요.", `"오늘 출석하면 ◆ 1,000"`, `/lobby` 링크
  - `GameStats.test.tsx`: 슬롯 `rounds 2, wagered 200, returned 600, net 400, bestMultiplier 6` 줄에 `"2판"`, `"◆ 200"`, `"◆ 600"`, `"◆ +400"`, `"최고 6×"`가 있다. 판이 없는 게임은 `"0판"`과 `"–"`다.
  - `ChipHistory.test.tsx`: 두 줄(슬롯 당첨 +600, 출석 +1,000)이 순서대로 라벨·시각·금액·잔액과 함께 보인다. 빈 배열이면 안내 문구만 보인다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/format.test.ts tests/unit/ledger.test.ts tests/unit/AttendanceSummary.test.tsx tests/unit/GameStats.test.tsx tests/unit/ChipHistory.test.tsx`. 기대 결과: FAIL
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인.** `npm test`, `npm run lint`, `npm run build`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "feat(me): attendance, game stats and chip history"`

---

### Task 6: `/me` 닉네임 변경과 회원 탈퇴

**Files:**
- Create: `src/app/(play)/me/actions.ts`, `src/app/(play)/me/NicknameForm.tsx`, `src/app/(play)/me/DeleteAccount.tsx`
- Modify: `src/app/(play)/me/page.tsx`
- Test: `tests/unit/me-actions.test.ts`, `tests/unit/NicknameForm.test.tsx`, `tests/unit/DeleteAccount.test.tsx` (새 파일)

**Interfaces:**
- Consumes: `change_nickname`, `delete_my_account` (Task 2·3), `getMyStatus`(`nickname`, `nicknameChangeableAt`), `messageFor`, `formatKstDateTime`, `refresh`(`next/cache`), `redirect`(`next/navigation`)
- Produces:
  - `src/app/(play)/me/actions.ts` (`"use server"`)
    - `type NicknameState = { error?: string; done?: boolean; value?: string }`
    - `changeNickname(prev: NicknameState, form: FormData): Promise<NicknameState>`
      - 로그인 확인은 `completeOnboarding`과 같다. claims가 없으면 `redirect("/login")`이다.
      - `rpc("change_nickname", { p_nickname: String(form.get("nickname") ?? "").trim() })`
      - 오류면 `{ error: messageFor(code), value: <입력값 원문> }`, `not_authenticated`면 `redirect("/login")`이다.
      - 성공하면 `refresh()`를 부르고 `{ done: true }`를 돌려준다.
    - `type DeleteState = { error?: string }`
    - `deleteAccount(prev: DeleteState, form: FormData): Promise<DeleteState>`
      - `getMyStatus()`가 null이면 `redirect("/login")`이다.
      - `form.get("confirm")`이 지금 닉네임과 정확히 같지 않으면 `{ error: "닉네임을 정확히 입력해 주세요." }`이고 RPC를 부르지 않는다.
      - `rpc("delete_my_account")`가 오류면 `{ error: messageFor(code) }`다.
      - 성공하면 `supabase.auth.signOut({ scope: "local" })` 뒤 `redirect("/")`다.
  - `NicknameForm({ nickname: string; changeableAt: string | null })` (`useActionState`)
    - 입력칸의 `defaultValue`는 지금 닉네임(오류 뒤에는 `state.value`)이다. 도움말은 "2~12자, 한글·영문·숫자·_만 쓸 수 있어요. 7일에 한 번 바꿀 수 있어요."이다.
    - `changeableAt`이 있으면 입력칸과 "바꾸기" 버튼이 잠기고 `"{formatKstDateTime(changeableAt)}부터 바꿀 수 있어요."`가 보인다.
    - 성공하면 `role="status"`로 "닉네임을 바꿨어요.", 오류는 `role="alert"`다.
  - `DeleteAccount({ nickname: string })`
    - 처음에는 "회원 탈퇴" 버튼만 있다. 누르면 같은 자리에 안내가 펼쳐진다.
      - "칩, 칩 변동 내역, 게임 기록이 모두 지워지고 되돌릴 수 없어요."
      - "같은 구글 계정으로 다시 가입해도 가입 보너스는 다시 받을 수 없어요."
      - 라벨 `"확인을 위해 닉네임({nickname})을 입력해 주세요."`가 붙은 입력칸(`name="confirm"`)
      - "탈퇴하기"(submit), "취소" 버튼
    - "탈퇴하기"는 입력값이 닉네임과 정확히 같을 때만 눌린다. "취소"는 안내를 접고 입력을 지운다.
    - 오류는 `role="alert"`다.
  - `/me` 페이지 끝에 "닉네임 변경" 섹션(`NicknameForm`)과 "회원 탈퇴" 섹션(`DeleteAccount`)을 더한다.

- [ ] **Step 1: 실패하는 테스트 작성** (서버 액션은 `onboarding-action.test.ts`처럼 `next/navigation`, `next/cache`, `@/lib/supabase/server`, `@/lib/guard`를 mock한다)
  - `me-actions.test.ts`
    - `changeNickname trims and refreshes on success`: `p_nickname`이 `"Orbit"`(입력 `" Orbit "`), `refresh` 1회 호출, 결과 `{ done: true }`
    - `changeNickname returns the message and the raw input on error`: `nickname_cooldown` → `{ error: "닉네임은 7일에 한 번 바꿀 수 있어요.", value: " Orbit " }`, `refresh` 호출 없음
    - `deleteAccount refuses a mismatched confirmation`: 닉네임 `Nova`, 입력 `nova` → 오류 문구, `rpc` 호출 없음
    - `deleteAccount signs out locally and goes home`: 입력 `Nova` → `rpc("delete_my_account")`, `signOut({ scope: "local" })`, `redirect("/")`
    - `deleteAccount reports a server error`: rpc 오류 `not_onboarded` → `{ error: "가입 절차를 먼저 마쳐 주세요." }`, `signOut` 없음
  - `NicknameForm.test.tsx`
    - 지금 닉네임이 입력칸에 있다.
    - `changeableAt = "2026-12-11T07:05:00Z"`이면 입력칸과 버튼이 잠기고 `"12월 11일 16:05부터 바꿀 수 있어요."`가 보인다.
  - `DeleteAccount.test.tsx`
    - 처음에는 입력칸이 없다.
    - "회원 탈퇴"를 누르면 안내 두 문장과 입력칸이 나온다.
    - `"Nov"` 입력에는 "탈퇴하기"가 잠기고, `"Nova"`면 눌린다.
    - "취소"를 누르면 입력칸이 사라진다.
- [ ] **Step 2: 실패 확인.** `npx vitest run tests/unit/me-actions.test.ts tests/unit/NicknameForm.test.tsx tests/unit/DeleteAccount.test.tsx`. 기대 결과: FAIL
- [ ] **Step 3: 구현.** `node_modules/next/dist/docs/app/getting-started/mutating-data.md`(서버 액션, `useActionState`, `refresh`)와 `app/api-reference/functions/redirect.md`를 먼저 읽는다.
- [ ] **Step 4: 통과 확인.** `npm test`, `npm run lint`, `npm run build`. 기대 결과: 전부 통과
- [ ] **Step 5: 커밋.** `git commit -m "feat(me): change nickname and delete account"`

---

### Task 7: 개발 DB 반영과 실제 흐름 확인

**Files:**
- Modify: `docs/setup.md`
- DB: 개발 Supabase 프로젝트에 마이그레이션 1100~1400 적용

- [ ] **Step 1: 전체 확인.** `npm test`, `npm run lint`, `npm run build`. 기대 결과: 전부 통과
- [ ] **Step 2: 마이그레이션 적용.**
  - Supabase MCP `apply_migration`으로 1100, 1200, 1300, 1400을 순서대로 적용한다. name은 파일 이름에서 번호 뒤 부분이다(`ranking`, `ranking_schedule`, `profile`, `account_deletion`).
  - 적용 뒤 `supabase_migrations.schema_migrations`의 version을 파일 번호로 맞추고, `list_migrations`로 14개가 파일과 같은 번호인지 확인한다(2차 Task 12와 같은 방식).
  - `select jobname, schedule, command from cron.job;`이 `weekly-ranking-snapshot`, `5 15 * * 0`, `select public._snapshot_weekly_ranking(public._kst_week_start(now()) - 7)` 한 행인지 확인한다.
- [ ] **Step 3: 보안 advisor.** `get_advisors`(security)를 실행한다.
  - `rls_enabled_no_policy`에 `ranking_weeks`, `ranking_entries`가 새로 나오는 것은 의도한 것이다.
  - `authenticated_security_definer_function_executable`에는 RPC 15개만 나온다: 기존 11개 + `get_weekly_ranking`, `change_nickname`, `get_my_game_stats`, `delete_my_account`. `_` 함수가 나오면 안 된다.
  - 이 밖의 새 경고가 없어야 한다.
- [ ] **Step 4: SQL 확인** (각각 롤백하는 트랜잭션에서, `request.jwt.claims`로 사용자를 흉내 낸다)
  - `get_weekly_ranking(5)`가 위 모양을 돌려준다.
  - 지난주 `ranking_weeks` 행이 생긴다. 이건 확인 후 롤백한다.
  - 원장 합계와 잔액이 어긋난 행이 0개다.
  - **탈퇴는 실제로 누르지 않는다.** 브라우저에서 누르면 사용자의 개발 계정이 지워지고, 다시 가입해도 0칩이다. 대신 롤백하는 트랜잭션에서 `delete_my_account()`를 부르고, 같은 트랜잭션 안에서 `auth.users`·`profiles` 행이 사라지고 `deleted_identities`에 해시가 생기는지 본 뒤 롤백한다. 롤백 뒤 계정과 잔액이 그대로인지 확인한다.
- [ ] **Step 5: 점검 목록 갱신.** `docs/setup.md`
  - 마이그레이션 표에 4개를 더한다(14개).
  - 보안 점검 항목을 Step 3에 맞춘다.
  - "주간 랭킹 예약 작업" 확인 SQL(`cron.job`)과 "무료 플랜이 일시정지되면 예약 작업도 멈추지만, 다음에 랭킹을 열 때 지난주 기록이 채워진다"는 설명을 더한다.
  - §7 점검 목록에 다음을 더한다.
    - 로비 오른쪽(휴대폰에서는 아래)에 이번 주 상위 5명과 "전체 랭킹 보기"가 보인다. 판을 하나 끝내고 로비로 돌아오면 내 순위가 반영된다.
    - `/ranking`: 이번 주 기간, 규칙 한 줄, 내 순위, 상위 목록(내 줄 강조), 지난주 상위 10명이 보인다.
    - 메뉴에 로비 · 랭킹 · 내 정보 · 로그아웃이 있다.
    - `/me`: 연속 출석, 게임별 전적, 최근 칩 변동(게임 이름이 붙은 베팅·당첨)이 보인다.
    - 닉네임을 바꾸면 "닉네임을 바꿨어요."가 뜨고 랭킹에도 새 닉네임이 보인다. 바로 다시 바꾸려 하면 다음 가능 시각이 보이고 잠겨 있다.
    - "회원 탈퇴"를 펼치면 안내와 입력칸이 나오고, 닉네임을 정확히 입력해야 "탈퇴하기"가 눌린다(실제로 누르지 않는다).
    - 휴대폰 너비(375px)에서 랭킹 표와 게임 전적이 가로로 넘치지 않는다.
  - 기존 SQL 확인 아래에 "지난주 기록이 저장됐는지" 확인 SQL(`select week_start, count(e.*) from public.ranking_weeks w left join public.ranking_entries e using (week_start) group by week_start order by week_start desc limit 3;`)을 더한다.
- [ ] **Step 6: 실제 흐름 확인.** `npm run dev`로 띄운 브라우저에서 Step 5의 새 항목과 1·2차 항목 중 로비·게임 한 판씩을 확인한다. 닉네임 변경은 7일 제한이 걸리므로 확인 뒤 SQL로 `nickname_changed_at`을 되돌릴지 사용자에게 묻는다.
- [ ] **Step 7: 커밋.** `git commit -m "docs: add ranking and my page to the manual checklist"`

---

## 이번 계획에서 하지 않는 것

- 칩 변동 내역의 페이지 넘김(최근 50건만), 랭킹의 주 선택(이번 주와 지난주만)
- 개인정보처리방침에 탈퇴 후 보관 항목 적기, 약관 페이지: 5차
- 관리자 잔액 정정(`admin_adjust`) 함수와 운영 SQL 문서: 5차. 랭킹은 이미 판만 세므로 따로 뺄 필요가 없다.
- 2차에서 넘긴 게임 화면 공통 코드 정리, `round_id` 타입 정리
