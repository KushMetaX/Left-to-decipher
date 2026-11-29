(function () {
  const CHECKLIST_FIELDS = [
    { key: "claim", label: "Claim" },
    { key: "coverage", label: "Coverage of the known inscriptions" },
    { key: "sign_values", label: "Sign values" },
    { key: "language", label: "Proposed language" },
    { key: "method", label: "Reproducible method" }
  ];

  const state = {
    texts: [],
    snapshot: [],
    attempts: [],
    refreshNote: "",
    textId: null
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
    const partial = text.status === "partial";
    return `<span class="chip${partial ? " partial" : ""}">${escapeHtml(text.status_label)}</span>`;
  }

  function parseHash() {
    const raw = (location.hash || "#/").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean);
    return parts[0] || "";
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

  function renderHome() {
    document.title = "Left to Decipher";
    const cards = state.texts.map((t) => `
      <a class="card" href="#/${escapeHtml(t.id)}">
        ${chip(t)}
        <h2>${escapeHtml(t.name)}</h2>
        <div class="meta">${escapeHtml(t.region)} · ${escapeHtml(t.date)}</div>
        <p class="blurb">${escapeHtml(t.blurb)}</p>
      </a>
    `).join("");
    app().innerHTML = `
      <section class="hero">
        <h1>A public desk for undeciphered texts</h1>
        <p class="lede">These scripts and books have not been read, or have been read only in part. This site keeps a catalog of what is known, and a public record of attempts to read them.</p>
        <p class="muted">A submission becomes a candidate only if it covers the known inscriptions, gives consistent sign values, names a proposed language, and explains a method someone else can reproduce. This site never marks a text as solved.</p>
      </section>
      <div class="grid">${cards}</div>
    `;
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
        <a href="${escapeHtml(c.url)}" rel="noopener noreferrer">${escapeHtml(c.label)}</a>
        ${c.note ? `<p class="note">${escapeHtml(c.note)}</p>` : ""}
      </li>
    `).join("");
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
      <section class="section">
        <h2>Corpus</h2>
        <ul class="corpus">${corpusList(text)}</ul>
      </section>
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

  function route() {
    const id = parseHash();
    state.textId = id || null;
    if (!id) return renderHome();
    const text = findText(id);
    if (!text) return renderMissing(id);
    renderText(text);
    window.scrollTo(0, 0);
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
      const [textsRes, attemptsRes] = await Promise.all([
        fetch("data/texts.json"),
        fetch("data/attempts.json")
      ]);
      if (!textsRes.ok || !attemptsRes.ok) throw new Error("data");
      state.texts = await textsRes.json();
      state.snapshot = await attemptsRes.json();
      state.attempts = state.snapshot.slice();
    } catch (err) {
      app().innerHTML = `<p class="notice">The catalog data did not load. If you opened this file directly, try serving the folder, or drag it onto Netlify Drop.</p>`;
      return;
    }
    await refreshFromGitHub();
    route();
    window.addEventListener("hashchange", route);
  }

  boot();
})();
