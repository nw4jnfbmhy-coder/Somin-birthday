// 실제 브라우저에서 초 7개를 순서대로 눌러 보고, 편지 원문/중복 방지/모바일 터치를 검증한다.
// 사용법: npm run build && npm run preview  (다른 터미널)  →  npm test
// 환경변수: URL (기본 http://localhost:4173/), SHOTS (스크린샷 저장 폴더, 선택)
import fs from "node:fs";
import { createRequire } from "node:module";

// playwright: 로컬 설치(npm i -D playwright) 또는 전역 설치 모두 지원
const { chromium } = createRequire(import.meta.url)("playwright");

const URL = process.env.URL || "http://localhost:4173/";
const SHOTS = process.env.SHOTS || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

// 편지 원문 (src/letters.js와 별도로 적어 두고 대조)
const EXPECTED = [
  "소민아 생일을 진심으로 축하해.",
  "이번년도 안좋은 일도 많았지만 정말 수고했어",
  "2학년때도 서로 웃고 떠드는 친구로 지냈으면 좋겠다",
  "생일날 마지막으로 받는 생일 축하일 것 같은데 오늘 하루 행복한 하루 보냈겠지?",
  "너무 진지하게 받지는마 참고로 선물은 없어 ㅎㅎ",
  "잠 좀 자",
  "그 많은 중학교 중 “문태중학교”에서 만나 아마 중3때 친해졌지? 친해지고 다사단란한 일이 많았지만 아직까지도 너랑 친구인게 정말 천운이라고 생각해 성인 될때까지 쭉 좋은 친구로 지내자. 너는 2010년 12월 19일에 태어나 너가 살아온 날은 5844일, 시간으로 하면 140,256시간 그중 우리가 함께한 시간은 33,359시간이야. 짧아보이는 시간이여도 그리 짧은 시간만은 아니였겠지. 무용을 하며 힘들었던 경험 , 학교 다니며 힘들었던 일 다 날려버리고 좋은 기억만을 가지고 살아가보자 생일 축하하고 화이팅 해!",
];

let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "  ✓" : "  ✗"} ${msg}`);
  if (!cond) failures++;
};

async function run(name, ctxOpts, { touch }) {
  console.log(`\n[${name}]`);
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => {
    if ((m.type() === "error" || m.type() === "warning") && !m.text().includes("GL Driver Message")) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(URL);
  await page.waitForFunction(() => window.__bday && window.__bday.introDone, null, { timeout: 15000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-0-start.png` });

  const tap = async (pt) => {
    if (touch) await page.touchscreen.tap(pt.x, pt.y);
    else await page.mouse.click(pt.x, pt.y);
  };
  const point = (i) => page.evaluate((i) => window.__bday.candlePoint(i), i);

  // 순서가 아닌 초를 먼저 누르면 안내만 나오고 편지는 열리지 않음
  await tap(await point(3));
  await page.waitForTimeout(400);
  ok(!(await page.evaluate(() => window.__bday.state.letterOpen)), "순서가 아닌 초(4번)는 편지를 열지 않음");
  ok((await page.locator("#toast").textContent()).includes("1번째 초"), "토스트: 1번째 초부터 안내");
  await page.waitForTimeout(1900);

  for (let i = 0; i < 7; i++) {
    await tap(await point(i));
    await page.locator("#letter-foot.show").waitFor({ timeout: 30000 });
    const text = await page.locator("#letter-text").textContent();
    const no = await page.locator("#letter-no").textContent();
    const st = await page.evaluate(() => window.__bday.state);
    ok(text === EXPECTED[i], `초 ${i === 6 ? "큰 초" : `작은 초 ${i + 1}`} → 편지 ${i + 1} 원문 일치 (${no})`);
    ok(st.lit[i] === false && st.current === i, `초 ${i + 1} 꺼짐 상태 기록`);
    const isLarge = await page.locator("#letter").evaluate((el) => el.classList.contains("large"));
    ok(isLarge === (i === 6), `편지 ${i + 1} 크기: ${isLarge ? "큰 편지지" : "작은 편지지"}`);

    // 편지지가 화면 안에 완전히 들어오는지
    const box = await page.locator("#letter").boundingBox();
    const vp = page.viewportSize();
    ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width + 0.5 && box.y + box.height <= vp.height + 0.5, `편지 ${i + 1} 화면 안에 표시 (${Math.round(box.width)}×${Math.round(box.height)})`);

    if (i === 6) {
      // 긴 편지: 스크롤 끝까지 내려 마지막 문장이 보이는지
      const scroll = await page.locator("#letter-body").evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return { sh: el.scrollHeight, ch: el.clientHeight, st: el.scrollTop };
      });
      ok(scroll.st + scroll.ch >= scroll.sh - 2, `편지 7 스크롤 끝 도달 (scrollHeight ${scroll.sh}, view ${scroll.ch})`);
      ok(await page.locator("#btn-restart").isVisible(), "마지막 편지: '처음부터 다시' 버튼 표시");
      ok(await page.evaluate(() => document.body.classList.contains("finale")), "마지막 연출(빛 입자) 활성화");
    }
    if (SHOTS && (i === 0 || i === 5 || i === 6)) await page.screenshot({ path: `${SHOTS}/${name}-letter${i + 1}.png` });

    await page.locator("#btn-close").click();
    await page.waitForFunction(() => !window.__bday.state.letterOpen && !window.__bday.state.busy, null, { timeout: 5000 });

    // 이미 꺼진 초를 다시 눌러도 중복 실행되지 않음
    if (i === 0 || i === 6) {
      await tap(await point(i));
      await page.waitForTimeout(500);
      ok(!(await page.evaluate(() => window.__bday.state.letterOpen)), `꺼진 초 ${i + 1} 재클릭 → 중복 실행 없음`);
    }
  }

  ok(await page.locator("#end-controls").isVisible(), "마지막 편지 닫은 뒤 '다시 보기/처음부터' 버튼 표시");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-end.png` });

  // 마지막 편지 다시 보기
  await page.locator("#btn-reread").click();
  await page.locator("#letter-foot.show").waitFor();
  ok((await page.locator("#letter-text").textContent()) === EXPECTED[6], "마지막 편지 다시 보기 원문 일치");

  // 처음부터 다시
  await page.locator("#btn-restart").click();
  await page.waitForFunction(() => window.__bday.state.lit.every(Boolean) && !window.__bday.state.busy, null, { timeout: 8000 });
  ok(true, "처음부터 다시: 7개 초 모두 다시 켜짐");
  await tap(await point(0));
  await page.locator("#letter-foot.show").waitFor({ timeout: 30000 });
  ok((await page.locator("#letter-text").textContent()) === EXPECTED[0], "재시작 후 첫 편지 다시 동작");

  ok(errors.length === 0, `콘솔 오류/경고 없음${errors.length ? ": " + errors.join(" | ") : ""}`);
  await browser.close();
}

await run("desktop", { viewport: { width: 1280, height: 800 } }, { touch: false });
await run("mobile", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { touch: true });
await run("small-phone", { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { touch: true });

console.log(failures ? `\n실패 ${failures}건` : "\n모든 검사 통과");
process.exit(failures ? 1 : 0);
