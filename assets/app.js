/* 우리 동네 문화생활 — data/ 아래 JSON 파일을 읽어 화면을 그립니다.
 * 화면 코드는 데이터를 바꿀 때 건드릴 필요가 없습니다. 형식은 CLAUDE.md 참고. */
(function () {
  "use strict";

  const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
  const CATEGORIES = ["공연", "전시", "도서관"];
  const ZONES = [
    { id: "nowon", label: "노원구" },
    { id: "near", label: "인근 (도봉·강북·중랑·성북·의정부)" },
    { id: "seoul", label: "그 외 서울" },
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
    target.replaceChildren(...nodes.flat(Infinity));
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
  function md(iso) {
    const d = parseDate(iso);
    return (d.getUTCMonth() + 1) + "/" + d.getUTCDate();
  }
  function wd(iso) {
    return WEEKDAYS[parseDate(iso).getUTCDay()];
  }
  function addDays(iso, n) {
    const d = parseDate(iso);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function monthLabel(ym) {
    return Number(ym.split("-")[1]) + "월";
  }
  function updatedText(value) {
    return value ? "마지막 업데이트: " + value : "아직 데이터가 없습니다";
  }
  function showError(target, err) {
    fill(target, el("p", { class: "error" }, "데이터를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요. (" + err.message + ")"));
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

  // 영화 그림: 공식 예고편이 있으면 그 미리보기 그림(누르면 그 자리에서 재생), 없으면 색을 입힌 제목 카드.
  // 포스터는 저작권 때문에 쓰지 않는다.
  function titleCard(title) {
    let h = 0;
    for (const ch of title || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return el("div", { class: "thumb card-" + (h % 6), "aria-hidden": "true" }, el("span", {}, title || "🎬"));
  }

  function thumbImage(id, title) {
    const img = el("img", { src: "https://i.ytimg.com/vi/" + encodeURIComponent(id) + "/mqdefault.jpg", alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
    img.addEventListener("error", () => img.closest(".thumb").replaceWith(titleCard(title)));
    return img;
  }

  // interactive=false: 홈 화면처럼 링크 안에 들어가는 경우(그림만)
  function filmThumb(films, title, rowRef, interactive) {
    const f = title && films[title];
    const id = f && f.trailer;
    if (!id) return titleCard(title);
    if (!interactive) return el("span", { class: "thumb", "aria-hidden": "true" }, thumbImage(id, title), el("span", { class: "play" }, "▶"));
    const btn = el("button", { class: "thumb", type: "button", "aria-expanded": "false", "aria-label": title + " 예고편 보기" },
      thumbImage(id, title), el("span", { class: "play" }, "▶"));
    btn.addEventListener("click", () => {
      const row = rowRef();
      const open = row.querySelector(".trailer");
      if (open) {
        open.remove();
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-label", title + " 예고편 보기");
        return;
      }
      row.append(el("div", { class: "trailer" },
        el("iframe", {
          src: "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?autoplay=1&rel=0",
          title: title + " 예고편", allow: "autoplay; encrypted-media; picture-in-picture; fullscreen",
          allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin",
        }),
        el("p", { class: "trailer-note" },
          f.trailerChannel ? "영상: " + f.trailerChannel + " 공식 채널 · " : "",
          el("a", { href: "https://www.youtube.com/watch?v=" + encodeURIComponent(id), target: "_blank", rel: "noopener" }, "YouTube에서 보기"),
          " · ",
          el("button", { type: "button", class: "linklike", onclick: () => btn.click() }, "닫기"))));
      btn.setAttribute("aria-expanded", "true");
      btn.setAttribute("aria-label", title + " 예고편 닫기");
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

  function renderCheongchunPage(data) {
    const { index, venues, films, months, monthFiles } = data;
    $("cc-updated").textContent = updatedText(index.cheongchun.updated);
    $("cc-notice").textContent = data.notice || "";

    if (!months.length) {
      fill($("venues"), el("p", { class: "empty" }, "아직 상영표가 없습니다."));
      return;
    }

    const thisMonth = TODAY.slice(0, 7);
    let current = months.includes(thisMonth) ? thisMonth : (months.find((m) => m > thisMonth) || months[months.length - 1]);

    function draw() {
      const tabs = months.map((m) =>
        el("button", {
          class: "tab", role: "tab", type: "button",
          "aria-selected": String(m === current),
          onclick: () => { current = m; draw(); },
        }, monthLabel(m))
      );
      fill($("month-tabs"), tabs);

      const file = monthFiles[months.indexOf(current)];
      const cards = venues.map((v) => {
        const items = file.screenings
          .filter((s) => s.venue === v.id)
          .sort((a, b) => a.dates[0].localeCompare(b.dates[0]));
        let nextMarked = false;
        const rows = items.map((s) => {
          const past = s.dates.every((d) => d < TODAY);
          const isNext = !past && !s.closed && !nextMarked;
          if (isNext) nextMarked = true;
          const dateCell = el("div", { class: "date" },
            s.dates.map((d, i) => el(i === 0 ? "span" : "small", {}, md(d) + " " + wd(d))));
          let li;
          const body = s.closed
            ? el("div", {}, el("div", { class: "title" }, s.note || "휴관"))
            : el("div", {},
                el("div", { class: "title" }, s.film),
                el("div", { class: "meta" }, filmMeta(films, s.film)),
                films[s.film] && films[s.film].trailer ? el("div", { class: "hint" }, "그림을 누르면 예고편이 나와요") : null);
          const cls = ["row", s.closed && "closed", past && "past", isNext && "next"].filter(Boolean).join(" ");
          li = el("li", { class: cls }, dateCell, s.closed ? el("div", { class: "thumb blank", "aria-hidden": "true" }, "—") : filmThumb(films, s.film, () => li, true), body);
          return li;
        });
        const sub = [v.place, v.seats ? v.seats + "석" : null, v.days + " " + v.time].filter(Boolean).join(" · ");
        return el("article", { class: "card" },
          el("h3", {}, v.name),
          el("p", { class: "sub" }, sub),
          rows.length ? el("ul", { class: "rows" }, rows) : el("p", { class: "empty" }, "이 달 상영 정보가 없습니다."));
      });
      fill($("venues"), cards);

      const src = $("cc-source");
      if (file.source) fill(src, "출처: ", el("a", { href: file.source, target: "_blank", rel: "noopener" }, "노원구청 공지"));
      else fill(src);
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
    $("cc-updated").textContent = updatedText(data.index.cheongchun.updated);
    const venueById = Object.fromEntries(data.venues.map((v) => [v.id, v]));
    const items = upcomingScreenings(data, 3);
    if (!items.length) {
      fill($("home-cheongchun"), el("p", { class: "empty" }, "다가오는 상영 정보가 아직 없습니다."));
      return;
    }
    fill($("home-cheongchun"), el("div", { class: "grid three" }, items.map(({ date, screening: s }) => {
      const v = venueById[s.venue] || { name: s.venue, place: "" };
      return el("a", { class: "card-link", href: "cheongchun.html" },
        el("article", { class: "card" },
          el("div", { class: "row" },
            el("div", { class: "date" }, md(date) + " " + wd(date), el("small", {}, s.time || v.time)),
            filmThumb(data.films, s.film, null, false),
            el("div", {},
              el("div", { class: "title" }, s.film),
              el("div", { class: "meta" }, v.name)))));
    })));
  }

  // ---------- 주말 무료 행사 ----------
  async function loadWeekendIndex() {
    const index = await getJSON("data/index.json");
    const weekends = [...(index.weekend.weekends || [])].sort();
    return { index, weekends };
  }

  function weekendRange(file) {
    const sat = file.weekend;
    const sun = addDays(sat, 1);
    return md(sat) + " " + wd(sat) + " – " + md(sun) + " " + wd(sun);
  }

  // 도서관 행사는 도서관 탭에 더해, 종류(kind)가 공연·감상·강연이면 공연 탭에, 전시면 전시 탭에도 보인다.
  const KIND_TAB = { 공연: "공연", 감상: "공연", 강연: "공연", 전시: "전시" };
  function inTab(e, tab) {
    return e.category === tab || (e.category === "도서관" && KIND_TAB[e.kind] === tab);
  }

  function eventCard(e) {
    const badges = el("div", { class: "badges" },
      el("span", { class: "badge" }, e.category === "도서관" && e.kind ? "도서관 · " + e.kind : e.category),
      e.gu && el("span", { class: "badge" }, e.gu),
      e.lastWeekend && el("span", { class: "badge last" }, "이번 주말이 마지막"),
      e.caution && el("span", { class: "badge warn" }, e.caution));
    const rows = [
      ["장소", e.place],
      ["날짜", e.period],
      ["시간", e.time],
      ["예약", e.reservation],
    ].filter(([, v]) => v);
    return el("article", { class: "card event" },
      el("h3", {}, e.name),
      badges,
      el("dl", {}, rows.map(([k, v]) => [el("dt", {}, k), el("dd", {}, v)])),
      e.url && el("a", { class: "more", href: e.url, target: "_blank", rel: "noopener" }, "자세히 보기 →"));
  }

  function renderWeekendPage(state) {
    const { index, weekends } = state;
    $("wk-updated").textContent = updatedText(index.weekend.updated);
    if (!weekends.length) {
      fill($("events"), el("p", { class: "empty" }, "아직 주말 행사 정보가 없습니다. 매주 월요일 오전에 새로 채워집니다."));
      return;
    }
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

      const last = file.events.filter((e) => e.lastWeekend);
      fill($("wk-last"), last.length
        ? el("div", { class: "card" },
            el("h3", {}, "이번 주말이 마지막"),
            el("ul", { class: "lastlist" }, last.map((e) => el("li", {}, e.name + (e.gu ? " (" + e.gu + ")" : "")))))
        : []);

      fill($("cat-tabs"), CATEGORIES.map((c) => {
        const n = file.events.filter((e) => inTab(e, c)).length;
        return el("button", {
          class: "tab", role: "tab", type: "button",
          "aria-selected": String(c === category),
          onclick: () => { category = c; show(); },
        }, c + " " + n);
      }));

      const inCat = file.events.filter((e) => inTab(e, category));
      const sections = ZONES.map((z) => {
        const list = inCat.filter((e) => e.zone === z.id);
        if (!list.length) return null;
        return [el("h2", {}, z.label), el("div", { class: "grid three" }, list.map(eventCard))];
      }).filter(Boolean);
      fill($("events"), sections.length ? sections : el("p", { class: "empty" }, "이 분류에는 이번 주말 행사가 없습니다."));

      if (weekends.length > 1) {
        const select = el("select", { id: "wk-select", onchange: (ev) => { current = ev.target.value; show(); } },
          [...weekends].reverse().map((w) =>
            el("option", { value: w, selected: w === current }, md(w) + " " + wd(w) + " 주말")));
        fill($("wk-picker"), el("label", { for: "wk-select" }, "지난 주말 보기"), select);
      }
    }
    show();
  }

  async function renderHomeWeekend() {
    const { index, weekends } = await loadWeekendIndex();
    $("wk-updated").textContent = updatedText(index.weekend.updated);
    if (!weekends.length) {
      fill($("home-weekend"), el("p", { class: "empty" }, "아직 주말 행사 정보가 없습니다."));
      return;
    }
    const file = await getJSON("data/weekend/" + weekends[weekends.length - 1] + ".json");
    const zoneRank = { nowon: 0, near: 1, seoul: 2 };
    const picks = file.events
      .filter((e) => e.lastWeekend || e.zone === "nowon")
      .sort((a, b) => (b.lastWeekend - a.lastWeekend) || (zoneRank[a.zone] - zoneRank[b.zone]))
      .slice(0, 6);
    fill($("home-weekend"),
      el("p", { class: "updated" }, weekendRange(file)),
      picks.length ? el("div", { class: "grid three" }, picks.map(eventCard))
                   : el("p", { class: "empty" }, "노원구 행사나 마지막 주말 행사는 없습니다. 전체 목록을 확인해 보세요."));
  }

  // ---------- 시작 ----------
  const page = document.body.dataset.page;
  if (page === "cheongchun") {
    loadCheongchun().then(renderCheongchunPage).catch((err) => showError($("venues"), err));
  } else if (page === "weekend") {
    loadWeekendIndex().then(renderWeekendPage).catch((err) => showError($("events"), err));
  } else if (page === "home") {
    loadCheongchun().then(renderHomeCheongchun).catch((err) => showError($("home-cheongchun"), err));
    renderHomeWeekend().catch((err) => showError($("home-weekend"), err));
  }
})();
