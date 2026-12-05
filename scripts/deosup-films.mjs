// 더숲아트시네마 시간표(디트릭스)에 나온 영화 중 data/films.json에 아직 없는 제목을 보여 준다.
// 쓰는 법: node scripts/deosup-films.mjs   (오늘부터 3주치를 읽는다. 인터넷 필요)
// 주간 자동 수집이 이 목록을 보고 films.json에 영화 정보·공식 예고편을 더한다.
import fs from "node:fs";

const API = "https://www.dtryx.com/cinema/showseq_list.do";
const Q = { cgid: "FE8EF4D2-F22D-4802-A39A-D58F23A29C1E", BrandCd: "indieart", CinemaCd: "000065" };
const seoulToday = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const day = (n) => new Date(Date.parse(seoulToday + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

const films = JSON.parse(fs.readFileSync(new URL("../data/films.json", import.meta.url), "utf8")).films || {};
const seen = new Map();
for (let i = 0; i < 21; i++) {
  const date = day(i);
  let list = [];
  try {
    const r = await fetch(API + "?" + new URLSearchParams({ ...Q, PlaySDT: date }));
    list = (await r.json()).Showseqlist || [];
  } catch { /* 그날 시간표가 없거나 못 받음 */ }
  for (const s of list) {
    const t = (s.MovieNm || "").trim();
    if (!t) continue;
    const f = seen.get(t) || { eng: s.MovieNmEng || "", runtime: s.RunningTime || "", first: date, count: 0 };
    f.count++;
    seen.set(t, f);
  }
}
const missing = [...seen].filter(([t]) => !films[t]);
console.log(`더숲 시간표 영화 ${seen.size}편, films.json에 없는 영화 ${missing.length}편`);
for (const [t, f] of missing) console.log(`- ${t} | ${f.eng} | ${f.runtime}분 | 첫 상영 ${f.first}`);
