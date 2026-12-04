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

`supabase/migrations/`의 마이그레이션 5개가 순서대로 적용되어야 한다.

| 파일 | 내용 |
|---|---|
| `20261204000100_core_schema.sql` | 테이블, RLS, 기본 권한 회수, 가입 트리거 |
| `20261204000200_economy_core.sql` | 난수, 판 시작·정산 내부 함수 |
| `20261204000300_onboarding_rewards.sql` | 온보딩, 출석, 구제 칩, 내 상태 |
| `20261204000400_roulette.sql` | 서버 룰렛 |
| `20261204000500_hardening.sql` | 최종 검토 보강(베팅 기록 정리, 온보딩 잔액, 시퀀스 권한, 구제 금액) |

화면 코드를 배포하기 전에 마이그레이션을 먼저 적용한다. 화면은 `get_my_status`의 `rescue_amount` 같은 최신 키를 기대한다.

## 3. 보안 점검

대시보드 **Advisors → Security Advisor**를 실행한다. 아래 항목만 나오면 정상이다.

- `rls_enabled_no_policy` (INFO): `banned_words`, `deleted_identities`. 클라이언트가 읽지 않는 표라 정책을 일부러 두지 않았다.
- `authenticated_security_definer_function_executable` (WARN): `claim_daily`, `claim_rescue`, `complete_onboarding`, `get_my_status`, `play_roulette`. 로그인한 사용자가 부르도록 만든 RPC 5개다.

이 밖의 항목이 나오면 배포하지 않고 원인을 먼저 찾는다.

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

원장 합계가 잔액과 같은지 SQL Editor에서 확인한다.

```sql
select p.nickname, p.balance, coalesce(sum(l.amount), 0) as ledger_sum
from public.profiles p
left join public.ledger l on l.user_id = p.id
group by p.id
having p.balance <> coalesce(sum(l.amount), 0);
```

결과가 0행이면 정상이다.
