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

  function screeningRow(s, films, past, timeText, v) {
    let li;
    if (s.closed) {
      return el("li", { class: "row closed" + (past ? " past" : "") },
        el("div", { class: "thumb blank", "aria-hidden": "true" }, "휴관"),
        el("div", {}, el("div", { class: "when" }, fmtDates(s.dates)), el("div", { class: "title" }, s.note || "휴관")));
    }
    li = el("li", { class: "row" + (past ? " past" : "") },
      filmThumb(films, s.film, () => li, { interactive: true }),
      el("div", {},
        el("div", { class: "title" }, s.film),
        el("div", { class: "meta" }, filmMeta(films, s.film)),
        el("div", { class: "when" }, fmtDates(s.dates) + (timeText ? " " + timeText : "")),
        filmMore(films, s.film),
        !past && v ? calPanel(v, s.film, s.dates, s.time || v.time) : null));
    return li;
  }

  // 상영관마다 그 달 상영을 나눈다: 지난 것 / 다음 하나 / 나머지
  function splitScreenings(items) {
    const past = items.filter((s) => s.dates.every((d) => d < TODAY));
    const coming = items.filter((s) => !past.includes(s));
    const next = coming.find((s) => !s.closed);
    return { past, coming, next, rest: coming.filter((s) => s !== next) };
  }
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
      feature = el("div", { class: "feature" + (next === soonest ? " soonest" : "") },
        el("p", { class: "feature-label" }, next === soonest ? "가장 가까운 상영" : "이곳 다음 상영"),
        media,
        el("p", { class: "feature-title" }, next.film),
        el("p", { class: "feature-meta" }, filmMeta(films, next.film)),
        el("p", { class: "feature-when" }, fmtDates(dates) + " " + timeText),
        filmMore(films, next.film),
        calPanel(v, next.film, next.dates, next.time || v.time));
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
          el("ul", { class: "rows" }, past.map((s) => screeningRow(s, films, true, timeText)))) : null,
        v.lat != null ? [el("h3", { class: "place-h" }, "약도"), mapBox(v, v.name)] : null));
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
  }

  function upcomingScreenings(data, limit) {
    const list = [];
    for (const file of data.monthFiles) {
      for (const s of file.screenings) {
        if (s.closed) continue;
        for (const d of s.dates) if (d >= TODAY) list.push({ date: d, screening: s });
      }
    }
    list.sort((a, b) => a.date.localeCompare(b.date) || (a.screening.time || "").localeCompare(b.screening.time || ""));
    return list.slice(0, limit);
  }

  function renderHomeCheongchun(data) {
    const venueById = Object.fromEntries(data.venues.map((v) => [v.id, v]));
    const items = upcomingScreenings(data, 3);
    if (!items.length) {
      fill($("home-cheongchun"), cheongchunStale(data.months), el("p", { class: "empty" }, "다가오는 상영 정보가 아직 없어요."));
      return data;
    }
    fill($("home-cheongchun"), cheongchunStale(data.months), el("a", { class: "card-link", href: "cheongchun.html", "aria-label": "청춘극장 상영표 전체 보기" },
      el("div", { class: "card home-list" }, el("ul", { class: "rows" }, items.map(({ date, screening: s }) => {
        const v = venueById[s.venue] || { name: s.venue };
        return el("li", { class: "row" },
          filmThumb(data.films, s.film, null, { interactive: false }),
          el("div", {},
            el("div", { class: "title" }, s.film),
            el("div", { class: "meta" }, ["영화", filmMeta(data.films, s.film)].filter(Boolean).join(" · ")),
            el("div", { class: "when" }, fmtDate(date) + " " + fmtTime(s.time || v.time)),
            el("div", { class: "meta venue-line" }, v.short ? el("span", { class: "venue-tag" }, v.short) : null, v.name)));
      })))));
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

  function eventCard(e) {
    const card = el("article", { class: "card event" },
      el("div", { class: "chips" },
        el("span", { class: "chip" }, e.category === "도서관" && e.kind ? "도서관 · " + e.kind : e.category),
        e.lastWeekend && el("span", { class: "chip last" }, "이번 주말이 마지막"),
        e.caution && el("span", { class: "chip warn" }, e.caution)),
      el("h3", {}, e.name),
      (e.gu || e.place) && el("p", { class: "line" }, [e.gu, e.place].filter(Boolean).join(" · ")),
      (e.period || e.time) && el("p", { class: "line" }, [e.period, fmtTime(e.time)].filter(Boolean).join(" · ")),
      e.reservation && !NO_INFO.test(e.reservation.trim()) && el("p", { class: "line" }, el("strong", {}, "예약 "), e.reservation),
      e.url && el("span", { class: "chev", "aria-hidden": "true" }, "›"));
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
        return el("section", { class: "zone" }, el("h2", {}, z.label), el("div", { class: "grid three" }, list.map(eventCard)));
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
    fill($("home-weekend"), weekendStale(weekends), picks.length ? el("div", { class: "grid" }, picks.map(eventCard))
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
            left <= 7 ? el("span", { class: "chip last" }, left <= 0 ? "오늘 끝나요" : fmtDay(e.end) + "까지") : null),
          el("h3", {}, e.name),
          el("p", { class: "line" }, e.gu + " · " + e.place),
          el("p", { class: "line" }, fmtDay(e.start) + " – " + fmtDay(e.end)),
          el("span", { class: "chev", "aria-hidden": "true" }, "›")));
    })) : el("p", { class: "empty" }, "지금 열리는 서울 행사가 없어요."));
    return data;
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
  } else if (page === "outing") {
    renderOutingPage().catch((err) => showError($("places"), err));
  } else if (page === "home") {
    Promise.allSettled([
      loadCheongchun().then(renderHomeCheongchun).catch((err) => { showError($("home-cheongchun"), err); throw err; }),
      renderHomeWeekend().catch((err) => { showError($("home-weekend"), err); throw err; }),
      renderHomeSeoul().catch((err) => { showError($("home-seoul"), err); throw err; }),
    ]).then(([cc, wk, se]) => {
      const a = cc.status === "fulfilled" && checkedDay(cc.value.index.cheongchun.updated);
      const b = wk.status === "fulfilled" && checkedDay(wk.value.weekend.updated);
      const c = se.status === "fulfilled" && checkedDay(se.value.updated);
      $("checked").textContent = [a && "청춘극장 " + a, b && "주말 행사 " + b, c && "서울 행사 " + c].filter(Boolean).join(", ") + (a || b || c ? "에 확인한 정보예요." : "");
    });
  }
})();
