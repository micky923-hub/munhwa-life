/* 노원 문화달력 — data/ 아래 JSON 파일을 읽어 화면을 그립니다.
 * 화면 코드는 데이터를 바꿀 때 건드릴 필요가 없습니다. 형식은 CLAUDE.md 참고.
 * 날짜는 "11월 28일(토)", 시간은 "오후 2:30" 한 가지로만 보여 줍니다. */
(function () {
  "use strict";

  const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
  const CATEGORIES = ["공연", "전시", "도서관"];
  const ZONES = [
    { id: "nowon", label: "노원구" },
    { id: "near", label: "가까운 이웃 동네" },
    { id: "seoul", label: "그 밖의 서울" },
  ];

  // 오늘 날짜(서울 기준). 확인용으로 ?today=2026-12-01 처럼 바꿀 수 있습니다.
  const params = new URLSearchParams(location.search);
  const TODAY = /^\d{4}-\d{2}-\d{2}$/.test(params.get("today") || "")
    ? params.get("today")
    : new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

  // ---------- 작은 도우미 ----------
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") node.className = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  }
  const $ = (id) => document.getElementById(id);
  function fill(target, ...nodes) {
    if (!target) return;
    target.replaceChildren(...nodes.flat(Infinity).filter((n) => n != null && n !== false));
  }

  async function getJSON(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(path + " (" + res.status + ")");
    return res.json();
  }

  function parseDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const monthOf = (iso) => parseDate(iso).getUTCMonth() + 1;
  const dayOf = (iso) => parseDate(iso).getUTCDate();
  const wd = (iso) => WEEKDAYS[parseDate(iso).getUTCDay()];
  // "11월 28일(토)"
  function fmtDate(iso) {
    return monthOf(iso) + "월 " + dayOf(iso) + "일(" + wd(iso) + ")";
  }
  // 여러 날짜: "11월 4일(수) · 5일(목)" — 같은 달이면 뒤쪽은 달을 생략
  function fmtDates(list) {
    return list.map((d, i) => (i > 0 && monthOf(d) === monthOf(list[i - 1]) ? dayOf(d) + "일(" + wd(d) + ")" : fmtDate(d))).join(" · ");
  }
  // "14:30" → "오후 2:30". 문장 안의 시각도 모두 바꾼다("화·목 09:30, 14:00").
  function fmtTime(text) {
    if (!text) return "";
    return String(text).replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => {
      const hh = Number(h);
      const ampm = hh < 12 ? "오전" : "오후";
      const h12 = hh % 12 === 0 ? 12 : hh % 12;
      return ampm + " " + h12 + ":" + m;
    });
  }
  function addDays(iso, n) {
    const d = parseDate(iso);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  const monthLabel = (ym) => Number(ym.split("-")[1]) + "월";
  const checkedDay = (iso) => (iso ? monthOf(iso) + "월 " + dayOf(iso) + "일" : null);

  // 전화번호를 누르면 바로 걸리게
  function withPhoneLinks(text) {
    const out = [];
    let last = 0;
    String(text || "").replace(/0\d{1,2}-\d{3,4}-\d{4}/g, (m, idx) => {
      out.push(text.slice(last, idx), el("a", { href: "tel:" + m.replace(/-/g, "") }, m));
      last = idx + m.length;
      return m;
    });
    out.push(String(text || "").slice(last));
    return out;
  }

  function showError(target, err) {
    fill(target, el("p", { class: "error" }, "정보를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요. (" + err.message + ")"));
  }

  // ---------- 정보 오래됨 경고 ----------
  // 자동 업데이트가 빠져도 모르고 지나가지 않도록, 있어야 할 파일이 없으면 위에 알린다.
  const weekdayOf = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();
  function thisSaturday() {
    const d = weekdayOf(TODAY);
    return d === 0 ? addDays(TODAY, -1) : addDays(TODAY, 6 - d);
  }
  function staleBox(text) {
    return el("p", { class: "stale", role: "status" }, el("strong", {}, "알림 "), text);
  }
  function weekendStale(weekends) {
    const sat = thisSaturday();
    if (weekends.includes(sat)) return null;
    const last = weekends[weekends.length - 1];
    const lastText = last ? " 지금 보이는 것은 " + fmtDate(last) + " 주말 정보예요." : "";
    if (weekdayOf(TODAY) === 1) return staleBox("이번 주말(" + fmtDate(sat) + ") 행사는 오늘 아침에 채워질 예정이에요." + lastText);
    return staleBox("이번 주말(" + fmtDate(sat) + ") 행사 정보가 아직 없어요. 월요일 자동 업데이트가 빠진 것 같아요." + lastText);
  }
  function cheongchunStale(months) {
    const m = TODAY.slice(0, 7);
    if (months.includes(m)) return null;
    const day = Number(TODAY.slice(8, 10));
    if (day <= 3) return staleBox(monthOf(TODAY) + "월 상영표를 찾는 중이에요. 구청 공지가 나오면 3일까지 매일 아침 다시 확인해요.");
    return staleBox(monthOf(TODAY) + "월 상영표가 아직 없어요. 구청 공지가 늦거나 자동 업데이트가 빠졌을 수 있어요. 문의 02-2116-7193");
  }
  function seoulStale(updated) {
    if (!updated) return null;
    const age = Math.round((Date.parse(TODAY) - Date.parse(updated)) / 86400000);
    return age > 8 ? staleBox("서울 행사 정보가 " + age + "일 전 것이에요. 월요일 자동 업데이트가 빠진 것 같아요. 끝난 행사는 자동으로 숨겨져요.") : null;
  }

  // ---------- 위쪽 바: 로고 날짜, 테마 버튼 ----------
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>';
  function setupChrome() {
    if ($("logo-day")) $("logo-day").textContent = dayOf(TODAY);
    if ($("today-date")) $("today-date").textContent = monthOf(TODAY) + "월 " + dayOf(TODAY) + "일 " + wd(TODAY) + "요일";
    const btn = $("theme-btn");
    if (!btn) return;
    const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    const current = () => document.documentElement.dataset.theme || (media && media.matches ? "dark" : "light");
    const paint = () => {
      const dark = current() === "dark";
      btn.innerHTML = dark ? SUN : MOON;
      btn.setAttribute("aria-label", dark ? "밝은 화면으로 바꾸기" : "어두운 화면으로 바꾸기");
      btn.title = btn.getAttribute("aria-label");
    };
    btn.addEventListener("click", () => {
      const next = current() === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch (e) { /* 저장이 막혀도 화면은 바뀐다 */ }
      paint();
    });
    paint();
  }

  // ---------- 청춘극장 ----------
  function filmMeta(films, title) {
    const f = films[title];
    if (!f) return "";
    if (f.info) return f.info;
    let s = [f.year, f.genre].filter(Boolean).join(" · ");
    if (f.cast) s += " (" + f.cast + ")";
    return s;
  }

  // "감독 낸시 메이어스 · 출연 로버트 드 니로, 앤 해서웨이"
  function filmCredits(films, title) {
    const f = films[title];
    if (!f) return "";
    return [f.director && "감독 " + f.director, f.cast && "출연 " + f.cast].filter(Boolean).join(" · ");
  }

  // 상영 목록 줄: 감독·출연·줄거리는 접어 두고 "줄거리 보기"로 연다.
  function filmMore(films, title) {
    const f = films[title];
    if (!f || !(f.synopsis || f.director || f.cast)) return null;
    return el("details", { class: "film-more" },
      el("summary", {}, f.synopsis ? "줄거리 보기" : "감독·출연 보기"),
      filmCredits(films, title) ? el("p", { class: "credits" }, filmCredits(films, title)) : null,
      f.synopsis ? el("p", { class: "synopsis" }, f.synopsis) : null);
  }

  // 약도: OpenStreetMap 지도(열쇠 없이 쓸 수 있음). 손가락으로 끌다가 지도가 움직이지 않게 그림처럼 고정하고,
  // 크게 보거나 길을 찾을 때는 카카오맵으로 보낸다.
  function mapBox(o, label) {
    if (o.lat == null || o.lng == null) return null;
    const dLat = 0.0028, dLng = 0.0042;
    const bbox = [o.lng - dLng, o.lat - dLat, o.lng + dLng, o.lat + dLat].map((n) => n.toFixed(5)).join(",");
    const src = "https://www.openstreetmap.org/export/embed.html?bbox=" + bbox + "&layer=mapnik&marker=" + o.lat + "," + o.lng;
    const q = encodeURIComponent(o.mapQuery || label);
    return el("div", { class: "map-box" },
      el("div", { class: "map-frame" },
        el("iframe", { src, title: label + " 약도", loading: "lazy", tabindex: "-1", "aria-hidden": "true", referrerpolicy: "no-referrer" })),
      el("div", { class: "map-links" },
        el("a", { class: "action-btn", href: "https://map.kakao.com/link/search/" + q, target: "_blank", rel: "noopener" }, "카카오맵에서 크게 보기"),
        el("a", { class: "action-btn ghost", href: "https://map.kakao.com/link/to/" + encodeURIComponent(label) + "," + o.lat + "," + o.lng, target: "_blank", rel: "noopener" }, "길찾기")),
      el("p", { class: "map-credit" }, "지도: ", el("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "© OpenStreetMap 기여자")));
  }

  // 영화 그림: 공식 예고편이 있으면 그 미리보기 그림(누르면 그 자리에서 재생), 없으면 제목 카드.
  // 포스터는 저작권 때문에 쓰지 않는다.
  // 필름 아이콘: 예고편이 없을 때 나오는 제목 카드 안에만 쓴다(줄마다 반복하지 않는다).
  function filmIcon() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "tc-icon"); svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/>';
    return svg;
  }

  function titleCard(title) {
    let h = 0;
    for (const ch of title || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return el("div", { class: "thumb card-" + (h % 3), "aria-hidden": "true" }, filmIcon(), el("span", { class: "tc-title" }, title || "영화"));
  }

  function thumbImage(id, title, big) {
    const img = el("img", { src: "https://i.ytimg.com/vi/" + encodeURIComponent(id) + (big ? "/hqdefault.jpg" : "/mqdefault.jpg"), alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
    img.addEventListener("error", () => { const t = img.closest(".thumb"); if (t) t.replaceWith(titleCard(title)); });
    return img;
  }

  // mount(): 예고편을 붙일 곳. interactive=false면 그림만(링크 안에 들어가는 경우).
  function filmThumb(films, title, mount, opts) {
    const o = opts || {};
    const f = title && films[title];
    const id = f && f.trailer;
    if (!id) return titleCard(title);
    const playBadge = () => el("span", { class: "play", "aria-hidden": "true" }, el("span", { class: "play-icon" }, "▶"), o.big ? "예고편 보기" : "예고편");
    if (!o.interactive) return el("span", { class: "thumb", "aria-hidden": "true" }, thumbImage(id, title, o.big), playBadge());
    const btn = el("button", { class: "thumb", type: "button", "aria-expanded": "false", "aria-label": title + " 예고편 보기" },
      thumbImage(id, title, o.big), playBadge());
    let box = null;
    const close = () => {
      if (box) box.remove();
      box = null;
      btn.hidden = false;
      btn.setAttribute("aria-expanded", "false");
      btn.focus();
    };
    btn.addEventListener("click", () => {
      if (box) return close();
      box = el("div", { class: "trailer" },
        el("iframe", {
          src: "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?autoplay=1&rel=0",
          title: title + " 예고편", allow: "autoplay; encrypted-media; picture-in-picture; fullscreen",
          allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin",
        }),
        el("p", { class: "trailer-note" },
          f.trailerChannel ? el("span", {}, "영상: " + f.trailerChannel + " 공식 채널") : null,
          el("a", { href: "https://www.youtube.com/watch?v=" + encodeURIComponent(id), target: "_blank", rel: "noopener" }, "YouTube에서 보기"),
          el("button", { type: "button", class: "close-btn", onclick: close }, "예고편 닫기")));
      mount().append(box);
      btn.setAttribute("aria-expanded", "true");
      if (o.big) btn.hidden = true;
    });
    return btn;
  }

  async function loadCheongchun() {
    const [index, venueData, filmData] = await Promise.all([
      getJSON("data/index.json"),
      getJSON("data/venues.json"),
      getJSON("data/films.json"),
    ]);
    const months = [...(index.cheongchun.months || [])].sort();
    const monthFiles = await Promise.all(months.map((m) => getJSON("data/cheongchun/" + m + ".json")));
    return { index, venues: venueData.venues, notice: venueData.notice, films: filmData.films || {}, months, monthFiles };
  }

  // ---------- 내 달력에 넣기 (청춘극장) ----------
  // 서버 없이 화면에서 바로 만든다: 구글 캘린더 링크, 아이폰 등은 달력 파일(.ics, 하루 전 알림 포함).
  const pad = (n) => String(n).padStart(2, "0");
  function utcStamp(dateIso, hhmm, plusHours) {
    const [y, m, d] = dateIso.split("-").map(Number);
    const [hh, mm] = (hhmm || "14:00").split(":").map(Number);
    const t = new Date(Date.UTC(y, m - 1, d, hh - 9 + (plusHours || 0), mm)); // 서울 시각 → UTC
    return t.getUTCFullYear() + pad(t.getUTCMonth() + 1) + pad(t.getUTCDate()) + "T" + pad(t.getUTCHours()) + pad(t.getUTCMinutes()) + "00Z";
  }
  const icsText = (t) => String(t).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
  function calEvent(v, film, date, time) {
    return {
      title: "청춘극장 「" + film + "」",
      place: v.name + " (" + v.place + ")",
      details: "65세 이상 어르신·주민 무료, 선착순 입장. 문의 02-2116-7193. 상영 시간은 바뀔 수 있으니 구청 공지를 확인하세요.",
      start: utcStamp(date, time), end: utcStamp(date, time, 2), date,
    };
  }
  function googleCalUrl(e) {
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(e.title) +
      "&dates=" + e.start + "/" + e.end + "&ctz=Asia/Seoul&location=" + encodeURIComponent(e.place) + "&details=" + encodeURIComponent(e.details);
  }
  function downloadIcs(e) {
    const now = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nowon-munhwa//KO", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      "UID:" + e.start + "-" + [...e.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) + "@nowon-munhwa", "DTSTAMP:" + now,
      "DTSTART:" + e.start, "DTEND:" + e.end, "SUMMARY:" + icsText(e.title), "LOCATION:" + icsText(e.place), "DESCRIPTION:" + icsText(e.details),
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:" + icsText("내일 " + e.title), "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/calendar;charset=utf-8" }));
    const a = el("a", { href: url, download: "청춘극장-" + e.date + ".ics" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function calIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "cal-icon"); svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = '<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M8 2.5v4M16 2.5v4M3 9.5h18M12 12.5v5M9.5 15h5"/>';
    return svg;
  }
  function calPanel(v, film, dates, time) {
    const upcoming = dates.filter((d) => d >= TODAY);
    if (!upcoming.length) return null;
    return el("details", { class: "film-more cal-more" },
      el("summary", {}, calIcon(), "내 달력에 넣기"),
      el("div", { class: "cal-list" }, upcoming.map((d) => {
        const e = calEvent(v, film, d, time);
        return el("div", { class: "cal-item" },
          el("p", { class: "cal-date" }, fmtDate(d) + " " + fmtTime(time)),
          el("div", { class: "cal-btns" },
            el("a", { class: "action-btn", href: googleCalUrl(e), target: "_blank", rel: "noopener" }, "구글 캘린더에 넣기"),
            el("button", { type: "button", class: "action-btn ghost", onclick: () => downloadIcs(e) }, "아이폰·기타 달력에 넣기")));
      })),
      el("p", { class: "place-note" }, "아이폰·기타 달력에 넣으면 하루 전에 알림이 와요."));
  }

  // ---------- 내 기록 (봤어요·갔어요) ----------
  // 서버가 없으므로 기록은 이 브라우저(localStorage)에만 저장한다. 다른 기기로 옮길 때는 내 기록 화면의 파일 내려받기·불러오기.
  // 기록 하나 = 다녀온 날 하나: {id, key, kind, title, place, date, time, memo, url, saved}
  // key는 같은 영화·행사를 묶는 이름(영화는 제목, 행사는 이름+장소, 서울 행사는 주소, 나들이는 장소 id).
  const REC_KEY = "munhwa-records-v1";
  let recCache = null;
  let recBroken = false;
  function loadRecords() {
    if (recCache) return recCache;
    try {
      const raw = JSON.parse(localStorage.getItem(REC_KEY) || "[]");
      recCache = Array.isArray(raw) ? raw.filter(validRecord) : [];
    } catch (e) { recCache = []; recBroken = true; }
    return recCache;
  }
  function saveRecords(list) {
    recCache = list;
    try { localStorage.setItem(REC_KEY, JSON.stringify(list)); recBroken = false; return true; }
    catch (e) { recBroken = true; return false; }
  }
  function validRecord(r) {
    return r && typeof r.id === "string" && typeof r.key === "string" && typeof r.title === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date || "");
  }
  const newId = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const recordsFor = (key) => loadRecords().filter((r) => r.key === key).sort((a, b) => b.date.localeCompare(a.date));

  // 표시가 바뀌면 같은 key를 쓰는 버튼·도장을 모두 다시 그린다.
  const watchers = new Set();
  function watch(node, key, paint) {
    watchers.add({ node, key, paint });
    paint();
    return node;
  }
  function changed() {
    // 화면을 다시 그리며 빠진 버튼은 버린다(바뀌는 때는 늘 사람이 누른 뒤라 화면은 이미 다 그려져 있다).
    for (const w of [...watchers]) {
      if (!w.node.isConnected) { watchers.delete(w); continue; }
      w.paint();
    }
    if (onRecordsChanged) onRecordsChanged();
  }
  let onRecordsChanged = null;

  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const CIRCLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/></svg>';

  function lastVisitText(recs) {
    return fmtDate(recs[0].date) + (recs.length > 1 ? " 외 " + (recs.length - 1) + "번" : "");
  }

  // 카드에 붙는 「봤어요」·「갔어요」 버튼. 누르면 날짜·메모 창이 열린다.
  function markButton(item) {
    const btn = el("button", { type: "button", class: "mark-btn" });
    btn.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); openMarkDialog(item); });
    return watch(btn, item.key, () => {
      const recs = recordsFor(item.key);
      btn.classList.toggle("on", recs.length > 0);
      btn.innerHTML = recs.length ? CHECK : CIRCLE;
      btn.append(document.createTextNode(recs.length ? item.verb + " · " + lastVisitText(recs) : item.verb));
      btn.setAttribute("aria-label", recs.length ? item.title + " — " + item.verb + ", " + lastVisitText(recs) + ". 눌러서 고치기" : item.title + " " + item.verb + " 표시하기");
    });
  }
  // 버튼을 달지 않는 곳(홈, 다가오는 상영)에는 다녀온 것만 도장으로 보여 준다.
  function markChip(key, label) {
    const chip = el("span", { class: "chip done" });
    return watch(chip, key, () => {
      const recs = recordsFor(key);
      chip.hidden = !recs.length;
      chip.textContent = recs.length ? "✓ " + label : "";
    });
  }

  // 아래쪽에 잠깐 뜨는 알림(지운 뒤 되돌리기)
  let toastTimer = null;
  function toast(text, undo) {
    const old = document.querySelector(".toast");
    if (old) old.remove();
    clearTimeout(toastTimer);
    const box = el("div", { class: "toast", role: "status" }, el("span", {}, text),
      undo ? el("button", { type: "button", onclick: () => { undo(); box.remove(); } }, "되돌리기") : null);
    document.body.append(box);
    toastTimer = setTimeout(() => box.remove(), 7000);
  }

  function removeRecord(r) {
    if (!window.confirm(fmtDate(r.date) + " 「" + r.title + "」 기록을 지울까요?")) return false;
    const list = loadRecords();
    const at = list.findIndex((x) => x.id === r.id);
    if (at < 0) return false;
    saveRecords(list.filter((x) => x.id !== r.id));
    changed();
    toast("기록을 지웠어요.", () => {
      const now = loadRecords();
      if (!now.some((x) => x.id === r.id)) { now.splice(Math.min(at, now.length), 0, r); saveRecords(now); changed(); }
    });
    return true;
  }

  function dialogShell(title, ...body) {
    const dlg = el("dialog", { class: "mark-dialog", "aria-label": title },
      el("div", { class: "dlg-head" },
        el("h2", {}, title),
        el("button", { type: "button", class: "dlg-x", "aria-label": "닫기", onclick: () => dlg.close() }, "×")),
      el("div", { class: "dlg-body" }, body));
    dlg.addEventListener("close", () => dlg.remove());
    document.body.append(dlg);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    return dlg;
  }

  // 같은 영화·행사의 기록 목록 + "한 번 더" / 처음이면 바로 입력 창
  function openMarkDialog(item) {
    const recs = recordsFor(item.key);
    if (!recs.length) return openRecordForm(item, null);
    const dlg = dialogShell(item.title,
      el("p", { class: "dlg-sub" }, "내 기록 " + recs.length + "개"),
      el("ul", { class: "dlg-recs" }, recs.map((r) => el("li", {},
        el("div", {}, el("strong", {}, fmtDate(r.date) + (r.time ? " " + fmtTime(r.time) : "")),
          r.place ? el("div", { class: "dlg-place" }, r.place) : null,
          r.memo ? el("div", { class: "dlg-memo" }, "“" + r.memo + "”") : null),
        el("div", { class: "dlg-row-btns" },
          el("button", { type: "button", class: "action-btn ghost small", onclick: () => { dlg.close(); openRecordForm(item, r); } }, "고치기"),
          el("button", { type: "button", class: "action-btn ghost small danger", onclick: () => { if (removeRecord(r)) dlg.close(); } }, "지우기"))))),
      el("div", { class: "dlg-actions" },
        item.choices && !item.choices.some((c) => !recs.some((r) => r.date === c.date)) ? null
          : el("button", { type: "button", class: "action-btn", onclick: () => { dlg.close(); openRecordForm(item, null); } }, item.verb === "봤어요" ? "한 번 더 봤어요" : "한 번 더 갔어요"),
        el("button", { type: "button", class: "action-btn ghost", onclick: () => dlg.close() }, "닫기")));
    return dlg;
  }

  // 날짜·메모 입력 창. rec가 있으면 고치기.
  function openRecordForm(item, rec) {
    const err = el("p", { class: "dlg-err", role: "alert" });
    let pick;
    let choiceSel = null;
    if (item.choices && item.choices.length) {
      // 영화: 상영 회차 중에서 고른다
      // 새로 남길 때는 이미 남긴 회차를 빼고 보여 준다(같은 회차가 두 번 쌓이지 않게).
      const taken = new Set(recordsFor(item.key).filter((r) => !rec || r.id !== rec.id).map((r) => r.date));
      let opts = item.choices.filter((c) => !taken.has(c.date));
      if (!opts.length) opts = item.choices;
      if (rec && !opts.some((c) => c.date === rec.date)) opts = [{ date: rec.date, time: rec.time, place: rec.place }, ...opts];
      const def = rec ? rec.date : opts[0].date;
      if (opts.length === 1) {
        pick = el("p", { class: "dlg-fixed" }, fmtDate(opts[0].date) + " " + fmtTime(opts[0].time) + " · " + opts[0].place);
        choiceSel = () => opts[0];
      } else {
        const sel = el("select", { id: "rec-date", class: "dlg-input" }, opts.map((c, i) =>
          el("option", { value: String(i), selected: c.date === def }, fmtDate(c.date) + " " + fmtTime(c.time))));
        pick = [el("label", { for: "rec-date" }, "본 날"), sel];
        choiceSel = () => opts[Number(sel.value)];
      }
    } else {
      const input = el("input", { type: "date", id: "rec-date", class: "dlg-input", required: true,
        min: item.min || null, max: item.max || TODAY, value: rec ? rec.date : item.defaultDate || TODAY });
      pick = [el("label", { for: "rec-date" }, item.verb === "봤어요" ? "본 날" : "다녀온 날"), input,
        item.min ? el("p", { class: "dlg-hint" }, fmtDate(item.min) + "부터 고를 수 있어요.") : null];
      choiceSel = () => ({ date: input.value, time: null, place: item.place });
    }
    const memo = el("input", { type: "text", id: "rec-memo", class: "dlg-input", maxlength: "60", autocomplete: "off",
      placeholder: "예: 아내랑 같이, 눈물 남", value: rec ? rec.memo || "" : "" });

    const save = () => {
      const c = choiceSel();
      const max = item.max || TODAY;
      if (!c || !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) { err.textContent = "날짜를 골라 주세요."; return; }
      if (c.date > max) { err.textContent = "앞으로의 날짜는 고를 수 없어요. " + fmtDate(max) + "까지 고를 수 있어요."; return; }
      if (item.min && c.date < item.min && !(rec && rec.date === c.date)) { err.textContent = fmtDate(item.min) + "부터 고를 수 있어요."; return; }
      const list = loadRecords();
      const data = { key: item.key, kind: item.kind, title: item.title, place: c.place || item.place || null,
        date: c.date, time: c.time || null, memo: memo.value.trim().slice(0, 60) || null, url: item.url || null, verb: item.verb };
      if (rec) {
        const i = list.findIndex((x) => x.id === rec.id);
        if (i >= 0) list[i] = Object.assign({}, list[i], data, { place: c.place || rec.place || data.place });
      } else {
        list.push(Object.assign({ id: newId(), saved: TODAY }, data));
      }
      if (!saveRecords(list)) { err.textContent = "이 브라우저에서는 기록을 저장할 수 없어요. 개인정보 보호(시크릿) 모드인지 확인해 주세요."; return; }
      changed();
      dlg.close();
      toast(rec ? "기록을 고쳤어요." : "내 기록에 남겼어요 · " + fmtDate(c.date));
    };

    const dlg = dialogShell(rec ? "기록 고치기" : item.title + " — " + item.verb,
      rec ? el("p", { class: "dlg-sub" }, item.title) : null,
      el("form", { class: "dlg-form", onsubmit: (ev) => { ev.preventDefault(); save(); } },
        el("div", { class: "dlg-field" }, pick),
        el("div", { class: "dlg-field" }, el("label", { for: "rec-memo" }, "한 줄 메모 ", el("span", { class: "dlg-opt" }, "(안 써도 돼요)")), memo),
        err,
        el("div", { class: "dlg-actions" },
          el("button", { type: "submit", class: "action-btn" }, "저장"),
          rec ? el("button", { type: "button", class: "action-btn ghost danger", onclick: () => { if (removeRecord(rec)) dlg.close(); } }, "지우기") : null,
          el("button", { type: "button", class: "action-btn ghost", onclick: () => dlg.close() }, "취소"))));
    return dlg;
  }

  // 항목 만들기: 영화(상영 회차에서 고름), 주말 행사, 서울 행사, 나들이
  const filmKey = (title) => "film:" + title;
  function filmItem(s, v) {
    const time = s.time || (v && v.time);
    const place = v ? v.name : null;
    const choices = s.dates.filter((d) => d <= TODAY).map((d) => ({ date: d, time, place })).reverse();
    return { key: filmKey(s.film), kind: "영화", verb: "봤어요", title: s.film, place, choices, defaultDate: choices.length ? choices[0].date : null };
  }
  function filmMark(s, v) {
    const item = filmItem(s, v);
    return el("div", { class: "mark-slot" }, item.choices.length ? markButton(item) : markChip(item.key, "본 영화"));
  }
  const eventKey = (e) => "event:" + e.name + "|" + (e.place || "");
  function weekendItem(e, sat) {
    let def = TODAY;
    if (sat && sat <= TODAY) def = TODAY <= addDays(sat, 1) ? TODAY : sat;
    return { key: eventKey(e), kind: e.category, verb: "갔어요", title: e.name, place: [e.gu, e.place].filter(Boolean).join(" · "), url: e.url, defaultDate: def };
  }
  const seoulKey = (e) => "seoul:" + (e.url || e.name);
  function seoulItem(e) {
    const max = e.end < TODAY ? e.end : TODAY;
    return { key: seoulKey(e), kind: e.category, verb: "갔어요", title: e.name, place: e.gu + " · " + e.place, url: e.url, min: e.start, max, defaultDate: max };
  }
  const placeKey = (p) => "place:" + p.id;
  function placeItem(p) {
    return { key: placeKey(p), kind: "나들이", verb: "갔어요", title: p.name, place: p.area, url: "outing.html#p-" + p.id, defaultDate: TODAY };
  }

  function screeningRow(s, films, past, timeText, v) {
    let li;
    if (s.closed) {
      return el("li", { class: "row closed" + (past ? " past" : "") },
        el("div", { class: "thumb blank", "aria-hidden": "true" }, "휴관"),
        el("div", {}, el("div", { class: "when" }, fmtDates(s.dates)), el("div", { class: "title" }, s.note || "휴관")));
    }
    li = el("li", { class: "row" + (past ? " past" : ""), id: screeningId(s) },
      filmThumb(films, s.film, () => li, { interactive: true }),
      el("div", {},
        el("div", { class: "title" }, s.film),
        el("div", { class: "meta" }, filmMeta(films, s.film)),
        el("div", { class: "when" }, fmtDates(s.dates) + (timeText ? " " + timeText : "")),
        filmMore(films, s.film),
        !past && v ? calPanel(v, s.film, s.dates, s.time || v.time) : null,
        filmMark(s, v)));
    return li;
  }

  // 상영관마다 그 달 상영을 나눈다: 지난 것 / 다음 하나 / 나머지
  function splitScreenings(items) {
    const past = items.filter((s) => s.dates.every((d) => d < TODAY));
    const coming = items.filter((s) => !past.includes(s));
    const next = coming.find((s) => !s.closed);
    return { past, coming, next, rest: coming.filter((s) => s !== next) };
  }
  // 홈에서 영화를 누르면 상영표의 그 상영으로 바로 간다: cheongchun.html#s-<상영관>-<첫 날짜>
  const screeningId = (s) => "s-" + s.venue + "-" + s.dates[0];
  const nextDate = (s) => s && s.dates.find((d) => d >= TODAY);
  const venueDays = (v) => "매주 " + (v.days || "") + " " + fmtTime(v.time);

  // 맨 위 바로가기: 세 곳을 한 줄씩 보여 주고, 누르면 그 상영관으로 내려간다.
  function venueJump(venues, byVenue) {
    return el("nav", { class: "card venue-jump", "aria-label": "상영관 바로가기" },
      el("p", { class: "jump-title" }, "상영관 " + venues.length + "곳"),
      el("ul", {}, venues.map((v) => {
        const { next, coming } = splitScreenings(byVenue[v.id]);
        const d = nextDate(next);
        return el("li", {}, el("a", { href: "#v-" + v.id },
          el("span", { class: "jump-main" },
            el("span", { class: "jump-name" }, v.short ? el("span", { class: "venue-tag" }, v.short) : null, v.name),
            el("span", { class: "jump-days" }, venueDays(v))),
          el("span", { class: "jump-next" }, d ? "다음 " + fmtDate(d) : (coming.length ? "" : "이 달 끝"), el("span", { "aria-hidden": "true" }, " ›"))));
      })));
  }

  function venueCard(v, items, films, nextMonth, soonest) {
    const timeText = fmtTime(v.time);
    const { past, coming, next, rest } = splitScreenings(items);

    const head = el("header", { class: "venue-head" },
      el("h2", {}, v.short ? el("span", { class: "venue-tag" }, v.short) : null, v.name),
      el("p", { class: "venue-days" }, venueDays(v)),
      el("p", { class: "sub" }, [v.area, v.place, v.seats ? v.seats + "석" : null].filter(Boolean).join(" · ")));

    let feature = null;
    if (next) {
      const dates = next.dates.filter((d) => d >= TODAY);
      const media = el("div", { class: "feature-media" });
      media.append(filmThumb(films, next.film, () => media, { interactive: true, big: true }));
      // 주황은 화면 전체에서 가장 가까운 상영 하나에만 쓴다.
      feature = el("div", { class: "feature" + (next === soonest ? " soonest" : ""), id: screeningId(next) },
        el("p", { class: "feature-label" }, next === soonest ? "가장 가까운 상영" : "이곳 다음 상영"),
        media,
        el("p", { class: "feature-title" }, next.film),
        el("p", { class: "feature-meta" }, filmMeta(films, next.film)),
        el("p", { class: "feature-when" }, fmtDates(dates) + " " + timeText),
        filmMore(films, next.film),
        calPanel(v, next.film, next.dates, next.time || v.time),
        filmMark(next, v));
    }

    return el("article", { class: "card venue", id: "v-" + v.id, "aria-label": v.name },
      head,
      el("div", { class: "venue-body" },
        feature,
        rest.length ? [el("p", { class: "list-label" }, next ? "그다음 상영" : "이 달 상영"), el("ul", { class: "rows" }, rest.map((s) => screeningRow(s, films, false, timeText, v)))] : null,
        !items.length ? el("p", { class: "empty" }, "이 달 상영 정보가 아직 없어요.") : null,
        !coming.length && items.length ? el("p", { class: "empty" }, "이 달 상영은 모두 끝났어요.",
          nextMonth ? [" ", el("button", { type: "button", class: "inline-btn", onclick: nextMonth.go }, nextMonth.label + " 상영표 보기 ›")] : null) : null,
        past.length ? el("details", { class: "past-list" },
          el("summary", {}, "지난 상영 " + past.length + "개 보기"),
          el("ul", { class: "rows" }, past.map((s) => screeningRow(s, films, true, timeText, v)))) : null));
  }

  function renderCheongchunPage(data) {
    const { index, venues, films, months, monthFiles } = data;
    fill($("cc-notice"), withPhoneLinks(data.notice || ""));
    const ccStale = cheongchunStale(months);
    if (ccStale) $("month-tabs").before(ccStale);

    if (!months.length) {
      fill($("venues"), el("p", { class: "empty" }, "아직 상영표가 없어요."));
      return;
    }
    const thisMonth = TODAY.slice(0, 7);
    let current = months.includes(thisMonth) ? thisMonth : (months.find((m) => m > thisMonth) || months[months.length - 1]);
    const target = decodeURIComponent(location.hash.slice(1));
    const targetMonth = /^s-/.test(target) ? months.find((m, i) => monthFiles[i].screenings.some((s) => !s.closed && screeningId(s) === target)) : null;
    if (targetMonth) current = targetMonth;

    function draw() {
      fill($("month-tabs"), months.map((m) =>
        el("button", {
          class: "tab", role: "tab", type: "button",
          "aria-selected": String(m === current),
          onclick: () => { current = m; draw(); },
        }, monthLabel(m))));

      const file = monthFiles[months.indexOf(current)];
      const after = months[months.indexOf(current) + 1];
      const nextMonth = after ? { label: monthLabel(after), go: () => { current = after; draw(); window.scrollTo(0, 0); } } : null;
      const byVenue = Object.fromEntries(venues.map((v) => [v.id,
        file.screenings.filter((s) => s.venue === v.id).sort((a, b) => a.dates[0].localeCompare(b.dates[0]))]));
      const nexts = venues.map((v) => ({ v, s: splitScreenings(byVenue[v.id]).next })).filter((x) => x.s);
      nexts.sort((a, b) => nextDate(a.s).localeCompare(nextDate(b.s)) || (a.v.time || "").localeCompare(b.v.time || ""));
      const soonest = nexts.length ? nexts[0].s : null;
      fill($("venues"),
        venues.length > 1 ? venueJump(venues, byVenue) : null,
        venues.map((v) => venueCard(v, byVenue[v.id], films, nextMonth, soonest)));

      const day = checkedDay(index.cheongchun.updated);
      fill($("checked"),
        day ? day + "에 확인한 정보예요." : null,
        file.source ? [" 출처: ", el("a", { href: file.source, target: "_blank", rel: "noopener" }, "노원구청 공지")] : null);
    }
    draw();
    if (targetMonth) showScreening(target);
  }

  // 상영표에서 그 상영을 찾아 보여 주고 잠깐 테두리를 칠한다.
  function showScreening(id) {
    const node = document.getElementById(id);
    if (!node) return;
    const closed = node.closest("details");
    if (closed) closed.open = true;
    node.classList.add("flash");
    // 다음 상영(맨 위 큰 그림)이면 상영관 이름부터 보이게 카드 맨 위로 간다.
    const spot = node.classList.contains("feature") ? node.closest(".venue") || node : node;
    requestAnimationFrame(() => spot.scrollIntoView({ block: "start" }));
    setTimeout(() => node.classList.remove("flash"), 2600);
  }

  // 상영관마다 가장 가까운 상영 하나 (수·목처럼 이틀 하는 영화는 한 줄로)
  function nextPerVenue(data) {
    const list = [];
    for (const v of data.venues) {
      let found = null;
      for (const file of data.monthFiles) {
        for (const s of file.screenings) {
          if (s.closed || s.venue !== v.id) continue;
          const d = s.dates.find((x) => x >= TODAY);
          if (d && (!found || d < found.date)) found = { date: d, screening: s, v };
        }
      }
      if (found) list.push(found);
    }
    list.sort((a, b) => a.date.localeCompare(b.date) || (a.screening.time || a.v.time || "").localeCompare(b.screening.time || b.v.time || ""));
    return list;
  }

  function renderHomeCheongchun(data) {
    const items = nextPerVenue(data);
    if (!items.length) {
      fill($("home-cheongchun"), cheongchunStale(data.months), el("p", { class: "empty" }, "다가오는 상영 정보가 아직 없어요."));
      return data;
    }
    fill($("home-cheongchun"), cheongchunStale(data.months),
      el("div", { class: "card home-list" }, el("ul", { class: "rows" }, items.map(({ screening: s, v }) => {
        const dates = s.dates.filter((d) => d >= TODAY);
        return el("li", { class: "row stretch-row" },
          filmThumb(data.films, s.film, null, { interactive: false }),
          el("div", {},
            el("div", { class: "title" }, el("a", { class: "stretch-link", href: "cheongchun.html#" + screeningId(s) }, s.film)),
            el("div", { class: "meta" }, ["영화", filmMeta(data.films, s.film)].filter(Boolean).join(" · ")),
            el("div", { class: "when" }, fmtDates(dates) + " " + fmtTime(s.time || v.time)),
            el("div", { class: "meta venue-line" }, v.short ? el("span", { class: "venue-tag" }, v.short) : null, v.name),
            el("div", { class: "mark-slot" }, markChip(filmKey(s.film), "본 영화"))));
      }))));
    return data;
  }

  // ---------- 주말 무료 행사 ----------
  async function loadWeekendIndex() {
    const index = await getJSON("data/index.json");
    const weekends = [...(index.weekend.weekends || [])].sort();
    return { index, weekends };
  }

  // "11월 28일(토)–29일(일)"
  function weekendRange(file) {
    const sat = file.weekend;
    const sun = addDays(sat, 1);
    return fmtDate(sat) + "–" + (monthOf(sun) === monthOf(sat) ? dayOf(sun) + "일(" + wd(sun) + ")" : fmtDate(sun));
  }

  // 도서관 행사는 도서관 탭에 더해, 종류(kind)가 공연·감상·강연이면 공연 탭에, 전시면 전시 탭에도 보인다.
  const KIND_TAB = { 공연: "공연", 감상: "공연", 강연: "공연", 전시: "전시" };
  function inTab(e, tab) {
    return e.category === tab || (e.category === "도서관" && KIND_TAB[e.kind] === tab);
  }
  const NO_INFO = /^(안내 없음|정보 없음|없음|-)$/;

  // sat가 있으면(주말 행사 화면) 「갔어요」 버튼을 단다. 버튼이 있는 카드는 제목 링크를 카드 전체로 넓혀 그대로 어디를 눌러도 열린다.
  function eventCard(e, sat) {
    const markable = typeof sat === "string";
    const chips = el("div", { class: "chips" },
      el("span", { class: "chip" }, e.category === "도서관" && e.kind ? "도서관 · " + e.kind : e.category),
      e.lastWeekend && el("span", { class: "chip last" }, "이번 주말이 마지막"),
      e.caution && el("span", { class: "chip warn" }, e.caution),
      markable ? null : markChip(eventKey(e), "갔어요"));
    const body = [
      (e.gu || e.place) && el("p", { class: "line" }, [e.gu, e.place].filter(Boolean).join(" · ")),
      (e.period || e.time) && el("p", { class: "line" }, [e.period, fmtTime(e.time)].filter(Boolean).join(" · ")),
      e.reservation && !NO_INFO.test(e.reservation.trim()) && el("p", { class: "line" }, el("strong", {}, "예약 "), e.reservation),
      e.url && el("span", { class: "chev", "aria-hidden": "true" }, "›")];
    if (markable) {
      return el("article", { class: "card event" + (e.url ? " stretch" : "") }, chips,
        el("h3", {}, e.url ? el("a", { class: "stretch-link", href: e.url, target: "_blank", rel: "noopener" }, e.name) : e.name),
        body, el("div", { class: "mark-slot" }, markButton(weekendItem(e, sat))));
    }
    const card = el("article", { class: "card event" }, chips, el("h3", {}, e.name), body);
    return e.url ? el("a", { class: "card-link", href: e.url, target: "_blank", rel: "noopener" }, card) : card;
  }

  function lastStrip(file) {
    const last = file.events.filter((e) => e.lastWeekend);
    if (!last.length) return [];
    return el("div", { class: "strip-wrap" },
      el("p", { class: "strip-title" }, "이번 주말이 마지막이에요 · " + last.length + "개"),
      el("div", { class: "strip" }, last.map((e) => {
        const inner = [el("div", { class: "name" }, e.name), el("div", { class: "where" }, [e.gu, e.place].filter(Boolean).join(" · "))];
        return e.url ? el("a", { href: e.url, target: "_blank", rel: "noopener" }, inner) : el("div", {}, inner);
      })));
  }

  function renderWeekendPage(state) {
    const { index, weekends } = state;
    const day = checkedDay(index.weekend.updated);
    $("checked").textContent = day ? day + "에 확인한 정보예요. 매주 월요일 아침에 새로 채워져요." : "";
    if (!weekends.length) {
      fill($("events"), el("p", { class: "empty" }, "아직 주말 행사 정보가 없어요. 매주 월요일 아침에 새로 채워져요."));
      return;
    }
    const stale = weekendStale(weekends);
    if (stale) $("cat-tabs").before(stale);
    const requested = params.get("w");
    let current = weekends.includes(requested) ? requested : weekends[weekends.length - 1];
    let category = CATEGORIES[0];
    const cache = {};

    async function show() {
      let file;
      try {
        file = cache[current] || (cache[current] = await getJSON("data/weekend/" + current + ".json"));
      } catch (err) {
        showError($("events"), err);
        return;
      }
      $("wk-title").textContent = weekendRange(file) + " 무료 행사";
      fill($("wk-last"), lastStrip(file));

      fill($("cat-tabs"), CATEGORIES.map((c) => {
        const n = file.events.filter((e) => inTab(e, c)).length;
        return el("button", {
          class: "tab", role: "tab", type: "button",
          "aria-selected": String(c === category),
          onclick: () => { category = c; show(); },
        }, c, el("span", { class: "count" }, n));
      }));

      const inCat = file.events.filter((e) => inTab(e, category));
      const sections = ZONES.map((z) => {
        const list = inCat.filter((e) => e.zone === z.id);
        if (!list.length) return null;
        return el("section", { class: "zone" }, el("h2", {}, z.label), el("div", { class: "grid three" }, list.map((e) => eventCard(e, file.weekend))));
      }).filter(Boolean);
      fill($("events"), sections.length ? sections : el("p", { class: "empty" }, "이 분류에는 이번 주말 행사가 없어요."));

      if (weekends.length > 1) {
        const select = el("select", { id: "wk-select", onchange: (ev) => { current = ev.target.value; show(); } },
          [...weekends].reverse().map((w) =>
            el("option", { value: w, selected: w === current }, fmtDate(w) + " 주말")));
        fill($("wk-picker"), el("label", { for: "wk-select" }, "지난 주말 보기"), select);
      }
    }
    show();
  }

  // 홈: 분류가 고르게 섞이도록 4개 고른다(마지막 주말·노원구 우선).
  async function renderHomeWeekend() {
    const { index, weekends } = await loadWeekendIndex();
    if (!weekends.length) {
      fill($("home-weekend"), el("p", { class: "empty" }, "아직 주말 행사 정보가 없어요."));
      return index;
    }
    const file = await getJSON("data/weekend/" + weekends[weekends.length - 1] + ".json");
    $("home-wk-range").textContent = weekendRange(file);
    const zoneRank = { nowon: 0, near: 1, seoul: 2 };
    const ranked = [...file.events].sort((a, b) =>
      (zoneRank[a.zone] - zoneRank[b.zone]) || ((b.lastWeekend ? 1 : 0) - (a.lastWeekend ? 1 : 0)));
    const buckets = CATEGORIES.map((c) => ranked.filter((e) => e.category === c));
    const picks = [];
    for (let i = 0; picks.length < 4 && buckets.some((b) => b.length > i); i++) {
      for (const b of buckets) if (b[i] && picks.length < 4) picks.push(b[i]);
    }
    fill($("home-weekend"), weekendStale(weekends), picks.length ? el("div", { class: "grid" }, picks.map((e) => eventCard(e)))
      : el("p", { class: "empty" }, "이번 주말 행사가 아직 없어요."));
    return index;
  }

  // ---------- 나들이 ----------
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

  function placeCard(p) {
    const fresh = p.opened && p.opened <= TODAY && daysBetween(p.opened, TODAY) <= 90;
    const list = (title, items) => items && items.length
      ? [el("h3", { class: "place-h" }, title), el("ul", { class: "place-list" }, items.map((t) => el("li", {}, t)))] : null;
    return el("article", { class: "card place", id: "p-" + p.id },
      el("div", { class: "chips" },
        el("span", { class: "chip" }, p.kind),
        p.fee ? el("span", { class: "chip" }, p.fee) : null,
        fresh ? el("span", { class: "chip new" }, monthOf(p.opened) + "월 " + dayOf(p.opened) + "일 새로 열었어요") : null),
      el("h2", {}, p.name),
      el("p", { class: "place-addr" }, p.area + " · " + p.address),
      el("p", { class: "place-summary" }, p.summary),
      p.season ? el("p", { class: "place-season" }, p.season) : null,
      list("볼거리", p.highlights),
      list("가는 길", p.access),
      p.parking ? el("p", { class: "place-note" }, "주차: " + p.parking) : null,
      p.lat != null ? [el("h3", { class: "place-h" }, "약도"), mapBox(p, p.name)] : null,
      p.phone ? el("div", { class: "place-actions" },
        el("a", { class: "action-btn ghost", href: "tel:" + p.phone.replace(/-/g, "") }, "전화 문의 " + p.phone)) : null,
      p.phoneLabel ? el("p", { class: "place-note" }, "문의: " + p.phoneLabel) : null,
      el("div", { class: "mark-slot" }, markButton(placeItem(p))),
      el("p", { class: "place-source" }, "출처: ", el("a", { href: p.source, target: "_blank", rel: "noopener" }, p.sourceLabel || "원문 보기"), " · " + checkedDay(p.checked) + " 확인"));
  }

  async function renderOutingPage() {
    const data = await getJSON("data/places.json");
    const places = data.places || [];
    fill($("places"), places.length ? el("div", { class: "places" }, places.map(placeCard))
      : el("p", { class: "empty" }, "아직 넣은 장소가 없어요."));
    const day = checkedDay(data.updated);
    $("checked").textContent = day ? day + "에 확인한 정보예요." : "";
  }

  // ---------- 서울 행사 ----------
  const SEOUL_TABS = ["전체", "축제·행사", "전시·공연"];
  function fmtDay(iso) {
    return (iso.slice(0, 4) !== TODAY.slice(0, 4) ? iso.slice(0, 4) + "년 " : "") + monthOf(iso) + "월 " + dayOf(iso) + "일";
  }

  function seoulCard(e) {
    const left = daysBetween(TODAY, e.end);
    const notYet = e.start > TODAY;
    const mapSlot = el("div", {});
    const more = e.lat != null ? el("details", { class: "film-more map-more" },
      el("summary", {}, "약도 보기"), mapSlot) : el("p", { class: "place-note" }, "여러 곳에서 열려요. 장소는 자세히 보기에서 확인하세요.");
    if (e.lat != null) more.addEventListener("toggle", () => {
      if (more.open && !mapSlot.firstChild) mapSlot.append(mapBox({ lat: e.lat, lng: e.lng, mapQuery: e.mapQuery || e.place }, e.mapQuery || e.place));
    });
    return el("article", { class: "card seoul-event" },
      el("div", { class: "chips" },
        el("span", { class: "chip" }, e.category),
        e.fee ? el("span", { class: "chip" + (e.fee === "무료" ? "" : " warn") }, e.fee) : null,
        notYet ? el("span", { class: "chip new" }, fmtDay(e.start) + " 시작")
          : left <= 7 ? el("span", { class: "chip last" }, left <= 0 ? "오늘 끝나요" : fmtDay(e.end) + "까지, 곧 끝나요") : null,
        e.caution && e.caution !== e.fee ? el("span", { class: "chip warn" }, e.caution) : null),
      el("h2", { class: "event-title" }, e.name),
      el("p", { class: "place-addr" }, e.gu + " · " + e.place),
      el("p", { class: "event-line" }, fmtDay(e.start) + " – " + fmtDay(e.end)),
      e.time ? el("p", { class: "event-line" }, e.time) : null,
      more,
      el("div", { class: "mark-slot" }, notYet ? markChip(seoulKey(e), "갔어요") : markButton(seoulItem(e))),
      el("p", { class: "place-source" }, el("a", { href: e.url, target: "_blank", rel: "noopener" }, "자세히 보기 (비짓서울)")));
  }

  async function renderSeoulPage() {
    const data = await getJSON("data/seoul.json");
    const live = (data.events || []).filter((e) => e.end >= TODAY)
      .sort((a, b) => (a.category === b.category ? 0 : a.category === "축제·행사" ? -1 : 1) || a.end.localeCompare(b.end));
    const sStale = seoulStale(data.updated);
    if (sStale) $("seoul-tabs").before(sStale);
    let current = "전체";
    function draw() {
      fill($("seoul-tabs"), SEOUL_TABS.map((t) => {
        const n = t === "전체" ? live.length : live.filter((e) => e.category === t).length;
        return el("button", { class: "tab", role: "tab", type: "button", "aria-selected": String(t === current), onclick: () => { current = t; draw(); } },
          t, el("span", { class: "count" }, String(n)));
      }));
      const list = live.filter((e) => current === "전체" || e.category === current);
      fill($("seoul-events"), list.length ? el("div", { class: "grid" }, list.map(seoulCard)) : el("p", { class: "empty" }, "지금 열리는 행사가 없어요."));
    }
    draw();
    const day = checkedDay(data.updated);
    fill($("checked"), day ? day + "에 확인한 정보예요. " : null, data.source ? ["출처: ", el("a", { href: data.source, target: "_blank", rel: "noopener" }, "비짓서울 전시·공연·축제·행사")] : null);
  }

  // 홈: 서울 행사 4개 — 축제 먼저, 그다음 곧 끝나는 전시 순
  async function renderHomeSeoul() {
    const data = await getJSON("data/seoul.json");
    const live = (data.events || []).filter((e) => e.end >= TODAY && e.start <= TODAY)
      .sort((a, b) => (a.category === b.category ? 0 : a.category === "축제·행사" ? -1 : 1) || a.end.localeCompare(b.end))
      .slice(0, 4);
    fill($("home-seoul"), seoulStale(data.updated), live.length ? el("div", { class: "grid" }, live.map((e) => {
      const left = daysBetween(TODAY, e.end);
      return el("a", { class: "card-link", href: "seoul.html" },
        el("article", { class: "card event" },
          el("div", { class: "chips" },
            el("span", { class: "chip" }, e.category),
            left <= 7 ? el("span", { class: "chip last" }, left <= 0 ? "오늘 끝나요" : fmtDay(e.end) + "까지") : null,
            markChip(seoulKey(e), "갔어요")),
          el("h3", {}, e.name),
          el("p", { class: "line" }, e.gu + " · " + e.place),
          el("p", { class: "line" }, fmtDay(e.start) + " – " + fmtDay(e.end)),
          el("span", { class: "chev", "aria-hidden": "true" }, "›")));
    })) : el("p", { class: "empty" }, "지금 열리는 서울 행사가 없어요."));
    return data;
  }

  // ---------- 내 기록 화면 ----------
  const KIND_ORDER = ["영화", "공연", "전시", "도서관", "축제·행사", "전시·공연", "나들이"];
  const kindUnit = (k) => (k === "영화" ? "편" : "번");

  function recordItem(r) {
    // 기록에서 바로 고칠 때: 날짜는 오늘까지 자유롭게
    return { key: r.key, kind: r.kind, verb: r.verb || (r.kind === "영화" ? "봤어요" : "갔어요"), title: r.title, place: r.place, url: r.url, max: TODAY };
  }

  function exportRecords() {
    const list = loadRecords();
    const body = JSON.stringify({ app: "nowon-munhwa", version: 1, exported: TODAY, records: list }, null, 2);
    const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
    const a = el("a", { href: url, download: "노원문화달력-내기록-" + TODAY + ".json" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast("기록 " + list.length + "개를 파일로 내려받았어요.");
  }

  function importRecords(file, report) {
    const reader = new FileReader();
    reader.onload = () => {
      let incoming;
      try {
        const data = JSON.parse(reader.result);
        incoming = Array.isArray(data) ? data : data && data.records;
        if (!Array.isArray(incoming)) throw new Error("형식");
      } catch (e) {
        report("이 파일은 노원 문화달력 기록 파일이 아니에요. 「기록 내려받기」로 받은 파일을 골라 주세요.", true);
        return;
      }
      const list = loadRecords();
      const have = new Set(list.map((r) => r.id));
      let added = 0;
      for (const r of incoming) {
        if (!validRecord(r) || have.has(r.id)) continue;
        list.push({ id: r.id, key: r.key, kind: String(r.kind || ""), title: r.title, place: r.place || null, date: r.date,
          time: r.time || null, memo: r.memo ? String(r.memo).slice(0, 60) : null, url: r.url || null, verb: r.verb || null, saved: r.saved || TODAY });
        have.add(r.id);
        added++;
      }
      if (!saveRecords(list)) { report("이 브라우저에서는 기록을 저장할 수 없어요.", true); return; }
      changed();
      report(added ? "새 기록 " + added + "개를 더했어요. (이미 있던 기록은 그대로 두었어요)" : "더할 새 기록이 없어요. 이미 모두 들어 있어요.");
    };
    reader.onerror = () => report("파일을 읽지 못했어요.", true);
    reader.readAsText(file);
  }

  function renderRecordsPage() {
    let year = null;
    const status = el("p", { class: "backup-status", role: "status" });
    const report = (text, bad) => { status.textContent = text; status.classList.toggle("bad", !!bad); };
    const fileInput = el("input", { type: "file", accept: ".json,application/json", class: "visually-hidden", id: "rec-file",
      onchange: (ev) => { const f = ev.target.files[0]; if (f) importRecords(f, report); ev.target.value = ""; } });
    fill($("rec-backup"),
      el("h2", {}, "기록 옮기기·보관하기"),
      el("p", { class: "place-note" }, "기록은 지금 쓰는 이 휴대폰(이 브라우저)에만 저장돼요. 다른 기기에서 보거나, 휴대폰을 바꾸거나, 사이트 데이터를 지워도 되살릴 수 있게 가끔 파일로 받아 두세요."),
      el("div", { class: "place-actions" },
        el("button", { type: "button", class: "action-btn", onclick: exportRecords }, "기록 내려받기"),
        el("label", { class: "action-btn ghost", for: "rec-file" }, "기록 불러오기"), fileInput),
      status,
      el("details", { class: "film-more" }, el("summary", {}, "다른 기기로 옮기는 법"),
        el("ol", { class: "place-list" },
          el("li", {}, "이 화면에서 「기록 내려받기」를 눌러 파일을 받아요."),
          el("li", {}, "그 파일을 카카오톡 「나와의 채팅」 등으로 다른 기기에 보내요."),
          el("li", {}, "다른 기기에서 이 화면을 열고 「기록 불러오기」로 그 파일을 골라요. 이미 있는 기록은 겹치지 않아요."))));

    function draw() {
      const all = [...loadRecords()].sort((a, b) => b.date.localeCompare(a.date) || (b.time || "").localeCompare(a.time || ""));
      if (recBroken && !document.querySelector(".rec-broken")) {
        const warn = staleBox("이 브라우저는 기록 저장이 막혀 있어요. 개인정보 보호(시크릿) 모드에서는 기록이 남지 않아요.");
        warn.classList.add("rec-broken");
        $("rec-summary").before(warn);
      }
      if (!all.length) {
        fill($("rec-summary"));
        fill($("rec-list"), el("div", { class: "empty rec-empty" },
          el("p", {}, "아직 기록이 없어요."),
          el("p", {}, "청춘극장 영화 아래 「봤어요」, 주말 행사·서울 행사·나들이 카드의 「갔어요」를 누르면 여기에 날짜순으로 모여요.")));
        return;
      }
      const years = [...new Set(all.map((r) => r.date.slice(0, 4)))];
      if (!years.includes(year)) year = years.includes(TODAY.slice(0, 4)) ? TODAY.slice(0, 4) : years[0];
      const inYear = all.filter((r) => r.date.startsWith(year));
      const counts = {};
      for (const r of inYear) counts[r.kind] = (counts[r.kind] || 0) + 1;
      const rank = (k) => (KIND_ORDER.includes(k) ? KIND_ORDER.indexOf(k) : 99);
      const kinds = Object.keys(counts).sort((a, b) => rank(a) - rank(b));
      fill($("rec-summary"),
        years.length > 1 ? el("div", { class: "tabs", role: "tablist", "aria-label": "해 고르기" }, years.map((y) =>
          el("button", { class: "tab", role: "tab", type: "button", "aria-selected": String(y === year), onclick: () => { year = y; draw(); } }, y + "년"))) : null,
        el("div", { class: "card rec-sum" },
          el("p", { class: "rec-sum-title" }, year + "년 내 문화 기록 ", el("strong", {}, inYear.length + "번")),
          el("ul", { class: "rec-counts" }, kinds.map((k) => el("li", {}, el("span", {}, k), el("strong", {}, counts[k] + kindUnit(k)))))));

      const months = [...new Set(inYear.map((r) => r.date.slice(0, 7)))];
      fill($("rec-list"), months.map((m) => el("section", { class: "rec-month" },
        el("h2", {}, monthLabel(m)),
        el("ul", { class: "rec-rows" }, inYear.filter((r) => r.date.startsWith(m)).map((r) => el("li", { class: "card rec-row" },
          el("div", { class: "rec-date" }, el("span", { class: "rec-day" }, dayOf(r.date)), el("span", { class: "rec-wd" }, wd(r.date))),
          el("div", { class: "rec-main" },
            el("div", { class: "chips" }, el("span", { class: "chip" }, r.kind || "기록"),
              r.time ? el("span", { class: "chip" }, fmtTime(r.time)) : null),
            el("p", { class: "rec-title" }, r.url ? el("a", { href: r.url, target: r.url.startsWith("http") ? "_blank" : null, rel: "noopener" }, r.title) : r.title),
            r.place ? el("p", { class: "rec-place" }, r.place) : null,
            r.memo ? el("p", { class: "rec-memo" }, "“" + r.memo + "”") : null),
          el("button", { type: "button", class: "action-btn ghost small", "aria-label": fmtDate(r.date) + " " + r.title + " 기록 고치기",
            onclick: () => openRecordForm(recordItem(r), r) }, "고치기")))))));
    }
    onRecordsChanged = draw;
    draw();
  }

  // ---------- 더숲아트시네마 ----------
  // 상영 회차는 더숲이 쓰는 예매처(디트릭스)의 공개 시간표를 화면에서 바로 읽는다(누구나 읽을 수 있게 열려 있음).
  // 시간표는 매주 화요일에 바뀌고 2주쯤 앞까지만 나온다. 지난 날짜는 예매처가 주지 않는다.
  // 영화 정보·예고편은 data/films.json(청춘극장과 같이 씀)에서 제목으로 찾는다.
  const DEOSUP = {
    api: "https://www.dtryx.com/cinema/showseq_list.do",
    cgid: "FE8EF4D2-F22D-4802-A39A-D58F23A29C1E", brand: "indieart", cinema: "000065",
    days: 21,
    name: "더숲아트시네마",
    site: "https://deosup.com/timetable",
    book: "https://www.dtryx.com/cinema/main.do?cgid=FE8EF4D2-F22D-4802-A39A-D58F23A29C1E&BrandCd=indieart&CinemaCd=000065",
  };
  function deosupBookUrl(s) {
    if (!s.code) return DEOSUP.book;
    const q = new URLSearchParams({ cgid: DEOSUP.cgid, CinemaCd: DEOSUP.cinema, MovieCd: s.code, PlaySDT: s.date });
    return "https://www.dtryx.com/reserve/movie.do?" + q.toString();
  }
  async function deosupDay(date) {
    const q = new URLSearchParams({ cgid: DEOSUP.cgid, BrandCd: DEOSUP.brand, CinemaCd: DEOSUP.cinema, PlaySDT: date });
    try {
      const r = await fetch(DEOSUP.api + "?" + q.toString(), { credentials: "omit" });
      if (!r.ok) return null;
      const j = await r.json();
      return ((j && j.Showseqlist) || []).map((s) => ({
        date, time: s.StartTime, end: s.EndTime, screen: s.ScreenNm || s.ScreenNmNat || "",
        film: (s.MovieNm || s.MovieNmNat || "").trim(), code: s.MovieCd, rating: s.RatingNm,
        runtime: Number(s.RunningTime) || null, note: deosupNote(s.ScreeningInfo),
        seats: Number(s.RemainSeatCnt), total: Number(s.TotalSeatCnt),
      })).filter((s) => s.film && /^\d{2}:\d{2}$/.test(s.time || ""));
    } catch (e) {
      return null;
    }
  }
  // "2D-#GV(자막)" → "GV · 자막"
  function deosupNote(info) {
    const t = String(info || "").replace(/^2D-?/, "");
    const parts = [];
    const m = t.match(/^([^(]*)\(([^)]*)\)/);
    const head = (m ? m[1] : t).replace(/#/g, "").trim();
    if (head) parts.push(head === "planfestival" ? "기획전" : head);
    if (m && m[2]) parts.push(m[2]);
    return parts.join(" · ");
  }
  async function loadDeosup() {
    const CACHE = "munhwa-deosup-v1";
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE) || "null");
      if (c && c.today === TODAY && Date.now() - c.at < 10 * 60 * 1000) return c.shows;
    } catch (e) { /* 저장 공간이 막혀도 새로 받는다 */ }
    const dates = Array.from({ length: DEOSUP.days }, (_, i) => addDays(TODAY, i));
    const days = await Promise.all(dates.map(deosupDay));
    if (days.every((d) => d === null)) throw new Error("더숲 시간표를 받지 못했어요");
    const shows = days.flat().filter(Boolean)
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.screen.localeCompare(b.screen));
    try { sessionStorage.setItem(CACHE, JSON.stringify({ today: TODAY, at: Date.now(), shows })); } catch (e) { /* 무시 */ }
    return shows;
  }

  function deosupFilmItem(title) {
    return { key: filmKey(title), kind: "영화", verb: "봤어요", title, place: DEOSUP.name, max: TODAY, defaultDate: TODAY };
  }
  const deosupFilmId = (title) => "f-" + encodeURIComponent(title).replace(/%/g, "");

  const isPastShow = (s) => s.date === TODAY && s.time <= nowHHMM();
  function deosupShowRow(s, filmHref) {
    const past = isPastShow(s);
    return el("li", { class: "ds-show" + (past ? " past" : "") },
      el("span", { class: "ds-time" }, fmtTime(s.time)),
      el("span", { class: "ds-main" },
        el("a", { class: "ds-film", href: filmHref + "#" + deosupFilmId(s.film) }, s.film),
        el("span", { class: "ds-sub" }, [s.screen, s.note, s.end ? fmtTime(s.end).replace(/^오[전후] /, "") + " 끝" : null].filter(Boolean).join(" · "),
          !past && Number.isFinite(s.seats) && s.seats <= 10 ? el("span", { class: "ds-seats" }, " · 남은 자리 " + s.seats + "석") : null)),
      past ? el("span", { class: "ds-left" }, "시작함") :
        el("a", { class: "ds-book", href: deosupBookUrl(s), target: "_blank", rel: "noopener", "aria-label": fmtTime(s.time) + " " + s.film + " 예매하기" }, "예매"));
  }

  // 홈: 오늘 아직 시작하지 않은 상영(없으면 다음 상영일)
  async function renderHomeDeosup() {
    const shows = await loadDeosup();
    let list = shows.filter((s) => s.date === TODAY && !isPastShow(s));
    let day = TODAY;
    if (!list.length) {
      const next = shows.find((s) => s.date > TODAY);
      if (next) { day = next.date; list = shows.filter((s) => s.date === day); }
    }
    $("home-ds-title").textContent = day === TODAY ? "오늘 더숲아트시네마" : fmtDate(day) + " 더숲아트시네마";
    if (!list.length) {
      fill($("home-deosup"), el("p", { class: "empty" }, "지금 나와 있는 상영 시간표가 없어요."));
      return;
    }
    const MAX = 6;
    fill($("home-deosup"), el("div", { class: "card ds-day" },
      day !== TODAY ? el("p", { class: "ds-note" }, "오늘 남은 상영은 없어요. 다음 상영일 시간표예요.") : null,
      el("ul", { class: "ds-shows" }, list.slice(0, MAX).map((s) => deosupShowRow(s, "deosup.html"))),
      list.length > MAX ? el("a", { class: "ds-more", href: "deosup.html" }, "상영 " + (list.length - MAX) + "회 더 보기 ›") : null));
  }

  function renderDeosupPage(films, shows) {
    const months = [...new Set(shows.map((s) => s.date.slice(0, 7)))];
    if (!shows.length) {
      fill($("ds-days"), null);
      fill($("ds-films"), el("p", { class: "empty" }, "지금 나와 있는 상영 시간표가 없어요. ",
        el("a", { href: DEOSUP.site, target: "_blank", rel: "noopener" }, "더숲 누리집에서 보기")));
      return;
    }
    let month = months[0];
    let day = shows[0].date;

    function draw() {
      fill($("month-tabs"), months.length > 1 ? months.map((m) =>
        el("button", { class: "tab", role: "tab", type: "button", "aria-selected": String(m === month),
          onclick: () => { month = m; day = shows.find((s) => s.date.startsWith(m)).date; draw(); } }, monthLabel(m))) : null);

      const inMonth = shows.filter((s) => s.date.startsWith(month));
      const dayList = [...new Set(inMonth.map((s) => s.date))];
      if (!dayList.includes(day)) day = dayList[0];

      // 날짜 고르기
      const today = shows.filter((s) => s.date === day);
      fill($("ds-days"),
        el("div", { class: "day-strip", role: "tablist", "aria-label": "날짜 고르기" }, dayList.map((d) =>
          el("button", { type: "button", role: "tab", class: "day-btn" + ([0, 6].includes(parseDate(d).getDay()) ? " weekend" : ""),
            "aria-selected": String(d === day), onclick: () => { day = d; draw(); } },
            el("span", { class: "day-wd" }, d === TODAY ? "오늘" : wd(d)), el("span", { class: "day-num" }, dayOf(d))))),
        el("section", { class: "card ds-day", "aria-label": fmtDate(day) + " 상영" },
          el("h2", {}, fmtDate(day) + " 상영 ", el("span", { class: "count-text" }, today.length + "회")),
          el("ul", { class: "ds-shows" }, today.map((s) => deosupShowRow(s, "")))));

      // 이 달 상영 영화
      const titles = [...new Set(inMonth.map((s) => s.film))];
      titles.sort((a, b) => a.localeCompare(b, "ko"));
      fill($("ds-films"),
        el("h2", { class: "ds-films-title" }, monthLabel(month) + " 상영 영화 ", el("span", { class: "count-text" }, titles.length + "편")),
        el("ul", { class: "rows card ds-film-list" }, titles.map((t) => {
          const mine = inMonth.filter((s) => s.film === t);
          const dates = [...new Set(mine.map((s) => s.date))];
          const extra = [mine[0].runtime ? mine[0].runtime + "분" : null, mine[0].rating].filter(Boolean).join(" · ");
          let li;
          li = el("li", { class: "row", id: deosupFilmId(t) },
            filmThumb(films, t, () => li, { interactive: true }),
            el("div", {},
              el("div", { class: "title" }, t),
              el("div", { class: "meta" }, [filmMeta(films, t), extra].filter(Boolean).join(" · ")),
              el("div", { class: "when" }, fmtDates(dates)),
              filmMore(films, t),
              el("div", { class: "mark-slot" }, markButton(deosupFilmItem(t)))));
          return li;
        })));
    }
    draw();
    // 홈에서 영화를 누르고 왔으면(deosup.html#f-...) 그 영화 소개로 내려간다.
    const want = decodeURIComponent(location.hash.slice(1));
    if (want.startsWith("f-")) {
      const show = shows.find((s) => deosupFilmId(s.film) === want);
      if (show && !show.date.startsWith(month)) { month = show.date.slice(0, 7); day = show.date; draw(); }
      const node = document.getElementById(want);
      if (node) {
        node.classList.add("flash");
        requestAnimationFrame(() => node.scrollIntoView({ block: "start" }));
        setTimeout(() => node.classList.remove("flash"), 2600);
      }
    }
  }
  function nowHHMM() {
    const d = new Date(Date.now() + 9 * 3600 * 1000);
    return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes());
  }

  // ---------- 시작 ----------
  setupChrome();
  const page = document.body.dataset.page;
  if (page === "cheongchun") {
    loadCheongchun().then(renderCheongchunPage).catch((err) => showError($("venues"), err));
  } else if (page === "weekend") {
    loadWeekendIndex().then(renderWeekendPage).catch((err) => showError($("events"), err));
  } else if (page === "seoul") {
    renderSeoulPage().catch((err) => showError($("seoul-events"), err));
  } else if (page === "deosup") {
    Promise.all([getJSON("data/films.json"), loadDeosup()])
      .then(([f, shows]) => renderDeosupPage(f.films || {}, shows))
      .catch((err) => { fill($("ds-days"), null); showError($("ds-films"), err); });
  } else if (page === "records") {
    renderRecordsPage();
  } else if (page === "outing") {
    renderOutingPage().catch((err) => showError($("places"), err));
  } else if (page === "home") {
    Promise.allSettled([
      loadCheongchun().then(renderHomeCheongchun).catch((err) => { showError($("home-cheongchun"), err); throw err; }),
      renderHomeWeekend().catch((err) => { showError($("home-weekend"), err); throw err; }),
      renderHomeSeoul().catch((err) => { showError($("home-seoul"), err); throw err; }),
      renderHomeDeosup().catch((err) => { showError($("home-deosup"), err); return null; }),
    ]).then(([cc, wk, se]) => {
      const a = cc.status === "fulfilled" && checkedDay(cc.value.index.cheongchun.updated);
      const b = wk.status === "fulfilled" && checkedDay(wk.value.weekend.updated);
      const c = se.status === "fulfilled" && checkedDay(se.value.updated);
      $("checked").textContent = [a && "청춘극장 " + a, b && "주말 행사 " + b, c && "서울 행사 " + c].filter(Boolean).join(", ") + (a || b || c ? "에 확인한 정보예요." : "");
    });
  }
})();
