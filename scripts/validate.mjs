#!/usr/bin/env node
// data/ 아래 JSON 파일이 schema/ 규칙과 서로의 연결(목차·상영관·영화)에 맞는지 검사합니다.
// 외부 패키지 없이 동작합니다:  node scripts/validate.mjs
// 하나라도 틀리면 종료 코드 1 → GitHub Actions가 배포를 멈추고 이전 사이트가 그대로 남습니다.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const fail = (file, msg) => errors.push(`${file}: ${msg}`);

function load(rel) {
  const path = join(root, rel);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    fail(rel, e.code === "ENOENT" ? "파일이 없습니다" : "JSON 형식 오류 — " + e.message);
    return undefined;
  }
}

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (Number.isInteger(v)) return "integer";
  return typeof v;
}

// JSON Schema의 일부(type, required, properties, additionalProperties, items, enum, pattern, minItems, minLength)만 지원
function check(schema, value, file, path = "$") {
  const types = schema.type ? [].concat(schema.type) : null;
  const t = typeOf(value);
  if (types && !types.includes(t) && !(t === "integer" && types.includes("number"))) {
    return fail(file, `${path}: ${types.join("|")} 이어야 하는데 ${t}`);
  }
  if (schema.enum && !schema.enum.includes(value)) fail(file, `${path}: ${JSON.stringify(value)} 는 허용 값(${schema.enum.join(", ")})이 아님`);
  if (t === "string") {
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) fail(file, `${path}: "${value}" 형식이 틀림 (${schema.pattern})`);
    if (schema.minLength && value.length < schema.minLength) fail(file, `${path}: 비어 있음`);
  }
  if (t === "array") {
    if (schema.minItems && value.length < schema.minItems) fail(file, `${path}: 최소 ${schema.minItems}개 필요`);
    if (schema.items) value.forEach((v, i) => check(schema.items, v, file, `${path}[${i}]`));
  }
  if (t === "object") {
    for (const key of schema.required || []) if (!(key in value)) fail(file, `${path}: "${key}" 항목이 없음`);
    for (const [k, v] of Object.entries(value)) {
      if (schema.properties && k in schema.properties) check(schema.properties[k], v, file, `${path}.${k}`);
      else if (schema.additionalProperties === false) fail(file, `${path}: 알 수 없는 항목 "${k}"`);
      else if (typeof schema.additionalProperties === "object") check(schema.additionalProperties, v, file, `${path}.${k}`);
    }
  }
}

const schema = (name) => load(`schema/${name}.schema.json`);
const validate = (rel, name) => {
  const data = load(rel);
  if (data !== undefined) check(schema(name), data, rel);
  return data;
};

const index = validate("data/index.json", "index");
const venues = validate("data/venues.json", "venues");
const films = validate("data/films.json", "films");
const places = validate("data/places.json", "places");
// 나들이 장소: 소개는 직접 쓴 짧은 글만(남의 소개문 복사 금지), id는 겹치면 안 된다.
{
  const seen = new Set();
  for (const p of places?.places || []) {
    if (seen.has(p.id)) fail("data/places.json", `id "${p.id}" 가 두 번 나옴`);
    seen.add(p.id);
    if (p.summary && p.summary.length > 120) fail("data/places.json", `${p.name}: summary는 120자 이내로 (지금 ${p.summary.length}자)`);
  }
}
// 약도 좌표는 노원구 근처여야 한다(잘못 적으면 엉뚱한 곳이 나온다).
const inNowon = (o) => o.lat == null || (o.lat > 37.6 && o.lat < 37.7 && o.lng > 127.0 && o.lng < 127.12);
for (const v of venues?.venues || []) if (!inNowon(v)) fail("data/venues.json", `${v.name}: 좌표(lat, lng)가 노원구 밖`);
for (const p of places?.places || []) if (!inNowon(p)) fail("data/places.json", `${p.name}: 좌표(lat, lng)가 노원구 밖`);
// 서울 축제·전시·공연: 노원과 이웃 동네(도봉·강북·중랑·성북)는 주말 행사에서 다루므로 넣지 않는다.
const seoul = validate("data/seoul.json", "seoul");
for (const [i, e] of (seoul?.events || []).entries()) {
  if (e.start > e.end) fail("data/seoul.json", `events[${i}]: start가 end보다 늦음`);
  if (["노원구", "도봉구", "강북구", "중랑구", "성북구"].includes(e.gu)) fail("data/seoul.json", `events[${i}]: ${e.gu}는 주말 행사(노원·이웃 동네)에서 다룸`);
  if (e.lat != null && !(e.lat > 37.4 && e.lat < 37.72 && e.lng > 126.75 && e.lng < 127.2)) fail("data/seoul.json", `events[${i}]: 좌표가 서울 밖`);
}
const venueIds = new Set((venues?.venues || []).map((v) => v.id));
const filmTitles = new Set(Object.keys(films?.films || {}));
// 포스터는 저작권 때문에 쓰지 않는다. 예고편은 공식 채널 영상만 쓰고 채널 이름을 함께 적는다.
for (const [title, f] of Object.entries(films?.films || {})) {
  if (f && "poster" in f) fail("data/films.json", `${title}: poster는 쓰지 않습니다(저작권). 항목을 지워 주세요`);
  if (f && f.trailer && !f.trailerChannel) fail("data/films.json", `${title}: 예고편에는 trailerChannel(공식 채널 이름)이 필요`);
  // 줄거리는 직접 쓴 짧은 요약만(남의 소개문 복사 금지): 3문장, 150자 이내
  if (f && f.synopsis) {
    const sentences = (f.synopsis.match(/[.!?](\s|$)/g) || []).length;
    if (f.synopsis.length > 150) fail("data/films.json", `${title}: 줄거리는 150자 이내로 (지금 ${f.synopsis.length}자)`);
    if (sentences > 3) fail("data/films.json", `${title}: 줄거리는 3문장 이내로`);
  }
}

// 청춘극장 월 파일
const ccDir = "data/cheongchun";
const ccFiles = existsSync(join(root, ccDir)) ? readdirSync(join(root, ccDir)).filter((f) => f.endsWith(".json")) : [];
for (const f of ccFiles) {
  const rel = `${ccDir}/${f}`;
  const data = validate(rel, "cheongchun-month");
  if (!data) continue;
  if (data.month + ".json" !== f) fail(rel, `파일 이름과 month("${data.month}")가 다름`);
  (data.screenings || []).forEach((s, i) => {
    if (!venueIds.has(s.venue)) fail(rel, `screenings[${i}]: venues.json에 없는 상영관 "${s.venue}"`);
    if (!s.closed && !s.film) fail(rel, `screenings[${i}]: 휴관이 아니면 film이 필요`);
    if (s.film && !filmTitles.has(s.film)) fail(rel, `screenings[${i}]: films.json에 "${s.film}" 정보가 없음`);
    (s.dates || []).forEach((d) => {
      if (!d.startsWith(data.month)) fail(rel, `screenings[${i}]: ${d} 는 ${data.month} 날짜가 아님`);
      if (Number.isNaN(Date.parse(d))) fail(rel, `screenings[${i}]: 없는 날짜 ${d}`);
    });
  });
}
for (const m of index?.cheongchun?.months || []) {
  if (!ccFiles.includes(m + ".json")) fail("data/index.json", `목차의 ${m} 파일(${ccDir}/${m}.json)이 없음`);
}
for (const f of ccFiles) {
  if (!(index?.cheongchun?.months || []).includes(f.replace(".json", ""))) fail("data/index.json", `${ccDir}/${f} 가 목차(cheongchun.months)에 없음`);
}

// 주말 파일
const wkDir = "data/weekend";
const wkFiles = existsSync(join(root, wkDir)) ? readdirSync(join(root, wkDir)).filter((f) => f.endsWith(".json")) : [];
for (const f of wkFiles) {
  const rel = `${wkDir}/${f}`;
  const data = validate(rel, "weekend");
  if (!data) continue;
  if (data.weekend + ".json" !== f) fail(rel, `파일 이름과 weekend("${data.weekend}")가 다름`);
  const day = new Date(data.weekend + "T00:00:00Z").getUTCDay();
  if (day !== 6) fail(rel, `${data.weekend} 는 토요일이 아님`);
  (data.events || []).forEach((e, i) => {
    if (e.category === "도서관" && !e.library) fail(rel, `events[${i}]: 도서관 행사는 library(도서관 이름)가 필요`);
    if (e.category === "도서관" && !e.kind) fail(rel, `events[${i}]: 도서관 행사는 kind(공연·전시·강연·영화·감상·기타)가 필요`);
    if (e.kind && e.category !== "도서관") fail(rel, `events[${i}]: kind는 도서관 행사에만 쓴다`);
    if (e.library && e.category !== "도서관") fail(rel, `events[${i}]: library가 있으면 category는 "도서관"`);
  });
}
for (const w of index?.weekend?.weekends || []) {
  if (!wkFiles.includes(w + ".json")) fail("data/index.json", `목차의 ${w} 파일(${wkDir}/${w}.json)이 없음`);
}
for (const f of wkFiles) {
  if (!(index?.weekend?.weekends || []).includes(f.replace(".json", ""))) fail("data/index.json", `${wkDir}/${f} 가 목차(weekend.weekends)에 없음`);
}

if (errors.length) {
  console.error(`데이터 검사 실패 (${errors.length}건):\n- ` + errors.join("\n- "));
  process.exit(1);
}
console.log(`데이터 검사 통과: 상영표 ${ccFiles.length}개월, 주말 ${wkFiles.length}개, 영화 ${filmTitles.size}편, 나들이 ${(places?.places || []).length}곳, 서울 행사 ${(seoul?.events || []).length}개`);
