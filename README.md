# dortory · 도토리

서천에서 일하는 외국인노동자의 주거·통근 상담과 입주 행정 업무를 지원하는 웹 서비스입니다. 랜딩 페이지, 지도 중심 대시보드, 상담·서류 처리 화면과 서버 소스를 함께 관리합니다.

## 팀원 시작하기

GitHub 계정에 저장소 접근 권한을 받은 뒤 코드를 내려받습니다.

```bash
git clone https://github.com/anscjf/dortory.git
cd dortory
git switch -c feature/my-task
```

작업을 마치면 브랜치를 올리고 Pull Request에서 변경 내용을 검토합니다.

```bash
git add <수정한 파일>
git commit -m "변경 내용 설명"
git push -u origin feature/my-task
```

## 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| `site/index.html` | 랜딩 페이지와 대시보드 진입점 |
| `site/styles.css`, `site/layout.css`, `site/rag.css` | 공통 스타일과 화면 배치 |
| `site/app.js`, `site/views.js`, `site/dashboard.js` | 화면 전환과 상담·주거 매칭 UI |
| `site/user-interface.js`, `site/interface.css` | 첫 화면·5종 주거 검색·관심 주택·검색 결과 목록 |
| `site/housing-fit*.js`, `site/housing-fit.css` | 맞춤 주거 추천·왕복 통근 근거·주택 비교 PDF |
| `site/map-explorer.js`, `site/map-explorer.css` | 실지도·2D/3D·위치 검색·선택·현재 위치·주거/사업장 묶음 표시 |
| `site/intake-interface.js`, `site/intake-interface.css` | 단계별 신청·제출 전 확인·임시 저장·항목별 수정 |
| `site/staff-interface.js`, `site/staff-interface.css` | 상담 목록·처리 상태·일정·상세 업무 화면 |
| `site/management-*.js`, `site/staff-management.*`, `site/case-management.*` | 운영 지표·업무 배분·개별 상담 설정·Excel 보고 |
| `site/intake-analysis.*`, `worker/intake-analysis.js` | 원문 근거가 있는 상담 수치 추출·검토·확인 질문 |
| `site/case-exports.js`, `site/i18n.js` | 10언어 PDF·상담/조사 자료 Excel·언어별 화면 문구 |
| `site/housing-research.json`, `site/workplaces.json` | 출처·기준일을 포함한 주거 현황과 사업장 명부 |
| `site/support-data.json`, `site/support-interface.js` | 대상별 외국인 지원기관·사업·준비 목록·공식 근거 |
| `site/map.js` | 지도 표식과 주거·통근 경로 |
| `site/workspace.js`, `site/admin-log.js` | 서버 연동과 관리자 활동 로그 |
| `site/forms*.js`, `site/field-intake.js`, `site/aftercare.js` | 서식 작성·PDF 출력·현장 접수·입주 후 관리 |
| `site/assets`, `site/forms`, `site/vendor` | 로고·지도·글꼴, PDF 서식과 라이브러리 |
| `worker` | 상담 저장·관리자 인증·자료 검색·메일 발송 서버 코드 |
| `drizzle` | D1 데이터베이스 마이그레이션 |
| `scripts` | Worker 빌드와 Vercel 소스 준비 |
| `deployment/vercel` | Vercel API 게이트웨이와 Google 로그인 |
| `.openai/hosting.json` | 기존 Sites Worker 프로젝트 연결 정보 |

## 화면 미리보기

Node.js 24 이상에서 저장소 루트의 아래 명령을 실행합니다.

```bash
npm run dev
```

브라우저에서 `http://127.0.0.1:4173`을 엽니다. 이용자·관리자 화면, 실제 상담 처리와 SQLite 저장을 로컬에서 확인할 수 있습니다. 로컬 미리보기는 예시 계정으로 로그인하며 최초 상담 5건과 주택 3건에 ‘예시’를 표시합니다. 데이터는 `.local/dortory.sqlite`에 보관되며 서버를 다시 시작해도 유지됩니다. 로컬 서버는 127.0.0.1에만 열립니다.

`node scripts/dev.mjs --check`는 별도 메모리 DB에서 마이그레이션·인증·공개 자료·상담 처리 검증을 실행합니다. 실제 Google 로그인과 메일 발송은 배포 환경의 인증 설정을 사용합니다.

## 조사 데이터와 지도

주거 조사 자료 2,459건과 사업장·작업 거점 376곳을 수집했습니다. 주거 조사 자료는 공동주택 공시자료를 주소·동별로 묶은 327건, OSM 주거 건물 863건, 상층 공간 게시 2건, 13개 읍·면의 국토교통부 표준단독주택 1,267건으로 구성됩니다. 상가 게시물은 현재 용도와 원문을 표시합니다.

사업장 명부는 등록공장 267곳, 제조업소 79곳, 농업시설 18곳, 항구 9곳, 공공 사업장 3곳입니다. 좌표가 있는 주거 조사 자료 2,437건과 사업장 134곳을 지도에 표시하며, 시설 대표점과 주소 위치를 `coordinateSource.precision`으로 구분합니다.

```bash
node scripts/import-catalog.mjs
```

이 명령은 출처와 고유 ID를 검사하고 조사 파일을 로컬 DB에 반영합니다. 같은 파일의 반복 반영은 건너뜁니다. 상담·주택 대장과 조사 자료는 별도 테이블에 저장됩니다. API는 `/api/catalog/research`, `/api/workplaces`이며 지역·이름·자료 유형 검색과 페이지 조회를 지원합니다. 공개 주택 목록에는 담당자가 등록하고 입주 조건과 공개 여부를 확인한 주택만 게시합니다.

실지도는 MapLibre GL과 OpenFreeMap을 사용합니다. 3D 건물·지형, 주거·사업장 묶음 표시, 장소 검색과 위치 선택을 지원합니다. 현재 위치는 버튼을 누른 뒤 브라우저 위치 권한을 통해 받습니다. 지도에서 집과 근무지를 찍고 출근·퇴근의 도보 및 버스 경로를 확인할 수 있습니다. 도보는 OpenStreetMap 보행 네트워크 기반이며, 버스 경로는 충남 BIS의 노선과 정류장 순서를 사용합니다. 정류장별 운행 시각을 확인할 수 없는 경우 대기시간을 뺀 이동 예상 시간을 표시합니다. 역·교통 거점 검색은 기차역 3곳과 국토교통부 정류장 자료를 사용합니다.

`site/transit-data.json`에는 국토교통부 정류장 1,088곳과 충남 BIS 보완 정류장 1곳, 상세 노선 120개, 서천여객 2026년 3월 15일 공개 시간표의 92개 노선·206회 운행 자료가 들어 있습니다. 경로 결과에는 확인된 정류장 시각과 공식 시간표 링크를 표시합니다.

## 다국어와 내보내기

한국어·베트남어·인도네시아어·테툼어·네팔어·크메르어·필리핀어·태국어·영어·중국어를 선택할 수 있습니다. 추가 8개 언어는 기계번역 초안으로, 공개 운영 전 원어민 검수가 필요합니다. 이용자의 상담 안내 PDF는 선택 언어와 한국어를 함께 수록합니다. 관리자는 상담·주택·통근·입주 후 요청을 실제 Excel 파일로 내려받을 수 있으며 조사 자료도 별도 Excel로 저장할 수 있습니다.

화면 개편에서 참고한 13개 서비스의 공개 화면과 적용 내용은 [design-references.md](design-references.md)에 정리했습니다.

생활·지원 화면은 일반 근로자·계절근로자·다문화가족 등의 상황에 따라 기관·사업 안내 15건을 분류합니다. 공식 자료 24건에 대상·연락처·자료 확인일을 연결하고, 상시 상담·사업 참고·모집 종료를 구분합니다. 가족센터 베트남어 통번역, 결혼이민자 교육 사업 이력, 충남노동권익센터, 외국인주민 통합지원콜센터, 119 응급신고 통역 등을 포함합니다. 지원 안내는 한국어·베트남어·영어로 제공되며 다른 화면 언어에서는 영어 안내를 표시합니다.

메인 포구 사진의 원본은 EBS 「한국기행」의 공유마당 제공 자료입니다. [공유마당 원본](https://gongu.copyright.or.kr/gongu/wrt/wrt/view.do?menuNo=200018&wrtSn=13064531)

주택정보 카드에서는 게시 사진과 동일 주소에서 공개된 세대의 사진을 볼 수 있습니다. 사진을 누르면 원본 이미지가, ‘매물 원문’을 누르면 게시 페이지가 열립니다. 촬영 지점이 확인된 건물에는 해당 좌표 방향으로 맞춘 카카오맵 로드뷰를 연결합니다. 여러 동이 하나의 주소를 쓰는 단지는 주소 기준 촬영 지점을 표시합니다.

실제 사진이 없는 카드에는 건물 일러스트가 나타납니다. 그림 아래에서 확인된 로드뷰를 열 수 있으며, 촬영 지점 확인에 필요한 좌표가 없으면 도로명주소 지도를 엽니다.

주택과 단지의 위치는 OpenStreetMap 기여자와 OpenAddresses에 보관된 행정안전부의 2017년 2월 도로명주소 출입구 자료를 대조했습니다. [OpenStreetMap 출처](https://www.openstreetmap.org/copyright) [OpenAddresses 자료 구성](https://github.com/openaddresses/openaddresses/blob/master/sources/kr/44/provincewide.json)

카드 안에 실시간 로드뷰를 표시하려면 `KAKAO_MAPS_JAVASCRIPT_KEY`에 카카오맵 JavaScript 키를 설정하고 Kakao Developers에 사이트 도메인을 등록합니다. 로컬 미리보기에서는 `.env.local`에 키를 설정합니다. 키가 없으면 카카오맵 로드뷰 링크를 엽니다. [카카오맵 Web API 가이드](https://apis.map.kakao.com/web/guide/)

## AI 도토리 챗봇

모든 화면 오른쪽 아래에서 사이트 기능 안내와 공식 자료를 대화로 찾을 수 있습니다. API 키가 없으면 AI 답변과 구분되는 사이트 안내 모드로 동작합니다. Claude 연결 후에는 로그인한 이용자가 선택한 언어로 질문하고 이어서 대화할 수 있습니다. 챗봇은 상담 접수·수정이나 개인 상담 기록 조회를 수행하지 않습니다.

로컬에서는 `.env.example`을 참고해 Git에서 제외된 `.env.local`에 `ANTHROPIC_API_KEY`를 설정하고 `npm run dev`를 다시 실행하세요. `ANTHROPIC_MODEL`로 모델을 바꿀 수 있으며 기본값은 `claude-haiku-5-5`입니다. 기존 셸 환경변수가 있으면 그 값을 우선합니다. 배포에서는 같은 두 값을 **Sites Worker의 서버 환경변수**에 등록합니다. Vercel이나 `site/` 파일에 키를 넣지 않습니다.

챗봇에는 직접 입력한 대화와 공개된 화면 종류·공식 근거만 전달합니다. 상담 대장·신청서 입력·문서 원문을 자동으로 전송하지 않습니다. 챗봇 대화는 현재 브라우저 메모리에서만 유지되고 새로고침·대화 지우기로 사라집니다. 서버는 챗봇 원문 대화를 저장하지 않으며 남용 방지를 위해 계정 식별자의 해시와 요청 횟수만 만료 시각과 함께 보관합니다. 챗봇 AI 이용 한도는 계정당 분당 6건, 한국시간 하루 60건입니다. 연결 장애에는 사이트 안내로 전환합니다.

```bash
npm run check:chat
```

이 검증은 실제 API 키를 사용하지 않고 모의 Claude 응답으로 인증·요청 제한·공식 근거·연속 대화·오류 복구와 배포 게이트웨이 연결을 확인합니다.

## 관리자 운영·상담 분석

관리자 업무함은 기한 지연·미배정·오늘 할 일·7일 내 입주·단계별 건수와 담당자별 업무량을 보여 줍니다. 검색·권역·언어·접수일 범위로 좁히고, 최대 50건의 담당자·기한·우선순위·다음 할 일을 선택한 항목만 일괄 변경합니다. 완료된 상담도 기관 연계나 사후관리가 남으면 업무량에 포함합니다.

한 명이 이어서 처리할 수 있도록 ‘내 담당 업무’, ‘내게 배정’, 개별 상담의 담당·기한·다음 할 일 저장과 오늘·내일·3일 후 기한 입력을 제공합니다. 상담을 마친 뒤 현재 업무 목록의 순서로 다음 상담을 열 수 있습니다. 분석한 수치·인용문·검토 상태와 추가 확인 질문은 복사해 상담 연락에 활용할 수 있습니다.

각 상담의 ‘상담 내용 분석’에서 메모를 편집한 후 Anthropic에 직접 분석을 요청할 수 있습니다. 명시된 예산·인원·근무 시각·입주일·최대 통근시간을 인용문과 함께 추출하고, 미확인 조건은 질문으로 남깁니다. 수치와 계산 결과는 본인 진술에서 정리한 초안이며 생활 형편의 위험 점수가 아닙니다. 관리자가 검토 완료를 표시해도 기존 상담 조건과 단계를 자동으로 바꾸지 않습니다. 분석할 입력란만 전송하고 전화번호·이메일·신분번호 등을 먼저 가립니다. 가린 원문·분석 결과·검토 이력은 해당 상담에 저장하며 관리자에게만 제공합니다.

현재 목록·선택 상담·전체 상담을 실제 Excel 파일로 내려받습니다. 운영요약·상담관리·할일목록·기관연계와 분석이 있을 때 상담분석 시트를 포함합니다. 날짜·금액·시간·비율은 계산 가능한 셀이고 미확인은 빈칸입니다. 화면과 동일한 집계 정의, 범위·기준일, 원문 근거와 초안/검토 상태를 제공합니다. Excel 파일을 수정해도 웹 상담에 자동으로 반영되지는 않습니다.

`npm run check:management`, `npm run check:analysis`, `node scripts/dev.mjs --check`로 검증합니다. 분석도 위 서버 키를 사용하며 키에 따라 `ANTHROPIC_WORKSPACE_ID`가 필요할 수 있습니다. 자세한 정의는 [운영관리 문서](docs/admin-management.md)를 참고하세요.

## Worker 빌드

Node.js 24 이상에서 실행합니다.

```bash
npm run build
```

`scripts/build.mjs`가 화면 파일, 검색용 공개 자료와 서버 소스를 결합해 `dist/server/index.js`를 생성합니다. 데이터베이스 스키마와 Sites 바인딩 설정도 빌드 디렉터리에 복사합니다. Sites에 게시할 때는 대상 프로젝트의 ID를 `.openai/hosting.json`에 설정합니다.

## 서버와 인증 연결

현재 구성은 Vercel에서 공개 화면과 Google OAuth를 제공하고, Sites Worker와 D1에서 상담·주택 대장·세션·활동 로그·메일 발송 상태를 관리합니다. Worker의 데이터베이스 바인딩 이름은 `DB`이며, 스키마는 `drizzle`의 마이그레이션 순서대로 적용합니다.

환경변수 이름은 `.env.example`에 정리돼 있습니다. 각 배포 환경의 설정 화면에 값을 등록합니다. Vercel과 Worker의 `DORTORY_VERCEL_SECRET`은 같은 값으로 설정하고, Google의 승인된 리디렉션 URI를 `DORTORY_PUBLIC_ORIGIN/auth/google/callback`에 맞춥니다.

| 환경 | 필요한 설정 |
| --- | --- |
| Sites Worker | `DB`, `DORTORY_ADMIN_EMAIL`, `DORTORY_VERCEL_SECRET` |
| Vercel | `DORTORY_VERCEL_SECRET`, `DORTORY_ORIGIN_ACCESS`, `DORTORY_PUBLIC_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| 메일 발송 | 관리자 Google 계정의 Gmail 발신 연결 또는 `RESEND_API_KEY`와 `DORTORY_MAIL_FROM` |
| 기존 계정 기록 연결 | 필요할 때 `DORTORY_LEGACY_OWNER_ID` 설정 |

`deployment/vercel/api/gateway.mjs`의 `SOURCE`는 현재 Sites Worker 주소를 가리킵니다. 별도 백엔드 프로젝트로 이전할 때 이 주소와 `.openai/hosting.json`의 프로젝트 연결 정보, 각 환경의 인증 설정을 함께 확인합니다.

## Vercel 배포 파일 준비

저장소 루트에서 별도 디렉터리를 지정합니다.

```bash
node scripts/prepare-vercel.mjs ../dortory-vercel
cd ../dortory-vercel
npm ci
npm run build
```

이 디렉터리가 Vercel 프로젝트의 루트입니다. 현재 공개 주소 검증은 `https://<프로젝트>.vercel.app` 형식을 사용합니다. 인증과 메일 연결의 상세 절차는 [배포 안내](deployment/README.md)에 있습니다.

## 디자인과 자료

흰색 바탕, 도토리 로고의 파란색 포인트와 Noto Sans KR을 사용합니다. 로고와 지도·이미지·폰트는 `site/assets`에 있습니다. 외부 라이브러리와 글꼴의 라이선스 파일을 해당 폴더에 포함했습니다.
