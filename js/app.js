(function () {
  const CHECKLIST_FIELDS = [
    { key: "claim", label: "Claim" },
    { key: "coverage", label: "Coverage of the known inscriptions" },
    { key: "sign_values", label: "Sign values" },
    { key: "language", label: "Proposed language" },
    { key: "method", label: "Reproducible method" }
  ];

  const LANDMARK_LABEL = {
    egyptian: "Egyptian",
    akkadian: "Akkadian",
    "linear-b": "Linear B",
    maya: "Maya",
    ugaritic: "Ugaritic",
    "linear-elamite-claim": "Elamite claim"
  };
  const AXIS_START = 1750;

  const state = {
    texts: [],
    history: null,
    snapshot: [],
    attempts: [],
    refreshNote: "",
    textId: null,
    includeCiphers: false,
    tableOpen: false
  };

  const $ = (sel) => document.querySelector(sel);
  const app = () => $("#app");

  function config() {
    return window.LTD_CONFIG || { githubRepo: "" };
  }

  function repo() {
    return (config().githubRepo || "").trim();
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function chip(text) {
    const status = String(text.status || "");
    const extra = /^[a-z-]+$/.test(status) ? ` ${status}` : "";
    return `<span class="chip${extra}">${escapeHtml(text.status_label)}</span>`;
  }

  function parseRoute() {
    const raw = (location.hash || "#/").replace(/^#/, "");
    const q = raw.indexOf("?");
    const path = q === -1 ? raw : raw.slice(0, q);
    const query = q === -1 ? "" : raw.slice(q + 1);
    const parts = path.split("/").filter(Boolean);
    const params = new URLSearchParams(query);
    return {
      page: parts[0] || "",
      rest: parts.slice(1),
      status: params.get("status") || ""
    };
  }

  function externalLink(url, label) {
    const href = String(url || "");
    const text = escapeHtml(label || href);
    if (!/^https?:\/\//i.test(href)) return text;
    return `<a href="${escapeHtml(href)}" rel="noopener noreferrer">${text}</a>`;
  }

  function catalogCounts(texts) {
    const counts = { undeciphered: 0, partial: 0, debated: 0 };
    texts.forEach((t) => {
      if (Object.prototype.hasOwnProperty.call(counts, t.status)) counts[t.status] += 1;
    });
    return {
      undeciphered: counts.undeciphered,
      partial: counts.partial,
      debated: counts.debated,
      unread: counts.undeciphered + counts.partial,
      total: texts.length
    };
  }

  function historyStats(records) {
    const list = records || [];
    const accepted = list.filter((h) => h.status === "accepted" && h.kind !== "cipher");
    const partial = list.filter((h) => h.status === "partial");
    const disputed = list.filter((h) => h.status === "disputed");
    const ciphers = list.filter((h) => h.kind === "cipher" && h.status === "accepted");
    const since = accepted.length ? Math.min.apply(null, accepted.map((h) => h.year_start)) : null;
    const recent = list.filter((h) => h.kind !== "cipher" && h.year_start >= 2000 && (h.status === "partial" || h.status === "disputed"));
    return {
      accepted,
      partial,
      disputed,
      ciphers,
      since,
      recentStart: recent.length ? Math.min.apply(null, recent.map((h) => h.year_start)) : null,
      recentEnd: recent.length ? Math.max.apply(null, recent.map((h) => h.year_end || h.year_start)) : null
    };
  }

  function visibleHistory() {
    const all = state.history || [];
    return all.filter((h) => state.includeCiphers || h.kind !== "cipher");
  }

  function yearSpan(start, end) {
    if (start == null) return "";
    if (end == null || start === end) return String(start);
    return start + "\u2013" + end;
  }

  function scrollPage(id) {
    const go = () => {
      const el = id ? document.getElementById(id) : null;
      if (!el) {
        window.scrollTo(0, 0);
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY - 12;
      window.scrollTo(0, Math.max(0, top));
    };
    requestAnimationFrame(go);
    setTimeout(go, 60);
  }

  function setNav(routeInfo) {
    document.querySelectorAll(".site-nav a").forEach((a) => {
      const key = a.getAttribute("data-nav");
      const on = (key === "history" && routeInfo.page === "history") || (key === "catalog" && routeInfo.page !== "history");
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function findText(id) {
    return state.texts.find((t) => t.id === id);
  }

  function attemptsFor(id) {
    return state.attempts.filter((a) => a.text_id === id);
  }

  function isComplete(checklist) {
    if (!checklist) return false;
    return CHECKLIST_FIELDS.every((f) => String(checklist[f.key] || "").trim());
  }

  function kindLabel(a) {
    if (a.candidate || (a.kind === "attempt" && isComplete(a.checklist))) return "Candidate";
    if (a.kind === "dead-end") return "Dead end";
    if (a.kind === "working") return "Working on this";
    if (a.kind === "note") return "Note";
    return "Attempt";
  }

  function legendLink(status, count, phrase, current) {
    const active = current === status ? " is-active" : "";
    const aria = current === status ? ` aria-current="true"` : "";
    return `<a class="legend-link${active}"${aria} href="#/?status=${status}"><span class="swatch ${status}" aria-hidden="true"></span>${count} ${phrase}</a>`;
  }

  function renderStatusBar(counts) {
    const parts = [
      ["undeciphered", counts.undeciphered],
      ["partial", counts.partial],
      ["debated", counts.debated]
    ];
    const barWidth = 1000;
    const barTotal = counts.total || 1;
    let barX = 0;
    const visibleParts = parts.filter((pair) => pair[1] > 0);
    const rects = visibleParts.map(([key, n], i) => {
      const width = i === visibleParts.length - 1 ? barWidth - barX : Math.round((n / barTotal) * barWidth);
      const fill = key === "debated" ? ` fill="url(#debated-hatch)"` : "";
      const rect = `<rect class="seg ${key}" data-n="${n}" x="${barX}" y="0" width="${width}" height="14"${fill}><title>${n} ${key}</title></rect>`;
      barX += width;
      return rect;
    }).join("");
    const label = `${counts.unread} unread: ${counts.undeciphered} undeciphered, ${counts.partial} partial; ${counts.debated} debated`;
    return `
      <svg class="status-bar" data-total="${counts.total}" viewBox="0 0 1000 14" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(label)}">
        <defs>
          <pattern id="debated-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect class="hatch-bg" width="6" height="6"></rect>
            <line class="hatch-line" x1="0" y1="0" x2="0" y2="6" stroke="#5c534a" stroke-width="1.4"></line>
          </pattern>
          <clipPath id="bar-clip"><rect class="bar-clip-rect" width="1000" height="14" rx="7"></rect></clipPath>
        </defs>
        <g clip-path="url(#bar-clip)">${rects}</g>
        <rect class="bar-frame" x="0.5" y="0.5" width="999" height="13" rx="6.5"></rect>
      </svg>`;
  }

  function fitStatusBar() {
    const svg = $(".status-bar");
    if (!svg) return;
    const w = Math.max(1, Math.round(svg.clientWidth));
    svg.setAttribute("viewBox", `0 0 ${w} 14`);
    const total = Number(svg.getAttribute("data-total")) || 1;
    const rects = Array.from(svg.querySelectorAll(".seg"));
    let x = 0;
    rects.forEach((rect, i) => {
      const n = Number(rect.getAttribute("data-n")) || 0;
      const width = i === rects.length - 1 ? Math.max(0, w - x) : Math.round((n / total) * w);
      rect.setAttribute("x", String(x));
      rect.setAttribute("width", String(width));
      x += width;
    });
    const clip = svg.querySelector(".bar-clip-rect");
    if (clip) clip.setAttribute("width", String(w));
    const frame = svg.querySelector(".bar-frame");
    if (frame) {
      frame.setAttribute("x", "0.5");
      frame.setAttribute("y", "0.5");
      frame.setAttribute("width", String(Math.max(0, w - 1)));
      frame.setAttribute("height", "13");
    }
  }

  function dotTitle(rec) {
    const bits = [rec.name, rec.year_or_range, rec.decipherer].filter(Boolean);
    let title = bits.join(" \u2014 ");
    if (rec.kind === "cipher") title += " \u2014 historical cipher";
    else if (rec.status === "disputed") title += " \u2014 disputed claim, not accepted";
    else if (rec.status === "partial") title += " \u2014 partial";
    return title;
  }

  function dotHref(rec) {
    if (rec.catalog_id && findText(rec.catalog_id)) return "#/text/" + encodeURIComponent(rec.catalog_id);
    return "#/history/" + encodeURIComponent(rec.id);
  }

  function markSvg(rec) {
    if (rec.kind === "cipher") {
      return `<g class="dot cipher"><rect class="dot-shape" x="-3.2" y="-3.2" width="6.4" height="6.4" transform="rotate(45)" fill="currentColor"></rect></g>`;
    }
    if (rec.status === "partial") {
      return `<g class="dot partial"><circle class="dot-shape" r="4" fill="none" stroke="currentColor" stroke-width="1.25"></circle><path class="dot-shape" d="M0,-4 A4,4 0 0 0 0,4 Z" fill="currentColor"></path></g>`;
    }
    if (rec.status === "disputed") {
      return `<g class="dot disputed"><circle class="dot-shape" r="4" fill="none" stroke="currentColor" stroke-width="1.5"></circle></g>`;
    }
    return `<g class="dot accepted"><circle class="dot-shape" r="4" fill="currentColor"></circle></g>`;
  }

  function placeDots(records, xFor) {
    const rows = [];
    const placed = [];
    records.forEach((rec) => {
      const x = xFor(rec.year_start);
      let row = 0;
      for (;;) {
        const taken = rows[row] || [];
        if (taken.every((ox) => Math.abs(ox - x) >= 8)) {
          if (!rows[row]) rows[row] = [];
          rows[row].push(x);
          placed.push({ rec, x, row });
          break;
        }
        row += 1;
        if (row > 40) break;
      }
    });
    return { placed, rowCount: Math.max(1, rows.length) };
  }

  function layoutLabels(placed) {
    const items = placed
      .filter((p) => LANDMARK_LABEL[p.rec.id])
      .map((p) => ({
        text: LANDMARK_LABEL[p.rec.id],
        x: p.x,
        width: LANDMARK_LABEL[p.rec.id].length * 6.4
      }))
      .sort((a, b) => a.x - b.x);
    const groups = [];
    items.forEach((item) => {
      const last = groups[groups.length - 1];
      if (last && Math.abs(item.x - last.x) < 36) last.items.push(item);
      else groups.push({ x: item.x, items: [item] });
    });
    const labels = [];
    groups.forEach((group) => {
      const width = Math.max.apply(null, group.items.map((item) => item.width));
      let anchor = "middle";
      let x = group.x;
      if (x - width / 2 < 8) {
        anchor = "start";
        x = 8;
      } else if (x + width / 2 > 992) {
        anchor = "end";
        x = 992;
      }
      group.items.forEach((item, index) => {
        labels.push({
          text: item.text,
          x,
          anchor,
          line: group.items.length - 1 - index
        });
      });
    });
    return labels;
  }

  function renderTimeline() {
    const stats = historyStats(state.history);
    const records = visibleHistory().slice().sort((a, b) => a.year_start - b.year_start || String(a.name).localeCompare(String(b.name)));
    if (!records.length || stats.since == null) return "";
    const yearEnd = new Date().getFullYear();
    const W = 1000;
    const pad = 44;
    const span = Math.max(1, yearEnd - AXIS_START);
    const xFor = (year) => {
      const clamped = Math.min(yearEnd, Math.max(AXIS_START, year));
      return pad + ((clamped - AXIS_START) / span) * (W - 2 * pad);
    };
    const { placed, rowCount } = placeDots(records, xFor);
    const rowH = 10;
    const labelBand = 36;
    const axisGap = 16;
    const topDot = labelBand + 8;
    const axisY = topDot + (rowCount - 1) * rowH + axisGap;
    const H = axisY + 22;
    const yFor = (row) => axisY - axisGap - row * rowH;
    const ranges = [];
    const dots = [];
    placed.forEach((p) => {
      const y = yFor(p.row);
      const title = dotTitle(p.rec);
      if (p.rec.year_end > p.rec.year_start) {
        ranges.push(`<line class="range ${escapeHtml(p.rec.status)}" x1="${p.x.toFixed(1)}" y1="${y}" x2="${xFor(p.rec.year_end).toFixed(1)}" y2="${y}" pointer-events="none"></line>`);
      }
      dots.push(`<a href="${dotHref(p.rec)}" aria-label="${escapeHtml(title)}">
        <title>${escapeHtml(title)}</title>
        <g transform="translate(${p.x.toFixed(1)} ${y})">${markSvg(p.rec)}</g>
        <circle class="hit" cx="${p.x.toFixed(1)}" cy="${y}" r="8"></circle>
      </a>`);
    });
    const labels = layoutLabels(placed).map((label) => {
      const y = labelBand - 6 - label.line * 15;
      return `<text class="landmark" x="${label.x.toFixed(1)}" y="${y}" text-anchor="${label.anchor}">${escapeHtml(label.text)}</text>`;
    }).join("");
    const ticks = [];
    for (let year = AXIS_START; year <= yearEnd; year += 50) ticks.push(year);
    if (ticks[ticks.length - 1] !== yearEnd) ticks.push(yearEnd);
    const tickSvg = ticks.map((year) => {
      const x = xFor(year);
      const anchor = year === AXIS_START ? "start" : year === yearEnd ? "end" : "middle";
      return `<line class="tick-mark" x1="${x.toFixed(1)}" y1="${axisY}" x2="${x.toFixed(1)}" y2="${axisY + 5}"></line><text class="tick" x="${x.toFixed(1)}" y="${axisY + 18}" text-anchor="${anchor}">${year}</text>`;
    }).join("");
    const aria = `Timeline from ${AXIS_START} to ${yearEnd}. ${stats.accepted.length} accepted writing-system decipherments, ${stats.partial.length} partial, ${stats.disputed.length} disputed claims. Open circles are published claims not yet accepted.`;
    const checked = state.includeCiphers ? " checked" : "";
    const tableClass = state.tableOpen ? "table-wrap" : "table-wrap sr-only";
    const tableLabel = state.tableOpen ? "Hide table" : "Show as a table";
    return `
      <div class="panel-b">
        <p class="chart-kicker"><a href="#/history">Cracked so far</a>: <strong>${stats.accepted.length}</strong> writing systems since ${stats.since}</p>
        <svg class="timeline" viewBox="0 0 ${W} ${H}" role="group" aria-label="${escapeHtml(aria)}">
          <line class="axis" x1="${pad}" y1="${axisY}" x2="${W - pad}" y2="${axisY}"></line>
          ${tickSvg}
          ${ranges.join("")}
          ${dots.join("")}
          ${labels}
        </svg>
        <p class="key">
          <span><i class="mini accepted" aria-hidden="true"></i>Accepted</span>
          <span><i class="mini partial" aria-hidden="true"></i>Partial</span>
          <span><i class="mini disputed" aria-hidden="true"></i>Disputed claim</span>
          ${state.includeCiphers ? `<span><i class="mini cipher" aria-hidden="true"></i>Historical cipher</span>` : ""}
        </p>
        <label class="cipher-toggle">
          <input type="checkbox" id="include-ciphers"${checked}>
          <span>Include solved historical ciphers. These are ciphers of known languages, not unread scripts, and they stay off the chart unless included.</span>
        </label>
        <button type="button" class="linkish" id="show-table" aria-expanded="${state.tableOpen ? "true" : "false"}" aria-controls="timeline-table">${tableLabel}</button>
        <div id="timeline-table" class="${tableClass}">${historyTable(records, yearEnd)}</div>
      </div>`;
  }

  function historyStatusLabel(rec) {
    if (rec.kind === "cipher") return "Historical cipher";
    if (rec.status === "accepted") return "Accepted";
    if (rec.status === "partial") return "Partial";
    if (rec.status === "disputed") return "Disputed claim";
    return rec.status || "";
  }

  function historyTable(records, yearEnd) {
    const cipherNote = state.includeCiphers ? "included" : "excluded";
    const rows = records.map((rec) => `
      <tr>
        <td>${escapeHtml(rec.year_or_range)}</td>
        <td>${escapeHtml(rec.name)}</td>
        <td>${escapeHtml(historyStatusLabel(rec))}</td>
        <td>${escapeHtml(rec.decipherer)}</td>
        <td>${escapeHtml(rec.summary)}</td>
        <td>${(rec.sources || []).map((s) => escapeHtml(s.label)).join("; ")}</td>
      </tr>`).join("");
    return `
      <table>
        <caption>Decipherments from ${AXIS_START} to ${yearEnd}. Historical ciphers are ${cipherNote}. This site never marks a text as solved.</caption>
        <thead>
          <tr><th>Year</th><th>Name</th><th>Status</th><th>Decipherer</th><th>Summary</th><th>Sources</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  function renderOverview(counts, filter) {
    const sentence = `${counts.unread} scripts and texts no one can fully read: ${counts.undeciphered} undeciphered, ${counts.partial} partially deciphered. Plus ${counts.debated} debated sign systems that may not be writing.`;
    const caption = state.history
      ? "Each dot is a script or language read by scholars. Open circles are published claims not yet accepted. This site never marks a text solved."
      : sentence;
    return `
      <figure class="overview" aria-labelledby="overview-cap">
        <div class="count-row">
          <p class="count-num">${counts.unread}</p>
          <p class="count-phrase">scripts and texts no one can fully read</p>
        </div>
        ${renderStatusBar(counts)}
        <p class="legend">${legendLink("undeciphered", counts.undeciphered, "undeciphered", filter)}, ${legendLink("partial", counts.partial, "partially deciphered", filter)}. Plus ${legendLink("debated", counts.debated, "debated sign systems that may not be writing", filter)}.</p>
        <p class="desk-total">Total on the desk: ${counts.total}.</p>
        ${state.history ? renderTimeline() : ""}
        <figcaption id="overview-cap">${escapeHtml(caption)}</figcaption>
      </figure>`;
  }

  function bindOverview() {
    const box = $("#include-ciphers");
    if (box) {
      box.addEventListener("change", () => {
        state.includeCiphers = box.checked;
        state.keepScroll = true;
        route();
        const again = $("#include-ciphers");
        if (again) again.focus();
      });
    }
    const show = $("#show-table");
    if (show) {
      show.addEventListener("click", () => {
        state.tableOpen = !state.tableOpen;
        const wrap = $("#timeline-table");
        if (wrap) wrap.classList.toggle("sr-only", !state.tableOpen);
        show.setAttribute("aria-expanded", state.tableOpen ? "true" : "false");
        show.textContent = state.tableOpen ? "Hide table" : "Show as a table";
      });
    }
    requestAnimationFrame(fitStatusBar);
  }

  function renderHome(routeInfo) {
    document.title = "Left to Decipher";
    const counts = catalogCounts(state.texts);
    const filter = ["undeciphered", "partial", "debated"].includes(routeInfo.status) ? routeInfo.status : "";
    const shown = filter ? state.texts.filter((t) => t.status === filter) : state.texts;
    const filterNames = {
      undeciphered: "undeciphered texts",
      partial: "partially deciphered texts",
      debated: "debated sign systems"
    };
    const cards = shown.map((t) => `
      <a class="card" href="#/${escapeHtml(t.id)}">
        ${chip(t)}
        <h2>${escapeHtml(t.name)}</h2>
        <div class="meta">${escapeHtml(t.region)} · ${escapeHtml(t.date)}</div>
        <p class="blurb">${escapeHtml(t.blurb)}</p>
      </a>
    `).join("");
    const note = filter
      ? `<p class="filter-note">Showing ${shown.length} ${filterNames[filter]}. <a href="#/">Show the full catalog</a>.</p>`
      : "";
    const empty = shown.length ? `<div class="grid" id="catalog">${cards}</div>` : `<div class="empty" id="catalog"><p>Nothing in the catalog has this status.</p></div>`;
    app().innerHTML = `
      ${renderOverview(counts, filter)}
      <section class="hero">
        <h1>A public desk for undeciphered and partly read texts</h1>
        <p class="lede">Scripts, books, and inscriptions that no one can fully read are kept here, including texts read only in part. Debated sign systems, which may not be writing, are listed beside them and are not counted in the number above. The catalog records what is known, and the desk keeps a public record of attempts.</p>
        <p class="muted">A submission becomes a candidate only if it covers the known inscriptions, gives consistent sign values, names a proposed language, and explains a method someone else can reproduce. This site never marks a text as solved.</p>
      </section>
      ${note}
      ${empty}
    `;
    bindOverview();
    if (!state.keepScroll) scrollPage(filter ? "catalog" : "");
    state.keepScroll = false;
  }

  function renderHistory(routeInfo) {
    document.title = "Cracked so far · Left to Decipher";
    if (!state.history) {
      app().innerHTML = `
        <p><a class="back" href="#/">← Catalog</a></p>
        <section class="hero">
          <h1>Cracked so far</h1>
          <p class="muted">The decipherment list did not load. The catalog is still available.</p>
        </section>`;
      return;
    }
    const stats = historyStats(state.history);
    const focusId = routeInfo.rest[0] ? decodeURIComponent(routeInfo.rest[0]) : "";
    const records = visibleHistory().slice().sort((a, b) => a.year_start - b.year_start || String(a.name).localeCompare(String(b.name)));
    const recent = yearSpan(stats.recentStart, stats.recentEnd);
    const recentLine = recent ? ` The newest claims (${recent}) are still disputed or partial.` : "";
    const checked = state.includeCiphers ? " checked" : "";
    const items = records.map((rec) => historyItem(rec, focusId)).join("");
    app().innerHTML = `
      <p><a class="back" href="#/">← Catalog</a></p>
      <section class="hero">
        <h1>Cracked so far</h1>
        <p class="lede"><strong>${stats.accepted.length}</strong> writing systems have been cracked since ${stats.since}.${escapeHtml(recentLine)}</p>
        <p class="muted">${stats.accepted.length} accepted · ${stats.partial.length} partial · ${stats.disputed.length} disputed claims. Partial results and disputed claims are marked, and are not counted as cracked. This site never marks a text as solved.</p>
        <label class="cipher-toggle">
          <input type="checkbox" id="include-ciphers"${checked}>
          <span>Include solved historical ciphers (${stats.ciphers.length}). These are ciphers of known languages, not unread scripts.</span>
        </label>
      </section>
      <ol class="history-list">${items}</ol>
    `;
    bindOverview();
    if (!state.keepScroll) scrollPage(focusId ? "event-" + focusId : "");
    state.keepScroll = false;
  }

  function historyItem(rec, focusId) {
    const kindClass = rec.kind === "cipher" ? "cipher" : rec.status;
    const sources = (rec.sources || []).map((s) => `<li>${externalLink(s.url, s.label)}</li>`).join("");
    const catalog = rec.catalog_id && findText(rec.catalog_id)
      ? `<p><a href="#/text/${encodeURIComponent(rec.catalog_id)}">Catalog page</a></p>`
      : "";
    const understanding = rec.language_understanding && rec.language_understanding !== "good"
      ? `<p class="meta">Language understanding: ${escapeHtml(rec.language_understanding)}</p>`
      : "";
    const current = rec.id === focusId ? " current" : "";
    return `
      <li class="history-item ${escapeHtml(kindClass)}${current}" id="event-${escapeHtml(rec.id)}">
        <p class="year">${escapeHtml(rec.year_or_range)}</p>
        <div>
          <span class="mark ${escapeHtml(kindClass)}">${escapeHtml(historyStatusLabel(rec))}</span>
          <h2>${escapeHtml(rec.name)}</h2>
          <p class="meta">${escapeHtml(rec.decipherer)}</p>
          <p>${escapeHtml(rec.summary)}</p>
          ${understanding}
          ${rec.method ? `<p class="meta">${escapeHtml(rec.method)}</p>` : ""}
          ${sources ? `<ul class="sources">${sources}</ul>` : ""}
          ${catalog}
        </div>
      </li>`;
  }

  function renderMissing(id) {
    document.title = "Not found · Left to Decipher";
    app().innerHTML = `
      <p><a class="back" href="#/">← All texts</a></p>
      <section class="not-found">
        <h1>Text not found</h1>
        <p>There is no page for “${escapeHtml(id)}”. <a href="#/">Back to the catalog</a>.</p>
      </section>
    `;
  }

  function corpusList(text) {
    return text.corpus.map((c) => `
      <li>
        ${externalLink(c.url, c.label)}
        ${c.note ? `<p class="note">${escapeHtml(c.note)}</p>` : ""}
      </li>
    `).join("");
  }

  function claimsSection(text) {
    const claims = text.claims || [];
    if (!claims.length) return "";
    const items = claims.map((c) => {
      const label = String(c.assessment || "");
      const pretty = label ? label.charAt(0).toUpperCase() + label.slice(1) : "";
      return `
        <article class="claim">
          <div class="row">
            <span class="chip debated">${escapeHtml(pretty)}</span>
            <span class="meta">${escapeHtml(c.year || "")}${c.who ? " · " + escapeHtml(c.who) : ""}</span>
          </div>
          <p>${escapeHtml(c.claim || "")}</p>
          ${c.note ? `<p class="note">${escapeHtml(c.note)}</p>` : ""}
        </article>`;
    }).join("");
    return `
      <section class="section">
        <h2>Published claims</h2>
        <p class="muted">These are published proposals. A claim does not change this text’s status, and this site never marks a text as solved.</p>
        ${items}
      </section>`;
  }

  function sourcesSection(text) {
    const sources = text.sources || [];
    if (!sources.length) return "";
    const items = sources.map((s) => `
      <li>
        ${externalLink(s.url, s.label)}
        ${s.note ? `<p class="note">${escapeHtml(s.note)}</p>` : ""}
      </li>`).join("");
    return `
      <section class="section">
        <h2>Sources</h2>
        <ul class="corpus">${items}</ul>
      </section>`;
  }

  function checklistHtml(a) {
    const cl = a.checklist || {};
    const items = CHECKLIST_FIELDS
      .filter((f) => String(cl[f.key] || "").trim())
      .map((f) => `<li><strong>${escapeHtml(f.label)}</strong>${escapeHtml(cl[f.key])}</li>`)
      .join("");
    return items ? `<ul class="checklist">${items}</ul>` : "";
  }

  function attemptCard(a) {
    const label = kindLabel(a);
    const isCandidate = label === "Candidate";
    const sample = a.sample ? `<span class="chip">Sample (for testing)</span>` : "";
    const link = a.url ? ` · <a href="${escapeHtml(a.url)}" rel="noopener noreferrer">GitHub</a>` : "";
    const author = a.author ? `<div class="meta">${escapeHtml(a.author)}${link}</div>` : "";
    return `
      <article class="attempt">
        <div class="row">
          <span class="chip${isCandidate ? "" : ""}">${escapeHtml(label)}</span>
          ${sample}
        </div>
        <h3>${escapeHtml(a.title)}</h3>
        ${author}
        <p>${escapeHtml(a.summary || "")}</p>
        ${checklistHtml(a)}
      </article>
    `;
  }

  function submitPanel(text) {
    const r = repo();
    if (r) {
      const url = `https://github.com/${encodeURI(r)}/issues/new?template=attempt.yml&title=${encodeURIComponent(text.name + " attempt")}`;
      return `<a class="btn" href="${url}" rel="noopener noreferrer">Submit attempt</a>
        <a class="btn secondary" href="https://github.com/${encodeURI(r)}/issues/new?template=note.yml&title=${encodeURIComponent(text.name + " note")}" rel="noopener noreferrer">Post a note</a>`;
    }
    return `<button class="btn" type="button" id="open-submit">Submit attempt</button>`;
  }

  function renderUnconfiguredForm(text) {
    const fields = CHECKLIST_FIELDS.map((f) => `
      <label for="f-${f.key}">${escapeHtml(f.label)}</label>
      <textarea id="f-${f.key}" name="${f.key}" disabled placeholder="This field will go to the GitHub form once a repo is connected."></textarea>
    `).join("");
    return `
      <div class="panel" id="submit-panel">
        <h3>Submit an attempt</h3>
        <p>The GitHub repo is not connected yet, so this test site cannot open the issue form. When you have a repo, put <code>your-user/lefttodecipher</code> in <code>js/config.js</code> and add the issue templates from this zip. Until then, here is the checklist a real submission will have to fill in:</p>
        <label for="f-title">Short claim</label>
        <input id="f-title" disabled value="${escapeHtml(text.name)} attempt">
        ${fields}
        <p class="muted">Credit will follow the GitHub account that opens the issue. Agents should add their name and model on the form.</p>
        <div class="actions">
          <button class="btn secondary" type="button" id="close-submit">Close</button>
        </div>
      </div>
    `;
  }

  function renderText(text) {
    document.title = `${text.name} · Left to Decipher`;
    const list = attemptsFor(text.id);
    const refresh = state.refreshNote
      ? `<p class="notice">${escapeHtml(state.refreshNote)}</p>`
      : "";
    const body = list.length
      ? list.map(attemptCard).join("")
      : `<div class="empty"><p>No attempts yet. Be the first to submit one.</p></div>`;
    const questions = text.open.map((q) => `<li>${escapeHtml(q)}</li>`).join("");
    app().innerHTML = `
      <p><a class="back" href="#/">← All texts</a></p>
      <header class="text-head">
        ${chip(text)}
        <h1>${escapeHtml(text.name)}</h1>
        <div class="meta">${escapeHtml(text.region)} · ${escapeHtml(text.date)}</div>
        <p class="lede">${escapeHtml(text.blurb)}</p>
      </header>
      <section class="section">
        <h2>What’s known</h2>
        <p>${escapeHtml(text.known)}</p>
      </section>
      ${claimsSection(text)}
      <section class="section">
        <h2>Corpus</h2>
        <ul class="corpus">${corpusList(text)}</ul>
      </section>
      ${sourcesSection(text)}
      <section class="section">
        <h2>Open questions</h2>
        <ul>${questions}</ul>
      </section>
      <section class="section" id="attempts">
        <div class="toolbar">
          <h2>Attempts</h2>
          <div>${submitPanel(text)}</div>
        </div>
        ${refresh}
        <div id="submit-slot"></div>
        ${body}
      </section>
    `;
    const open = $("#open-submit");
    if (open) {
      open.addEventListener("click", () => {
        const slot = $("#submit-slot");
        slot.innerHTML = renderUnconfiguredForm(text);
        $("#close-submit").addEventListener("click", () => { slot.innerHTML = ""; });
        slot.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  function showText(id) {
    const text = findText(id);
    state.textId = id || null;
    if (!text) return renderMissing(id);
    renderText(text);
    scrollPage("");
  }

  function route() {
    const routeInfo = parseRoute();
    setNav(routeInfo);
    if (routeInfo.page === "history") return renderHistory(routeInfo);
    if (routeInfo.page === "text") return showText(routeInfo.rest[0] || "");
    if (!routeInfo.page) {
      state.textId = null;
      return renderHome(routeInfo);
    }
    showText(routeInfo.page);
  }

  function parseIssue(issue) {
    const body = issue.body || "";
    const checklist = {};
    const map = {
      "claim": "claim",
      "coverage of the known inscriptions": "coverage",
      "coverage": "coverage",
      "sign values": "sign_values",
      "proposed language": "language",
      "language": "language",
      "reproducible method": "method",
      "method": "method"
    };
    const re = /###\s*([^\n]+)\n+([\s\S]*?)(?=\n###\s|\n*$)/g;
    let m;
    while ((m = re.exec(body))) {
      const label = m[1].trim().toLowerCase();
      const value = m[2].trim();
      if (value && value !== "_No response_" && map[label]) checklist[map[label]] = value;
    }
    const labels = (issue.labels || []).map((l) => (l.name || l).toLowerCase());
    let kind = "attempt";
    if (labels.includes("dead-end") || labels.includes("dead end")) kind = "dead-end";
    else if (labels.includes("working")) kind = "working";
    else if (labels.includes("note")) kind = "note";
    const candidate = kind === "attempt" && isComplete(checklist);
    return {
      id: "gh-" + issue.number,
      text_id: inferTextId(issue, body),
      kind,
      title: issue.title || "Untitled attempt",
      summary: firstParagraph(body),
      sample: false,
      checklist,
      candidate,
      author: (issue.user && issue.user.login) || "GitHub",
      url: issue.html_url
    };
  }

  function inferTextId(issue, body) {
    const blob = ((issue.title || "") + "\n" + body).toLowerCase();
    for (const t of state.texts) {
      if (blob.includes(t.id.replace(/-/g, " ")) || blob.includes(t.name.toLowerCase())) return t.id;
    }
    const labels = (issue.labels || []).map((l) => (l.name || l).toLowerCase());
    for (const t of state.texts) {
      if (labels.includes(t.id) || labels.includes(t.name.toLowerCase())) return t.id;
    }
    return null;
  }

  function firstParagraph(body) {
    const cleaned = String(body || "")
      .replace(/###[^\n]+\n+/g, "")
      .trim();
    const line = cleaned.split(/\n\s*\n/)[0] || "";
    return line.replace(/\s+/g, " ").slice(0, 280);
  }

  async function refreshFromGitHub() {
    const r = repo();
    if (!r) {
      state.attempts = state.snapshot.slice();
      state.refreshNote = "";
      return;
    }
    const url = `https://api.github.com/repos/${r}/issues?state=open&per_page=100`;
    try {
      const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const issues = await res.json();
      const official = issues
        .filter((issue) => !issue.pull_request)
        .map(parseIssue)
        .filter((a) => a.text_id);
      if (official.length) {
        const samples = state.snapshot.filter((a) => a.sample);
        state.attempts = official.concat(samples);
      } else {
        state.attempts = state.snapshot.slice();
      }
      state.refreshNote = "";
    } catch (err) {
      state.attempts = state.snapshot.slice();
      state.refreshNote = "Couldn’t refresh attempts from GitHub. This list may be out of date.";
    }
  }

  async function boot() {
    try {
      const [textsRes, attemptsRes, historyRes] = await Promise.all([
        fetch("data/texts.json"),
        fetch("data/attempts.json"),
        fetch("data/history.json")
      ]);
      if (!textsRes.ok || !attemptsRes.ok) throw new Error("data");
      state.texts = await textsRes.json();
      state.snapshot = await attemptsRes.json();
      state.attempts = state.snapshot.slice();
      if (historyRes.ok) {
        const history = await historyRes.json();
        state.history = Array.isArray(history) ? history : null;
      }
    } catch (err) {
      app().innerHTML = `<p class="notice">The catalog data did not load. If you opened this file directly, try serving the folder, or drag it onto Netlify Drop.</p>`;
      return;
    }
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    await refreshFromGitHub();
    route();
    let fitQueued = false;
    window.addEventListener("resize", () => {
      if (fitQueued) return;
      fitQueued = true;
      requestAnimationFrame(() => {
        fitQueued = false;
        fitStatusBar();
      });
    });
    window.addEventListener("hashchange", route);
  }

  boot();
})();
