# 개발 환경 설정

HORIZON을 내 컴퓨터에서 실제 Supabase 프로젝트에 연결해 돌리는 방법이다. 이 문서에는 비밀값을 적지 않는다. `<ref>`는 내 Supabase 프로젝트 ID로 바꿔 읽는다(대시보드 주소 `https://supabase.com/dashboard/project/<ref>`에 있다).

## 준비물

- Node.js 20.9 이상(Next.js 16 최소 요구 버전)
- Supabase 계정(무료 플랜이면 충분하다)
- Google Cloud 계정

## 1. Supabase 프로젝트 만들기

1. Supabase 대시보드에서 새 프로젝트를 만든다. 이름은 `horizon-dev`, 리전은 서울(`ap-northeast-2`)로 한다.
2. 데이터베이스 비밀번호는 비밀번호 관리자에 보관한다. 채팅, 이슈, 커밋에는 남기지 않는다.

## 2. 마이그레이션 적용

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push
```

`db push`가 데이터베이스 비밀번호를 물으면 직접 입력한다. 공유하는 터미널 기록이나 채팅에 붙여 넣지 않는다.

`supabase/migrations/`의 마이그레이션 14개가 순서대로 적용되어야 한다.

| 파일 | 내용 |
|---|---|
| `20261204000100_core_schema.sql` | 테이블, RLS, 기본 권한 회수, 가입 트리거 |
| `20261204000200_economy_core.sql` | 난수, 판 시작·정산 내부 함수 |
| `20261204000300_onboarding_rewards.sql` | 온보딩, 출석, 구제 칩, 내 상태 |
| `20261204000400_roulette.sql` | 서버 룰렛 |
| `20261204000500_hardening.sql` | 최종 검토 보강(베팅 기록 정리, 온보딩 잔액, 시퀀스 권한, 구제 금액) |
| `20261204000600_lock_order.sql` | 잠금 순서 통일(프로필 → 판) |
| `20261204000700_balance_version.sql` | 내 상태에 잔액 버전 추가 |
| `20261204000800_plinko.sql` | 서버 플링코 |
| `20261204000900_slots.sql` | 서버 슬롯 |
| `20261204001000_mines.sql` | 서버 마인즈(숨긴 보드, 이어하기), 마인즈 진행 중 구제 칩 막기 |
| `20261204001100_ranking.sql` | 주간 랭킹(이번 주 순위, 지난주 기록 저장) |
| `20261204001200_ranking_schedule.sql` | 주간 랭킹 예약 작업(월요일 00:05 KST에 지난주 기록 저장) |
| `20261204001300_profile.sql` | 내 정보(게임별 전적, 닉네임 변경) |
| `20261204001400_account_deletion.sql` | 회원 탈퇴 |

화면 코드를 배포하기 전에 마이그레이션을 먼저 적용한다. 화면은 `get_my_status`의 `rescue_amount` 같은 최신 키를 기대한다.

## 3. 보안 점검

대시보드 **Advisors → Security Advisor**를 실행한다. 아래 항목만 나오면 정상이다.

- `rls_enabled_no_policy` (INFO): `banned_words`, `deleted_identities`, `mines_boards`, `ranking_entries`, `ranking_weeks`. 클라이언트가 직접 읽지 않는 표라 정책을 일부러 두지 않았다. 이 표들은 SECURITY DEFINER 함수만 읽는다. `mines_boards`는 지뢰 위치가 들어 있어 클라이언트가 읽으면 안 된다.
- `authenticated_security_definer_function_executable` (WARN): `change_nickname`, `claim_daily`, `claim_rescue`, `complete_onboarding`, `delete_my_account`, `get_my_game_stats`, `get_my_status`, `get_weekly_ranking`, `mines_cashout`, `mines_current`, `mines_reveal`, `mines_start`, `play_plinko`, `play_roulette`, `play_slots`. 로그인한 사용자가 부르도록 만든 RPC 15개다. 이름이 `_`로 시작하는 함수가 이 목록에 나오면 안 된다.
- `auth_leaked_password_protection` (WARN): 비밀번호 로그인을 쓰지 않으므로(구글만) 해당 없다.

이 밖의 항목이 나오면 배포하지 않고 원인을 먼저 찾는다.

### 주간 랭킹 예약 작업

지난주 기록은 매주 월요일 00:05 KST(일요일 15:05 UTC)에 예약 작업이 저장한다. SQL Editor에서 작업이 등록되어 있는지 확인한다.

```sql
select jobname, schedule, command, username, active from cron.job;
```

`weekly-ranking-snapshot` 행이 있어야 한다. `schedule`은 `5 15 * * 0`, `command`는 `select public._snapshot_weekly_ranking(public._kst_week_start(now()) - 7)`, `username`은 `postgres`, `active`는 true다.

무료 플랜이 일시정지되면 예약 작업도 멈춘다. 그 사이에 건너뛴 작업은 다시 돌지 않지만, 다음에 랭킹을 열 때 지난주 기록이 채워진다. 월요일 00:00 KST 직후 첫 랭킹 조회가 예약 작업보다 먼저 지난주 기록을 저장할 수도 있다.

### 탈퇴 안전 점검

`auth.users`와 `public.profiles`를 가리키는 외래 키가 모두 `cascade`(`c`)나 `set null`(`n`)인지 확인한다. 탈퇴할 때 막히는 키가 없어야 한다.

```sql
select conrelid::regclass, conname, confdeltype
from pg_constraint
where contype = 'f'
  and confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
  and confdeltype not in ('c', 'n');
```

결과가 0행이면 정상이다.

## 4. 로그인(OAuth) 설정

로그인은 구글만 쓴다. 카카오 로그인은 카카오 디벨로퍼스 운영정책상 카지노 주제 서비스에 쓸 수 없다(설계 문서 5.7).

Google 콘솔에는 아래 Supabase 콜백 주소를 넣는다. Supabase의 URL Configuration에는 이 주소가 아니라 앱 주소를 넣는다(아래 Supabase 항목).

```
https://<ref>.supabase.co/auth/v1/callback
```

### Google

1. Google Cloud Console에서 프로젝트를 고르고 **Google 인증 플랫폼**(OAuth 동의 화면)을 설정한다. 앱이 테스트 상태라면 로그인할 계정을 테스트 사용자로 추가한다.
2. **클라이언트 → 클라이언트 만들기**에서 유형을 "웹 애플리케이션"으로 고른다.
   - 승인된 JavaScript 원본: `http://localhost:3000`
   - 승인된 리디렉션 URI: 위의 Supabase 콜백 주소
3. 발급된 클라이언트 ID와 보안 비밀번호는 Supabase 대시보드에만 입력한다.

### Supabase

1. **Authentication → Sign In / Providers**에서 Google을 켜고 위 값을 입력한다.
2. **Authentication → URL Configuration**
   - Site URL: `http://localhost:3000`
   - Redirect URLs: `http://localhost:3000/auth/callback`

## 5. 환경 변수

프로젝트 루트에 `.env.local`을 만든다. 값은 대시보드 **Project Settings → API Keys**에서 가져온다.

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<sb_publishable_로 시작하는 키>
```

- `.env.local`은 `.gitignore`에 들어 있다. `git status`에 보이지 않는지 확인한다.
- service role 키(`sb_secret_…`)는 이 앱에 필요 없다. 어떤 파일에도 넣지 않는다.

## 6. 실행과 테스트

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # DB 테스트(PGlite)와 화면 테스트. Supabase 연결이 필요 없다.
npm run lint
npm run build   # 환경 변수 없이도 통과해야 한다
```

## 7. 실제 흐름 확인

휴대폰 너비(375px)와 PC에서 각각 확인한다.

- [ ] 구글 로그인 → 온보딩(닉네임, 동의 두 개) → 로비 잔액 10,000
- [ ] 출석 → +1,000이 보이고 버튼이 비활성화된다
- [ ] 룰렛에서 빨강 500 → 휠이 돌고 결과가 뜨고 잔액이 바뀐다
- [ ] 돌리기를 아주 빠르게 두 번 눌러도 한 판만 진행된다(도는 동안 버튼이 잠긴다. 서버의 연속 요청 제한 `too_fast`는 DB 테스트가 확인한다)
- [ ] 로그아웃 → `/lobby`로 가면 `/login`으로 이동한다
- [ ] 한 탭에서 로그아웃하고 다른 탭에서 돌리기를 누르면 `/login`으로 이동한다
- [ ] 플링코: 떨어뜨리면 공이 경로대로 내려가 강조된 칸 바로 위에 멈추고(배당 숫자가 가려지지 않는다), 그 뒤에 잔액이 바뀐다
- [ ] 슬롯: 릴이 차례로 멈춘 뒤에 결과와 잔액이 바뀐다. 배당표가 보인다
- [ ] 마인즈: 시작하면 베팅이 빠지고, 칸을 열 때마다 "멈추기 ◆ 금액"이 오른다. 지뢰를 열면 지뢰 3개가 모두 보인다. 진행 중에 로비로 나갔다 오면 이어서 한다
- [ ] 공이 떨어지거나 릴·휠이 도는 중에 로비로 나갔다 돌아오면 바로 다시 할 수 있고, 잔액은 그 판 결과 그대로다
- [ ] 휴대폰 너비(375px)에서 네 게임의 베팅 바가 칩 한 줄, 베팅 표시와 버튼 한 줄로 보인다
- [ ] 로비 오른쪽(휴대폰에서는 아래)에 이번 주 상위 5명과 "전체 랭킹 보기"가 보인다. 판을 하나 끝내고 로비로 돌아오면 내 순위가 반영된다
- [ ] 랭킹을 불러오지 못하면 로비 랭킹 카드에 "랭킹을 불러오지 못했어요."와 "다시 시도"가 보이고, 로비의 나머지는 그대로 보인다
- [ ] `/ranking`: 이번 주 기간, 규칙 한 줄, 내 순위, 상위 목록(내 줄 강조), 지난주 상위 10명이 보인다. 제재된 플레이어는 이번 주 순위와 지난주 상위 10명에서 제재되어 있는 동안 보이지 않는다
- [ ] 메뉴에 로비 · 랭킹 · 내 정보 · 로그아웃이 있다
- [ ] `/me`: 연속 출석, 게임별 전적, 최근 칩 변동(게임 이름이 붙은 베팅·당첨)이 보인다
- [ ] 닉네임을 바꾸면 "닉네임을 바꿨어요."가 뜨고 랭킹에도 새 닉네임이 보인다. 바로 다시 바꾸려 하면 다음 가능 시각이 보이고 잠겨 있다
- [ ] "회원 탈퇴"를 펼치면 안내와 입력칸이 나오고, 닉네임을 정확히 입력해야 "탈퇴하기"가 눌린다. 개발 계정에서는 실제로 "탈퇴하기"를 누르지 않는다. 계정이 지워지고 다시 가입하면 칩이 0에서 시작한다
- [ ] 휴대폰 너비(375px)와 640px 안팎에서 `/me`를 확인한다. 게임 전적 줄은 어느 너비에서나 줄바꿈되고 가로 스크롤이 생기지 않는다. 랭킹 표도 가로로 넘치지 않는다
- [ ] 개발자 도구에서 네트워크를 끊고 실행하면 "인터넷 연결을 확인해 주세요."가 뜨고 화면이 새로고침되지 않는다

원장 합계가 잔액과 같은지 SQL Editor에서 확인한다.

```sql
select p.nickname, p.balance, coalesce(sum(l.amount), 0) as ledger_sum
from public.profiles p
left join public.ledger l on l.user_id = p.id
group by p.id
having p.balance <> coalesce(sum(l.amount), 0);
```

결과가 0행이면 정상이다.

진행 중인 마인즈 판의 기록에 지뢰 위치가 없는지 확인한다.

```sql
select id, detail
from public.game_rounds
where game = 'mines' and status = 'active' and detail ? 'mines';
```

결과가 0행이면 정상이다.

지난주 기록이 저장됐는지 확인한다.

```sql
select week_start, count(e.*)
from public.ranking_weeks w
left join public.ranking_entries e using (week_start)
group by week_start
order by week_start desc
limit 3;
```

주가 하나 이상 나오고, 참가자가 있던 주는 개수가 0보다 커야 한다.
