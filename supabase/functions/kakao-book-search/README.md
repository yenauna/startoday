# 책 검색과 표지 팔레트

이 함수를 재배포해야 운영 화면에서도 표지에서 추출한 배색을 사용할 수 있습니다.
`schema.sql`과 DB RPC 변경은 없으며, 기존 환경변수도 그대로 사용합니다.

```sh
supabase functions deploy kakao-book-search
```

기존 검색 요청 `{query, page, ...인증정보}`의 각 책에 `palette: ["#rrggbb", ...]`를 추가합니다.
이미 저장된 책은 검색 없이 아래 요청으로 조회할 수 있습니다(최대 6개).
단일 URL은 `thumbnail` 필드로도 보낼 수 있습니다.

```json
{"action":"palette","thumbnails":["https://search1.kakaocdn.net/cover.jpg"]}
```

인증은 검색과 같습니다. 교사 세션은 Authorization 헤더와 `classId`, 학생은 기존 `identity`를
함께 보냅니다. 기존 인증·분당 요청 제한을 통과한 후에만 이미지를 조회합니다.
응답은 `{palettes: [{thumbnail, palette}]}`이며 이미지 추출 실패는 빈 배열로 표시합니다.
팔레트 전용 요청에는 검색 API 키를 사용하지 않습니다.

표지 CDN HTTPS 주소만 허용하고 리다이렉트를 따라가지 않습니다. 인증 헤더를 이미지에
전달하지 않으며, 다운로드는 384KiB·2.5초, 디코딩은 약 100만 픽셀로 제한합니다.
JPEG와 8비트 비인터레이스 PNG를 지원합니다. 서버 캐시는 24시간(실패 5분),
기기의 공개 표지 URL·색상 캐시는 30일·최대 200개이며 학생 정보·인증정보를 저장하지 않습니다.
팔레트가 없거나 이전 함수가 아직 배포 중이어도 기기에서 계산한 다색 배색으로 표시합니다.

이미지 코덱은 함수에서 버전을 고정해 불러옵니다. 프론트엔드 번들에는 포함되지 않습니다.
검증: `npm test`, `deno check --no-lock supabase/functions/kakao-book-search/index.ts`,
`deno test --allow-read --no-lock tests/book-palette.deno.mjs`.
