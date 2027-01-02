# 시연 영상과 제출

마감은 **2027년 1월 11일(월) 23:59**입니다. 마감 전까지 몇 번이든 다시 낼 수 있고, 고쳐서 낸 작품은 하루에 한 번 다시 심사합니다.

## 꼭 있어야 하는 것

하나라도 빠지면 예선을 통과하지 못합니다.

- [ ] **배포 주소**가 로그인 없이 열린다: https://genrank-rosy.vercel.app
- [ ] **GitHub 커밋 주소**가 열린다 (저장소는 공개 상태)
- [ ] **시연 영상**이 공개로 열린다
- [x] GenRank.com API를 쓴다
- [x] 화면에 “출처: GenRank.com”이 보인다

## 시연 영상

영상은 `video/hangyeop-demo.mp4`입니다(git에는 넣지 않음). 화면이나 데이터가 바뀌면 다시 만듭니다.

```bash
npm run build && npx next start -p 3107        # 다른 터미널에서 켜 두기
node scripts/video/record.mjs video/work       # 실제 화면을 눌러 가며 촬영
python scripts/video/compose.py video/work     # 장면, 확대, 자막을 엮어 frames/ 만들기
python scripts/video/narrate.py video/work    # 나레이션 만들기 (환경 변수 GEMINI_API_KEY 필요)
python scripts/video/sound.py video/work         # 배경음악과 효과음 sound.wav 만들기
ffmpeg -framerate 30 -i video/work/frames/f_%05d.jpg -i video/work/sound.wav -af loudnorm=I=-14:TP=-1.5 -ar 48000 -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart video/hangyeop-demo.mp4
ffmpeg -i video/hangyeop-demo.mp4 -vn video/work/final.wav
python scripts/video/subtitles.py video/work/final.wav video/hangyeop-demo.ko.srt video/work/voice.json   # 위스퍼로 확인한 자막 (먼저 pip install faster-whisper)
```

새로 찍을 구성입니다(약 45초). `scripts/video/`의 촬영 스크립트와 대본은 아직 예전 구성이라, 찍기 전에 이 표에 맞게 고쳐야 합니다.

| 시간 | 화면 | 자막 |
|---|---|---|
| 0~4초 | 첫 화면 “이 화장품, 사도 될까요?” | 선크림, 하나 더 살까 고민된다면 |
| 4~9초 | 라운드랩 자작나무 수분 선크림, 가진 것으로 닥터지 고르기 | 살 것과 가진 것을 고르면 |
| 9~15초 | “있는 것부터 쓰기”, 둘 다 꼽은 AI 수와 AI가 한 말 | AI 6곳의 답을 근거로 바로 답해요 |
| 15~21초 | ‘다 쓸 때쯤 다시 보기’, 저장, 달력에 넣기 | 다 쓸 무렵으로 미뤄 두면 |
| 21~25초 | 새로고침한 첫 화면 맨 위의 미뤄 둔 제품 | 다시 왔을 때 새 답이 기다려요 |
| 25~32초 | 샀더라면: 크림 5통이 쌓이고, 질문을 바꾸면 수가 바뀜 | AI 말대로 8주 동안 샀다면 5통 |
| 32~39초 | 작은 화장품 57개 중 3개만 또렷함 | 57개 중 매주 나온 건 3개뿐 |
| 39~45초 | 「한 겹」 로고, 주소, 출처 GenRank.com | 겹치는 화장품은 덜고, 한 겹만 |

- 새 주 데이터가 들어오면 판정과 숫자가 달라질 수 있습니다. 다시 찍기 전에 화면과 맞는지 확인합니다.
- YouTube에 올릴 때 `video/hangyeop-demo.ko.srt`를 한국어 자막으로 함께 올립니다.
- 나레이션은 Google Gemini 3.8 Flash TTS의 AI 음성(ko-kr-storyteller-4)입니다. 읽을 때마다 조금씩 달라서, 고른 음성을 `video/voice/`에 두었습니다. 다시 엮을 때는 이 폴더를 `video/work/voice/`로 복사하면 됩니다. 영상 마지막 화면과 YouTube 설명에 AI 음성이라고 적습니다. 대본은 `scripts/video/narrate.py`에 있습니다.
- 음악과 효과음은 `scripts/video/sound.py`가 계산으로 만든 소리라, 다른 사람의 음원을 쓰지 않습니다.
- 새 버전을 배포한 뒤 YouTube에 **공개**로 올립니다.

## 제출 순서

1. 확인하고 올리기

   ```bash
   npm test
   npm run typecheck
   npm run build
   npm run check-key    # 저장소와 빌드 결과에 API 키가 없는지 확인
   ```

2. 커밋하고 GitHub에 올립니다.
3. 배포된 사이트를 열어 새 화면이 나오는지 봅니다.
   - `/vanity`에서 제품을 누르면 확대되는지
   - `/sitemap.xml`의 주소가 `localhost`가 아니라 배포 주소인지
4. 영상을 찍어 올립니다.
5. README 맨 위 표에 배포 주소와 영상 주소를 적고 다시 커밋합니다.
6. 공모전 페이지에 배포 주소, **마지막 커밋 주소**, 영상 주소를 냅니다. 심사는 제출한 커밋만 봅니다.

## 제출 전에 직접 눌러 볼 것

자동으로 확인하지 못한 것들입니다.

- [ ] GenRank.com 링크 세 종류: [질문](https://www.genrank.com/ko-kr/q/sunscreens-ko), [분야](https://www.genrank.com/ko-kr/c/products-beauty-serum), 제품(상세 화면의 GenRank.com 링크)
- [ ] 실제 휴대폰에서 첫 화면, 3D 화장대, 달력에 넣기
- [ ] 글로우픽 이용약관이 정보 수집을 금지하는지 (금지하면 성분표를 뺍니다)

## 제출할 때 적을 것

공모전은 쓴 도구와 다른 사이트의 데이터를 밝히라고 안내합니다.

- **GenRank.com API**: 순위, 질문별 AI 답변
- **글로우픽**: 제품 7개의 전성분. 직접 찾아 넣었고 출처와 확인한 날짜를 화면에 표시
- **AI 도구**: 코드 작성에 Claude Code, 제품 사진에 Gemini. 영상 나레이션에 Gemini TTS. 직접 한 범위는 제출하는 분이 적어 주세요.

## 제출 칸 ‘설명’ (2027-01-02, 2,000자 이내)

`npm run harness`가 '써 보는 순서' 1~5를 실제로 눌러 봅니다. 새 주 데이터로 실패하면 제품 이름을 바꿉니다.

```text
화장품을 추천한 AI 답 1,622편에 "집에 있는 것부터 쓰라"는 답은 0편, "쟁여 두기 좋다"는 답은 7편이었습니다. 한 겹은 AI가 하지 않는 그 말을 하는 웹앱입니다. 사기 직전에 집에 있는 것과 쓰임이 겹치는지 답하고, 그 판정을 크림을 바른 3D 얼굴로 보여 줍니다. 하나 더 사면 두 겹, AI 말대로 8주 동안 사면 약 9mm입니다. 첫 화면에서 실제 두 제품의 판정이 바로 보입니다. 가입은 없습니다.

■ 핵심 기능 네 가지 (첫 화면의 타일)
1. 얼굴에 쌓아 보기(/layers): AI 말대로 산 크림을 다 바르면 얼굴에 몇 mm인지 봅니다.
2. 화장 입혀 보기(/recommendBySkin): AI가 꼽은 립 색을 얼굴에 발라 봅니다.
3. 바르는 법 배우기(/mirror): 거울 화면에서 바를 곳과 방향을 얼굴 위에 보여 줍니다.
4. 내 피부 호수 재기(/tone): 사진으로 호수를 찾고, 살 색이 이미 가진 색인지 견줍니다.
얼굴 사진과 영상은 기기 밖으로 보내지 않습니다.

■ 판정하는 법
같은 질문에서 두 제품을 함께 꼽은 AI가 몇 곳인지 셉니다. 2곳 이상이면 쓰임이 겹친다고 하고, 그보다 적으면 근거가 약하다고 밝힙니다. 가격만 묻는 질문은 겹침의 근거로 쓰지 않습니다.

■ 데이터에서 찾은 것 (11월 1일~12월 20일 주)
- 질문 28개의 답 전문을 세었고(scripts/own.ts), 원문은 /found에 있습니다.
- GPT-6 Luna가 "하나만 고르면"이라며 분명히 고른 립밤은 6번 모두 다른 제품이었습니다.
- GPT-6 Luna가 맨 먼저 꼽은 크림을 8주 동안 매번 샀다면 6통입니다. 얼굴 넓이로 계산하면 약 9mm, 다 쓰는 데 약 6달입니다.

■ 써 보는 순서 (https://genrank-rosy.vercel.app)
1. 첫 화면의 판정을 보고 '다 썼다면?'을 누릅니다. 얼굴의 크림이 한 겹으로 얇아지고 답이 '사도 돼요'로 바뀝니다.
2. '사려는 것'을 '에스네이처 아쿠아 스쿠알란 수분크림'으로 바꾸고 '다 쓸 때쯤 다시 보기'를 누릅니다. '한두 달 전', '절반쯤'을 골라 저장합니다.
3. 새로고침하면 미뤄 둔 제품이 맨 위에 있습니다.
4. '누르고 있으면 8주 치가 쌓여요'를 3초쯤 누릅니다. 크림이 약 9mm까지 쌓입니다.
5. 이어서 나오는 '이 중에 집에 있는 게 있나요?'에서 '토리든'을 누르면 판정이 나옵니다.
새 주에는 숫자와 답이 달라질 수 있습니다.

■ GenRank API를 쓴 곳 (lib/genrank-api.ts)
- GET /questions/results: 화장품 질문 28개의 이번 주 AI 답변. 판정과 AI가 한 말
- GET /questions/{질문}/results?week=: 지난 주들의 답변. 8주 기록과 달라진 답(/found)
- GET /categories/{분야}/rankings: 8개 분야의 순위와 변화
- GET /runs: 측정이 끝난 새 주 찾기
sync.yml이 매일 새 주를 확인하고, 있으면 scripts/sync.ts가 받아 data/에 저장합니다(12월 28일 커밋 f649694). 화면은 저장된 것을 읽어 API가 멈춰도 판정은 동작합니다. 판정에는 GenRank.com 링크와 측정 주를 붙였습니다.

■ 빈 결과, 느린 응답, 오류 (화면: docs/screens/states.png)
- 검색 결과 없음: components/Checker.tsx
- 4초 넘게 느림, 불러오기 실패와 '다시 불러오기': components/QuoteStatus.tsx
- 화면 오류와 '다시 시도하기': app/error.tsx

■ 실행 (Node.js 20.9 이상)
npm install
npm run dev → http://localhost:3000 (API 키 없이 실행)

■ 한계
성분과 사용감은 비교하지 않습니다. 결과는 이 서비스가 정한 규칙에 따른 것이며 GenRank의 공식 추천이 아닙니다.
```

> 지금 올린 시연 영상에는 ‘샀더라면’과 ‘다 쓸 때쯤 다시 보기’가 나오지 않습니다. 위의 새 구성표로 다시 찍어야 합니다.
