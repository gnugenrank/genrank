export const view = `
<section data-panel="mirror">
  <div data-row><button data-action="female">여성 기본</button><button data-action="male">남성 기본</button><button data-action="tone">내 피부색 입히기</button></div>
  <input type="file" name="toneFile" accept="image/*" hidden>
  <div data-compare>
    <select name="left" aria-label="왼쪽 비교 대상"><option value="">원본</option></select>
    <button data-action="versus">AI 대결</button>
    <select name="right" aria-label="오른쪽 추천 AI"></select>
  </div>
  <div data-box="photo">
    <canvas aria-label="메이크업 전후 비교"></canvas>
    <span>원본</span><span>한 겹</span>
  </div>
  <label>좌우 비교 <input type="range" name="split" value="32" aria-label="왼쪽 화면 비율"></label>
  <div data-versus hidden></div>
  <div data-row>
    <button data-action="upload">내 사진으로 시작</button>
    <button data-action="camera">촬영</button>
    <button data-action="live">실시간</button>
    <button data-action="reset">초기화</button>
  </div>
  <input type="file" name="file" accept="image/*" hidden>
  <input type="file" name="camera" accept="image/*" capture="user" hidden>
  <p role="status"></p>
  <small>사진을 끌어다 놓아도 돼요. 얼굴 분석 도구만 내려받고 사진은 이 기기에서 처리해요.</small>
  <div data-row>
    <button data-action="manual">얼굴 위치 지정</button>
    <button data-action="pick">피부색 찍기</button>
  </div>
</section>
<section data-panel="controls">
  <div data-row><h2>내 피부 팔레트</h2><input name="skin" aria-label="피부색 직접 보정" type="color"></div>
  <small data-text="rgb"></small>
  <div data-row data-styles></div>
  <label>화장 농도 <input name="power" type="range" value="76"><output></output></label>
  <hr>
  <div data-row><h2 data-text="week"></h2><button data-action="play">▶ 재생</button></div>
  <select name="model" aria-label="추천 AI"></select>
  <div data-row data-weeks></div>
  <small data-text="summary"></small>
  <button data-action="match">피부에 맞는 립 찾기</button>
  <small data-text="match"></small>
  <div data-products></div>
  <label>보조 블러셔 <select name="cheek"><option>에뛰드 러블리 쿠키 블러셔</option><option>헤라 블러쉬</option></select></label>
  <small>블러셔는 양쪽에 공통으로 선택한 제품이에요. GenRank 추천 집계에서는 제외해요.</small>
  <small data-text="baseMatch"></small>
  <button data-action="similar" hidden></button>
  <small data-text="duplicate"></small>
  <small data-text="lipState" aria-live="polite"></small>
  <button data-action="retryLip" hidden>립 색상 다시 조회</button>
  <select name="product" aria-label="제품을 고르면 해당 추천 주로 이동"></select>
  <div data-row data-chips></div>
  <div data-row><button data-action="swatch">발색표 색 찍기</button><button data-action="asset">화장대 색 적용</button><button data-action="clear">색 초기화</button></div>
  <input type="file" name="swatchFile" accept="image/*" hidden>
  <div data-picker hidden><small>제품 내용물이나 발색표에서 원하는 색을 눌러 주세요. 배경과 용기는 피해주세요.</small><canvas aria-label="발색표 색 추출"></canvas><button data-action="cancel">닫기</button></div>
  <small data-text="detail"></small>
  <a data-source hidden target="_blank" rel="noreferrer"></a>
  <a data-chip-source hidden target="_blank" rel="noreferrer">발색 원본 이미지 ↗</a>
  <details>
    <summary>질문과 추천 근거 보기</summary>
    <div data-evidence></div>
    <small>GenRank에서 해당 AI가 첫 번째로 꼽은 제품이에요. 공동 추천은 첫 제품을 적용해요. 추천 제품에 호수가 없으면 한 겹에서 참고 호수를 선택해요. 참고색은 실제 발색과 다를 수 있어요. 발색표에서 찍은 색은 같은 제품의 다른 주차에도 적용돼요.</small>
  </details>
  <details>
    <summary>같은 립, 다른 피부</summary>
    <div data-row data-tones></div>
    <small>피부색에 립 색을 같은 농도로 섞은 예시예요. 조명에 따라 결과가 달라져요.</small>
  </details>
  <select name="format" aria-label="저장할 이미지">
    <option>오른쪽 팔레트 · 얼굴 제외</option><option>좌우 비교 · 얼굴 포함</option><option>오른쪽 주차별 모음 · 얼굴 포함</option>
  </select>
  <div data-row><button data-action="save">이미지 저장</button><button data-action="share">공유하기</button></div>
  <button data-action="movie">주차별 영상 저장 · 얼굴 포함</button>
</section>`
