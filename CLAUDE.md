# 노원 문화달력 (munhwa-life)

노원구민을 위한 비영리 문화 안내 "노원 문화달력"(만든 곳: 블루엠파트너스). 청춘극장 상영표와 주말 무료 행사를 보여 주는 정적 사이트. GitHub Pages로 배포한다.
요구정의서: https://claude.ai/artifact/X8bXZucTmFwLGHGdG2zKxZ

## 규칙

- 빌드 도구·패키지 없음. HTML·CSS·JavaScript 파일만 쓴다.
- **자동 수집 작업은 `data/` 아래 JSON만 바꾼다.** `*.html`, `assets/`, `schema/`, `scripts/`, `.github/`는 건드리지 않는다.
- 데이터를 바꾼 뒤에는 반드시 `node scripts/validate.mjs`를 실행해 통과해야 커밋한다. main에 올라가면 GitHub Actions가 같은 검사를 다시 하고, 통과할 때만 배포한다.
- 날짜는 모두 `YYYY-MM-DD`, 시간은 `HH:MM`(서울 시각).

## 디자인 규칙

`assets/style.css` 맨 위 주석이 기준이다. 대표 색은 초록(`--brand`), 주황(`--accent`)은 다음 상영·마감에만. 글자 16px 이상, 누르는 곳 48px 이상, 대비 4.5:1 이상. 날짜는 "11월 28일(토)", 시간은 "오후 2:30"으로 화면에서 바꿔 보여 주므로 데이터는 `YYYY-MM-DD`·`HH:MM` 그대로 둔다.

## 데이터 파일

| 파일 | 내용 |
|---|---|
| `data/venues.json` | 상영관 3곳 (`nowon`, `junggye`, `bukseoul`). `short`는 화면에 붙는 약칭(구청·중계·북서울), `area`는 동네, `lat`·`lng`는 약도 좌표. 거의 안 바뀜 |
| `data/films.json` | 영화 제목 → `{info, director, cast, synopsis, trailer, trailerChannel}`. `info`는 "2015 · 미국 코미디 드라마"처럼 연도·나라·장르 한 줄(출연은 `cast`에 따로). `director`는 감독, `cast`는 주연 2~4명을 쉼표로("로버트 드 니로, 앤 해서웨이"). `synopsis`는 결말을 밝히지 않는 2~3문장·150자 이내 줄거리. 모르면 각각 `null`. **포스터는 저작권 때문에 넣지 않는다**(화면은 예고편 미리보기 그림이나 제목 카드). `trailer`는 YouTube 예고편 영상 번호 11자(주소 전체가 아님), 없으면 `null`. `trailerChannel`은 그 영상을 올린 채널 이름 |
| `data/cheongchun/YYYY-MM.json` | 그 달 상영 목록 |
| `data/weekend/YYYY-MM-DD.json` | 그 주말 무료 행사. 파일 이름은 **토요일** 날짜 |
| `data/places.json` | 나들이 장소(공원·숲길 등). `season`은 계절 행사 안내(일정이 발표 전이면 그렇다고 적는다). `lat`·`lng`는 약도 좌표(지도에서 확인한 값). 사실과 출처 링크만, 사진·소개 글은 옮기지 않고 직접 쓴다. 자동 수집 대상 아님(사람이 고름) |
| `data/index.json` | 있는 달·주말 목록과 마지막 업데이트 날짜 |

형식 규칙은 `schema/*.schema.json`에 있다.

### 월말 상영표 수집 (매달 말일, 다음 달분)

1. `data/cheongchun/<다음달>.json` 작성. 휴관은 `{"venue": "...", "dates": [...], "closed": true, "note": "휴관"}`.
2. 새 영화는 `data/films.json`에 추가 (이미 있는 영화는 그대로 재사용).
   - 예고편은 **배급사·제작사·극장·영화제·방송사의 공식 채널** 영상만 쓴다. 개인이 올린 영상, 예고편 모음 채널은 쓰지 않는다. 공식 영상이 없으면 `null`(화면에 제목 카드가 나옴).
   - 확인: `https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=<번호>` 가 200이어야 하고(401·404면 다른 사이트 재생이 막힌 것), 응답의 `author_name`을 `trailerChannel`에 그대로 적는다.
   - 감독·출연은 위키백과·한국영화데이터베이스(KMDb) 등 두 곳 이상에서 맞춰 보고 적는다. 판이 여러 개인 영화(리메이크 등)는 어느 판인지 확실할 때만 적고, 아니면 `null`.
   - 줄거리는 **직접 새로 쓴다**. 네이버·다음 영화, 배급사 소개문, 위키백과 문장을 그대로 옮기지 않는다. 두 곳 이상의 줄거리를 읽고 사실만 맞춘 뒤, 결말을 밝히지 않게 2~3문장으로 쓴다.
   - 영화사 포스터, 블로그·기관 사이트의 사진이나 설명 글을 그대로 가져오지 않는다. 사실 정보(날짜·제목·장소)만 옮기고 출처 링크를 단다.
3. `data/index.json`의 `cheongchun.months`에 달 추가, `cheongchun.updated`를 오늘 날짜로.
4. `node scripts/validate.mjs` 통과 → 커밋 → main에 push.

### 월요일 주말 행사 수집

1. `data/weekend/<이번 토요일>.json` 작성. 항목:
   - `category`: `공연` | `전시` | `도서관`
     - 체험(만들기·숲 탐방·가족 프로그램 등)은 넣지 않는다.
     - 어린이 대상 행사도 넣지 않는다: 인형극, 동요 음악회, 어린이극장 공연, 어린이 박물관(서울상상나라 등) 전시, 어린이 체험. 도서관 행사도 같다.
     - 나이 제한이 있는 어르신 전용 공연·행사(예: "60세 이상 노원구민 무료")도 넣지 않는다. 청춘극장 상영표는 따로 다루므로 해당 없음.
     - `도서관`은 노원중앙도서관·의정부음악도서관에서 그 주말에 열리는 행사(공연·강연·영화·전시 등) 전부. 이때 `library`에 도서관 이름을, `kind`에 종류(`공연` | `전시` | `강연` | `영화` | `감상` | `기타`)를 적는다. `kind`가 `공연`·`감상`(음악 감상회 등)·`강연`(작가와의 만남 등)이면 공연 탭에도, `전시`면 전시 탭에도 함께 보인다.
   - `zone`: `nowon`(노원구) | `near`(도봉·강북·중랑·성북·의정부) | `seoul`(그 외 서울)
   - `name`, `gu`, `place`, `period`(기간), `time`, `reservation`(예: "필요", "불필요", "현장 접수")
   - `lastWeekend`: 이번 주말이 마지막이면 `true`
   - `caution`: 예 "무료 여부 확인 필요" (없으면 생략 또는 `null`)
   - `url`: 상세 링크
2. `data/index.json`의 `weekend.weekends`에 날짜 추가, `weekend.updated`를 오늘 날짜로. 지난 주말 파일은 지우지 않는다("지난 주말 보기"에 쓰임).
3. 검사 통과 → 커밋 → push.

## 로컬 확인

```bash
python3 -m http.server 8000
```

브라우저에서 http://localhost:8000 . 다른 날짜 기준으로 보려면 `?today=2026-12-10` 를 붙인다.
