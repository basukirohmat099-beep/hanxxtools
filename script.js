/* ==========================================================================
   REYDEV TOOLS — STANDALONE CLIENT ENGINE (109 TOOLS + AI + TERMINAL + VOICE)
   ========================================================================== */
(() => {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const STORE_KEY = "reydev_v4_state";
  const DEFAULT_STATE = {
    theme: "light",
    blur: "glass",
    font: "normal",
    voice: "ceria",
    aiModel: "auto",
    aiProvider: "builtin",
    aiKey: "",
    elKey: "",
    ttsOn: false,
    favorites: ["komiku-reader", "brat-generator", "ff-solo", "tt-dl"],
    history: [],
    pins: ["komiku-reader", "uploader-berkas", "brat-generator", "qr-generator", "json-fmt"],
    sessions: [],
    activeSessionId: null,
  };

  const state = (() => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? { ...DEFAULT_STATE, ...JSON.parse(raw) } : { ...DEFAULT_STATE };
    } catch {
      return { ...DEFAULT_STATE };
    }
  })();

  const saveState = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {}
  };

  function toast(msg) {
    const c = $("#toast-container");
    if (!c) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg><span>${esc(msg)}</span>`;
    c.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 250); }, 2300);
  }

  function fallbackCopy(str, label) {
    const ta = document.createElement("textarea");
    ta.value = str;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast(label);
  }

  function copyText(text, label = "Disalin ke clipboard") {
    const str = String(text ?? "");
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(str).then(() => toast(label)).catch(() => fallbackCopy(str, label));
    } else fallbackCopy(str, label);
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function downloadDataUrl(url, name) {
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function wrapLines(ctx, text, maxW) {
    const words = String(text || "").split(/\s+/), lines = [];
    let line = "";
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
      else line = t;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  }

  const fmtBytes = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(2)} MB`);

  // =========================================================================
  // 1. MANGA PICKERS (select, color, date -> .mg-field + .mg-layer)
  // =========================================================================
  const CHEV_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="6 9 12 15 18 9"/></svg>`;
  const CAL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
  const PAL = ["#111114","#ffffff","#ffd84d","#ff3b30","#007aff","#34c759","#f59e0b","#ec4899","#8b5cf6","#06b6d4","#10b981","#fbf7ec","#334155","#ef4444","#3b82f6","#22c55e","#a855f7","#f97316"];

  function openMangaLayer(title, anchor, buildFn) {
    $$(".mg-layer").forEach((n) => n.remove());
    const mob = window.innerWidth < 680 || !anchor;
    const layer = document.createElement("div");
    layer.className = "mg-layer" + (mob ? " mg-sheet" : "");
    const pop = document.createElement("div");
    pop.className = "mg-panel mg-pop";
    pop.innerHTML = `<div class="mg-head"><span class="mg-title">${esc(title)}</span><button type="button" class="mg-x" aria-label="Tutup">✕</button></div><div class="mg-body"></div>`;
    layer.appendChild(pop);
    document.body.appendChild(layer);
    if (!mob && anchor) {
      const r = anchor.getBoundingClientRect();
      const w = Math.min(360, Math.max(250, r.width));
      pop.style.width = w + "px";
      pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left)) + "px";
      pop.style.top = Math.max(12, Math.min(window.innerHeight - 360, r.bottom + 6)) + "px";
      pop.style.maxHeight = "360px";
    }
    const close = () => { layer.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    layer.addEventListener("click", (e) => { if (e.target === layer) close(); });
    $(".mg-x", pop).addEventListener("click", close);
    buildFn($(".mg-body", pop), close);
  }

  function upgradeSelect(sel) {
    if (sel.dataset.mgReady || sel.hasAttribute("data-native")) return;
    sel.dataset.mgReady = "1";
    sel.classList.add("mg-native");
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "mg-field";
    const sync = () => {
      const o = sel.options[sel.selectedIndex];
      btn.innerHTML = `<span class="mg-field-text">${esc(o ? o.textContent : "Pilih...")}</span>${CHEV_SVG}`;
    };
    sync(); sel.after(btn); sel.addEventListener("change", sync);
    btn.addEventListener("click", () => {
      openMangaLayer(sel.getAttribute("aria-label") || "PILIH OPSI", btn, (body, close) => {
        if (sel.options.length > 7) {
          const sr = document.createElement("input");
          sr.type = "search"; sr.className = "mg-search"; sr.placeholder = "Cari opsi...";
          body.appendChild(sr);
          sr.addEventListener("input", () => {
            const q = sr.value.toLowerCase();
            $$(".mg-opt", body).forEach((b) => { b.hidden = !b.textContent.toLowerCase().includes(q); });
          });
        }
        const add = (o) => {
          const ob = document.createElement("button");
          ob.type = "button"; ob.className = "mg-opt";
          ob.setAttribute("aria-selected", String(o.value === sel.value));
          ob.disabled = o.disabled;
          ob.innerHTML = `<span>${esc(o.textContent)}</span>`;
          ob.addEventListener("click", () => {
            sel.value = o.value;
            sel.dispatchEvent(new Event("change", { bubbles: true }));
            sel.dispatchEvent(new Event("input", { bubbles: true }));
            close();
          });
          body.appendChild(ob);
        };
        Array.from(sel.children).forEach((ch) => {
          if (ch.tagName === "OPTGROUP") {
            const g = document.createElement("div"); g.className = "mg-group"; g.textContent = ch.label;
            body.appendChild(g); Array.from(ch.children).forEach(add);
          } else if (ch.tagName === "OPTION") add(ch);
        });
      });
    });
  }

  function upgradeColor(inp) {
    if (inp.dataset.mgReady || inp.hasAttribute("data-native")) return;
    inp.dataset.mgReady = "1"; inp.classList.add("mg-native");
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "mg-field mg-color";
    const sync = () => { btn.innerHTML = `<span class="mg-swatch" style="background:${esc(inp.value)}"></span><span class="mg-field-text">${esc(inp.value.toUpperCase())}</span>`; };
    sync(); inp.after(btn); inp.addEventListener("input", sync);
    btn.addEventListener("click", () => {
      openMangaLayer("PILIH WARNA", btn, (body, close) => {
        const g = document.createElement("div"); g.className = "mg-swatches";
        PAL.forEach((hex) => {
          const sw = document.createElement("button");
          sw.type = "button"; sw.className = "mg-sw"; sw.style.background = hex;
          sw.setAttribute("aria-pressed", String(inp.value.toLowerCase() === hex.toLowerCase()));
          sw.addEventListener("click", () => { inp.value = hex; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); close(); });
          g.appendChild(sw);
        });
        body.appendChild(g);
        const row = document.createElement("div"); row.className = "mg-hex";
        row.innerHTML = `<input type="text" class="mg-hex-in" value="${esc(inp.value)}" maxlength="7"/><button type="button" class="mg-btn">Pakai</button>`;
        body.appendChild(row);
        $("button", row).addEventListener("click", () => {
          const v = $(".mg-hex-in", row).value.trim();
          if (/^#[0-9a-fA-F]{6}$/.test(v)) { inp.value = v; inp.dispatchEvent(new Event("input", { bubbles: true })); close(); }
          else toast("Format hex: #RRGGBB");
        });
      });
    });
  }

  function upgradeDate(inp) {
    if (inp.dataset.mgReady || inp.hasAttribute("data-native")) return;
    inp.dataset.mgReady = "1"; inp.classList.add("mg-native");
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "mg-field";
    const sync = () => { btn.innerHTML = `<span class="mg-field-text">${esc(inp.value || "Pilih tanggal")}</span>${CAL_SVG}`; };
    sync(); inp.after(btn); inp.addEventListener("change", sync);
    btn.addEventListener("click", () => {
      const cur = inp.value ? new Date(inp.value + "T00:00:00") : new Date();
      let y = cur.getFullYear(), m = cur.getMonth();
      openMangaLayer("PILIH TANGGAL", btn, (body, close) => {
        const renderCal = () => {
          const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
          const mos = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
          body.innerHTML = `<div class="mg-cal-nav"><button type="button" class="mg-btn" data-d="-1">◀</button><strong>${mos[m]} ${y}</strong><button type="button" class="mg-btn" data-d="1">▶</button></div><div class="mg-cal-dow"><span>Min</span><span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span>Sab</span></div><div class="mg-cal"></div><div class="mg-cal-foot"><button type="button" class="mg-btn" data-today="1">Hari Ini</button></div>`;
          const grid = $(".mg-cal", body), tod = new Date().toISOString().slice(0, 10);
          for (let i = 0; i < first; i++) grid.appendChild(document.createElement("span"));
          for (let d = 1; d <= days; d++) {
            const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
            const db = document.createElement("button");
            db.type = "button"; db.className = "mg-day" + (iso === tod ? " is-today" : "");
            db.textContent = d; db.setAttribute("aria-pressed", String(inp.value === iso));
            db.addEventListener("click", () => { inp.value = iso; inp.dispatchEvent(new Event("change", { bubbles: true })); close(); });
            grid.appendChild(db);
          }
          $$("[data-d]", body).forEach((b) => b.addEventListener("click", () => { m += Number(b.dataset.d); if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; } renderCal(); }));
          $("[data-today]", body).addEventListener("click", () => { inp.value = tod; inp.dispatchEvent(new Event("change", { bubbles: true })); close(); });
        };
        renderCal();
      });
    });
  }

  function scanMangaPickers(root = document) {
    $$("select", root).forEach(upgradeSelect);
    $$('input[type="color"]', root).forEach(upgradeColor);
    $$('input[type="date"]', root).forEach(upgradeDate);
  }

  // =========================================================================
  // 2. TOOL UI HELPERS & ALL 109 TOOLS
  // =========================================================================
  const CATEGORIES = ["Generator", "Downloader", "Pencarian", "Info & Berita", "Komik & Hiburan", "Utilitas & Dev"];

  const drawCanvasCard = (ws, opts) => {
    ws.innerHTML = `${opts.fieldsHtml}<div class="tool-actions-row"><button type="button" class="btn btn-blue" id="cc-dl">Unduh PNG</button></div><canvas id="cc-cv" class="tool-canvas-preview"></canvas>`;
    const cv = $("#cc-cv", ws);
    const run = () => opts.draw(cv, cv.getContext("2d"), ws);
    ["input", "change"].forEach((e) => ws.addEventListener(e, run));
    $("#cc-dl", ws).addEventListener("click", () => downloadDataUrl(cv.toDataURL("image/png"), opts.file || "reydev.png"));
    run();
  };

  const simpleRun = (ws, cfg) => {
    ws.innerHTML = `<div class="field-group"><label class="field-label">${esc(cfg.label)}</label>${
      cfg.ta
        ? `<textarea id="sr-in" class="tool-textarea" placeholder="${esc(cfg.ph || "")}">${esc(cfg.def || "")}</textarea>`
        : `<input id="sr-in" class="tool-input" placeholder="${esc(cfg.ph || "")}" value="${esc(cfg.def || "")}"/>`
    }</div>${cfg.extra || ""}<div class="tool-actions-row"><button type="button" class="btn btn-blue" id="sr-go">${esc(cfg.btn || "Jalankan")}</button>${cfg.copy ? `<button type="button" class="btn btn-glass" id="sr-cp">Salin</button>` : ""}</div><div class="result-panel" id="sr-out">${cfg.init || "Klik tombol untuk memproses."}</div>`;
    const run = () => cfg.run($("#sr-in", ws).value, $("#sr-out", ws), ws);
    $("#sr-go", ws).addEventListener("click", run);
    if (cfg.copy) $("#sr-cp", ws).addEventListener("click", () => copyText($("#sr-out", ws).innerText));
    if (cfg.auto) run();
  };

  const fetchTool = (ws, cfg) => {
    simpleRun(ws, {
      ...cfg, btn: cfg.btn || "Cari / Ambil",
      run: async (val, out) => {
        out.textContent = "Memuat data...";
        try { await cfg.fetchFn(val.trim(), out, ws); }
        catch (err) { out.innerHTML = `<span style="color:var(--red)">Gagal: ${esc(err?.message || "Koneksi/API sibuk.")}</span>`; }
      },
    });
  };

  const imgUploadEditor = (ws, cfg) => {
    ws.innerHTML = `<div class="drop-zone" onclick="this.nextElementSibling.click()">Klik untuk pilih foto dari perangkat</div><input type="file" id="ie-file" accept="image/*" class="hidden"/>${cfg.controls}<div class="tool-actions-row"><button type="button" class="btn btn-blue" id="ie-dl">Unduh Hasil</button></div><div class="result-panel" id="ie-info">Pilih gambar untuk diproses di browser.</div><canvas id="ie-cv" class="tool-canvas-preview hidden"></canvas>`;
    let img = null;
    const render = () => {
      if (!img) return;
      const cv = $("#ie-cv", ws); cv.classList.remove("hidden");
      cfg.draw(img, cv, cv.getContext("2d"), $("#ie-info", ws), ws);
    };
    $("#ie-file", ws).addEventListener("change", (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const im = new Image(); im.onload = () => { img = im; img._file = f; render(); }; im.src = URL.createObjectURL(f);
    });
    ["input", "change"].forEach((ev) => ws.addEventListener(ev, render));
    $("#ie-dl", ws).addEventListener("click", () => {
      if (!img) return toast("Pilih gambar dulu");
      const mime = cfg.mime ? cfg.mime(ws) : "image/png";
      const q = cfg.quality ? cfg.quality(ws) : 0.92;
      downloadDataUrl($("#ie-cv", ws).toDataURL(mime, q), `reydev-${cfg.ext ? cfg.ext(ws) : "edit.png"}`);
    });
  };

  const TOOLS = [
    // ==================== 1. GENERATOR (20) ====================
    {
      id: "brat-generator", name: "Brat Generator", cat: "Generator", desc: "Buat gambar teks gaya album Brat (hijau/putih).",
      mount(ws) {
        drawCanvasCard(ws, {
          file: "brat.png",
          fieldsHtml: `<div class="field-group"><label class="field-label">Teks Brat</label><input id="b-t" class="tool-input" value="reydev tools"/></div><div class="tool-grid-2"><div class="field-group"><label class="field-label">Latar</label><input type="color" id="b-bg" value="#8ACE00"/></div><div class="field-group"><label class="field-label">Teks</label><input type="color" id="b-fg" value="#111114"/></div></div>`,
          draw(cv, c, r) {
            cv.width = 512; cv.height = 512;
            c.fillStyle = $("#b-bg", r).value; c.fillRect(0, 0, 512, 512);
            c.fillStyle = $("#b-fg", r).value; c.font = "700 56px Arial, sans-serif";
            c.textAlign = "center"; c.textBaseline = "middle"; c.filter = "blur(1.2px)";
            const lines = wrapLines(c, $("#b-t", r).value || "brat", 430), lh = 64, s = 256 - ((lines.length - 1) * lh) / 2;
            lines.forEach((l, i) => c.fillText(l.toLowerCase(), 256, s + i * lh));
            c.filter = "none";
          },
        });
      },
    },
    {
      id: "brat-animated", name: "Brat Sticker Frames", cat: "Generator", desc: "Animasi teks Brat muncul kata demi kata.",
      mount(ws) {
        ws.innerHTML = `<div class="field-group"><label class="field-label">Kalimat</label><input id="ba-t" class="tool-input" value="aku alya bukan bot biasa"/></div><div class="tool-actions-row"><button type="button" class="btn btn-blue" id="ba-p">Putar Ulang</button><button type="button" class="btn btn-glass" id="ba-d">Unduh PNG</button></div><canvas id="ba-c" class="tool-canvas-preview"></canvas>`;
        let iv = 0;
        const go = () => {
          clearInterval(iv);
          const words = ($("#ba-t", ws).value || "brat").trim().split(/\s+/), cv = $("#ba-c", ws), c = cv.getContext("2d");
          let k = 1; cv.width = 480; cv.height = 480;
          const step = () => {
            c.fillStyle = "#8ACE00"; c.fillRect(0, 0, 480, 480);
            c.fillStyle = "#111114"; c.font = "700 46px Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
            const lines = wrapLines(c, words.slice(0, k).join(" "), 400), s = 240 - ((lines.length - 1) * 54) / 2;
            lines.forEach((l, i) => c.fillText(l, 240, s + i * 54));
            k = k >= words.length ? 1 : k + 1;
          };
          step(); iv = setInterval(step, 550);
        };
        $("#ba-p", ws).addEventListener("click", go);
        $("#ba-d", ws).addEventListener("click", () => downloadDataUrl($("#ba-c", ws).toDataURL(), "brat-frame.png"));
        go();
      },
    },
    {
      id: "ff-solo", name: "Fake FF Solo Lobby", cat: "Generator", desc: "Buat kartu profil lobby Free Fire Solo HD.",
      mount(ws) {
        ws.innerHTML = `<div class="tool-grid-2"><div class="field-group"><label class="field-label">Nickname</label><input id="fs-n" class="tool-input" value="REYDEV★PRO"/></div><div class="field-group"><label class="field-label">Rank / Guild</label><input id="fs-s" class="tool-input" value="Grandmaster · ID 991827"/></div></div><p class="ff-note">Mengambil gambar HD langsung dari <code>api.nexadev.my.id</code> (fallback otomatis ke kartu lokal).</p><div class="tool-actions-row"><button type="button" class="btn btn-blue" id="fs-g">Generate</button><button type="button" class="btn btn-glass" id="fs-d">Unduh</button></div><div class="result-panel ff-out" id="fs-o">Klik Generate.</div>`;
        let url = "";
        $("#fs-g", ws).addEventListener("click", () => {
          const n = $("#fs-n", ws).value.trim() || "PLAYER", s = $("#fs-s", ws).value.trim(), out = $("#fs-o", ws);
          out.innerHTML = `<div><div class="ff-spin"></div><span>Memuat art HD...</span></div>`;
          const api = `https://api.nexadev.my.id/api/maker/fakeff?text=${encodeURIComponent(n)}`;
          const im = new Image(); im.crossOrigin = "anonymous";
          im.onload = () => { url = api; out.innerHTML = ""; out.appendChild(im); };
          im.onerror = () => {
            const cv = document.createElement("canvas"); cv.width = 720; cv.height = 420; const c = cv.getContext("2d");
            c.fillStyle = "#14161f"; c.fillRect(0, 0, 720, 420); c.strokeStyle = "#ffd84d"; c.lineWidth = 6; c.strokeRect(14, 14, 692, 392);
            c.fillStyle = "#ffd84d"; c.font = "800 22px Poppins"; c.fillText("BOOYAH · SOLO LOBBY", 40, 64);
            c.fillStyle = "#fff"; c.font = "800 46px Poppins"; c.fillText(n, 40, 220);
            c.fillStyle = "#cbd5e1"; c.font = "600 22px Poppins"; c.fillText(s, 40, 265);
            url = cv.toDataURL(); out.innerHTML = `<img src="${url}" alt="FF Solo"/>`;
          };
          im.src = api;
        });
        $("#fs-d", ws).addEventListener("click", () => url ? downloadDataUrl(url, "ff-solo.png") : toast("Generate dulu"));
      },
    },
    {
      id: "ff-duo", name: "Fake FF Duo Lobby", cat: "Generator", desc: "Buat kartu lobby duo Free Fire bareng partner.",
      mount(ws) {
        ws.innerHTML = `<div class="tool-grid-2"><div class="field-group"><label class="field-label">Nickname 1</label><input id="fd-1" class="tool-input" value="REYDEV"/></div><div class="field-group"><label class="field-label">Nickname 2</label><input id="fd-2" class="tool-input" value="ALYA★CHAN"/></div></div><p class="ff-note">Mengambil gambar HD dari <code>api.nexadev.my.id</code> (fallback otomatis).</p><div class="tool-actions-row"><button type="button" class="btn btn-blue" id="fd-g">Generate Duo</button><button type="button" class="btn btn-glass" id="fd-d">Unduh</button></div><div class="result-panel ff-out" id="fd-o">Klik Generate Duo.</div>`;
        let url = "";
        $("#fd-g", ws).addEventListener("click", () => {
          const n1 = $("#fd-1", ws).value.trim() || "P1", n2 = $("#fd-2", ws).value.trim() || "P2", out = $("#fd-o", ws);
          out.innerHTML = `<div><div class="ff-spin"></div><span>Memuat art duo...</span></div>`;
          const api = `https://api.nexadev.my.id/api/maker/fakeffduo?text1=${encodeURIComponent(n1)}&text2=${encodeURIComponent(n2)}`;
          const im = new Image(); im.crossOrigin = "anonymous";
          im.onload = () => { url = api; out.innerHTML = ""; out.appendChild(im); };
          im.onerror = () => {
            const cv = document.createElement("canvas"); cv.width = 760; cv.height = 420; const c = cv.getContext("2d");
            c.fillStyle = "#111114"; c.fillRect(0, 0, 760, 420); c.strokeStyle = "#ffd84d"; c.lineWidth = 6; c.strokeRect(14, 14, 732, 392);
            c.fillStyle = "#ffd84d"; c.font = "800 22px Poppins"; c.fillText("DUO SQUAD LOBBY", 40, 64);
            c.fillStyle = "#fff"; c.font = "800 38px Poppins"; c.fillText(`${n1}  &  ${n2}`, 40, 220);
            url = cv.toDataURL(); out.innerHTML = `<img src="${url}" alt="FF Duo"/>`;
          };
          im.src = api;
        });
        $("#fd-d", ws).addEventListener("click", () => url ? downloadDataUrl(url, "ff-duo.png") : toast("Generate dulu"));
      },
    },
    {
      id: "iphone-quote", name: "iPhone Quote Card", cat: "Generator", desc: "Kartu kutipan estetik ala iOS Notes / Lockscreen.",
      mount(ws) {
        drawCanvasCard(ws, {
          file: "iphone-quote.png",
          fieldsHtml: `<div class="field-group"><label class="field-label">Kutipan</label><textarea id="iq-t" class="tool-textarea">Jangan menunda deploy hari ini, siapa tahu besok malah makin malas.</textarea></div><div class="field-group"><label class="field-label">Penulis</label><input id="iq-a" class="tool-input" value="— Alya Kujou"/></div>`,
          draw(cv, c, r) {
            cv.width = 640; cv.height = 400;
            const g = c.createLinearGradient(0, 0, 640, 400); g.addColorStop(0, "#dbeafe"); g.addColorStop(1, "#fce7f3");
            c.fillStyle = g; c.fillRect(0, 0, 640, 400);
            c.fillStyle = "rgba(255,255,255,0.92)"; c.strokeStyle = "#111114"; c.lineWidth = 4;
            c.beginPath(); c.roundRect(42, 44, 556, 312, 26); c.fill(); c.stroke();
            c.fillStyle = "#111114"; c.font = "600 23px Poppins, sans-serif";
            wrapLines(c, $("#iq-t", r).value, 480).slice(0, 5).forEach((l, i) => c.fillText(l, 76, 118 + i * 36));
            c.fillStyle = "#525560"; c.font = "700 18px Poppins, sans-serif"; c.fillText($("#iq-a", r).value, 76, 322);
          },
        });
      },
    },
    {
      id: "fake-chat", name: "Fake Chat Bubble", cat: "Generator", desc: "Buat gambar tangkapan layar chat ala WA/iMessage.",
      mount(ws) {
        drawCanvasCard(ws, {
          file: "fake-chat.png",
          fieldsHtml: `<div class="tool-grid-2"><div class="field-group"><label class="field-label">Chat Kiri</label><input id="fc-1" class="tool-input" value="B-bukan berarti aku kangen ya!"/></div><div class="field-group"><label class="field-label">Chat Kanan</label><input id="fc-2" class="tool-input" value="Iya Alya, aku ngerti kok :)"/></div></div>`,
          draw(cv, c, r) {
            cv.width = 600; cv.height = 290;
            c.fillStyle = "#efeae2"; c.fillRect(0, 0, 600, 290);
            c.fillStyle = "#fff"; c.beginPath(); c.roundRect(26, 34, 420, 84, 18); c.fill();
            c.fillStyle = "#d9fdd3"; c.beginPath(); c.roundRect(154, 148, 420, 84, 18); c.fill();
            c.fillStyle = "#111114"; c.font = "500 18px Poppins, sans-serif";
            wrapLines(c, $("#fc-1", r).value, 380).slice(0, 2).forEach((l, i) => c.fillText(l, 44, 70 + i * 26));
            wrapLines(c, $("#fc-2", r).value, 380).slice(0, 2).forEach((l, i) => c.fillText(l, 172, 184 + i * 26));
          },
        });
      },
    },
    {
      id: "meme-maker", name: "Meme Generator", cat: "Generator", desc: "Tambahkan teks meme atas & bawah pada gambar lokal.",
      mount(ws) {
        imgUploadEditor(ws, {
          ext: () => "meme.png",
          controls: `<div class="tool-grid-2"><div class="field-group"><label class="field-label">Atas</label><input id="mm-1" class="tool-input" value="KETIKA KODE JALAN"/></div><div class="field-group"><label class="field-label">Bawah</label><input id="mm-2" class="tool-input" value="PADAHAL BELUM DISAVE"/></div></div>`,
          draw(im, cv, c, info, r) {
            cv.width = Math.min(800, im.width); cv.height = Math.round((cv.width / im.width) * im.height);
            c.drawImage(im, 0, 0, cv.width, cv.height);
            c.font = `900 ${Math.round(cv.width / 13)}px Impact, Bangers, sans-serif`; c.textAlign = "center"; c.lineWidth = 6; c.strokeStyle = "#000"; c.fillStyle = "#fff";
            const t = $("#mm-1", r).value.toUpperCase(), b = $("#mm-2", r).value.toUpperCase();
            c.strokeText(t, cv.width / 2, 52); c.fillText(t, cv.width / 2, 52);
            c.strokeText(b, cv.width / 2, cv.height - 22); c.fillText(b, cv.width / 2, cv.height - 22);
            info.textContent = `Ukuran canvas: ${cv.width} × ${cv.height}px`;
          },
        });
      },
    },
    {
      id: "qr-generator", name: "QR Code Generator", cat: "Generator", desc: "Ubah tautan atau teks jadi QR Code PNG siap unduh.",
      mount(ws) {
        drawCanvasCard(ws, {
          file: "qrcode.png",
          fieldsHtml: `<div class="field-group"><label class="field-label">URL / Teks</label><input id="qr-t" class="tool-input" value="https://vercel.com"/></div><div class="tool-grid-2"><div class="field-group"><label class="field-label">Warna QR</label><input type="color" id="qr-f" value="#111114"/></div><div class="field-group"><label class="field-label">Latar</label><input type="color" id="qr-b" value="#ffffff"/></div></div>`,
          draw(cv, c, r) {
            const txt = $("#qr-t", r).value || "REYDEV", fg = $("#qr-f", r).value, bg = $("#qr-b", r).value;
            cv.width = 280; cv.height = 280; c.fillStyle = bg; c.fillRect(0, 0, 280, 280);
            const im = new Image(); im.crossOrigin = "anonymous";
            im.onload = () => { c.fillStyle = bg; c.fillRect(0, 0, 280, 280); c.drawImage(im, 16, 16, 248, 248); };
            im.src = `https://api.qrserver.com/v1/create-qr-code/?size=248x248&color=${fg.slice(1)}&bgcolor=${bg.slice(1)}&data=${encodeURIComponent(txt)}`;
          },
        });
      },
    },
    {
      id: "barcode-gen", name: "Barcode Generator", cat: "Generator", desc: "Buat gambar barcode batang dari kode SKU/angka.",
      mount(ws) {
        drawCanvasCard(ws, {
          file: "barcode.png",
          fieldsHtml: `<div class="field-group"><label class="field-label">Kode SKU</label><input id="bc-t" class="tool-input" value="REYDEV-2026-01"/></div>`,
          draw(cv, c, r) {
            const val = $("#bc-t", r).value || "0000";
            cv.width = 520; cv.height = 170; c.fillStyle = "#fff"; c.fillRect(0, 0, 520, 170); c.fillStyle = "#111114";
            let x = 28;
            for (let i = 0; i < val.length && x < 485; i++) {
              const code = val.charCodeAt(i);
              for (let b = 0; b < 7; b++) { const w = (code >> b) & 1 ? 4 : 2; if (b % 2 === 0) c.fillRect(x, 22, w, 102); x += w + 2; }
            }
            c.font = "600 18px JetBrains Mono"; c.textAlign = "center"; c.fillText(val, 260, 148);
          },
        });
      },
    },
    {
      id: "pass-gen", name: "Password Generator", cat: "Generator", desc: "Generator password acak kriptografis super kuat.",
      mount(ws) {
        ws.innerHTML = `<div class="field-group"><label class="field-label">Panjang (<span id="pg-lv">16</span>)</label><input type="range" id="pg-l" min="8" max="64" value="16"/></div><div class="tool-actions-row"><label><input type="checkbox" id="pg-s" checked/> Simbol</label><button type="button" class="btn btn-blue" id="pg-g">Acak</button><button type="button" class="btn btn-glass" id="pg-c">Salin</button></div><div class="result-panel" id="pg-o"></div>`;
        const g = () => {
          const n = Number($("#pg-l", ws).value); $("#pg-lv", ws).textContent = n;
          const ch = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789" + ($("#pg-s", ws).checked ? "!@#$%^&*_-+=" : "");
          const a = new Uint32Array(n); crypto.getRandomValues(a);
          $("#pg-o", ws).textContent = Array.from(a, (x) => ch[x % ch.length]).join("");
        };
        $("#pg-l", ws).addEventListener("input", g); $("#pg-s", ws).addEventListener("change", g);
        $("#pg-g", ws).addEventListener("click", g); $("#pg-c", ws).addEventListener("click", () => copyText($("#pg-o", ws).textContent)); g();
      },
    },
    {
      id: "uuid-gen", name: "UUID v4 Batch", cat: "Generator", desc: "Buat banyak UUID v4 unik sekaligus.",
      mount(ws) {
        simpleRun(ws, {
          label: "Jumlah UUID", def: "10", copy: true, auto: true, btn: "Generate UUID",
          run(v, out) {
            const n = Math.min(50, Math.max(1, parseInt(v, 10) || 10));
            out.innerHTML = `<pre style="margin:0">${Array.from({ length: n }, () => crypto.randomUUID()).join("\n")}</pre>`;
          },
        });
      },
    },
    {
      id: "gradient-gen", name: "Wallpaper & CSS Gradient", cat: "Generator", desc: "Rancang gradien CSS & ekspor jadi PNG wallpaper.",
      mount(ws) {
        drawCanvasCard(ws, {
          file: "gradient.png",
          fieldsHtml: `<div class="tool-grid-2"><div class="field-group"><label class="field-label">Warna 1</label><input type="color" id="gr-1" value="#ffd84d"/></div><div class="field-group"><label class="field-label">Warna 2</label><input type="color" id="gr-2" value="#ec4899"/></div></div><div class="result-panel" id="gr-css"></div>`,
          draw(cv, c, r) {
            const c1 = $("#gr-1", r).value, c2 = $("#gr-2", r).value;
            cv.width = 640; cv.height = 360;
            const g = c.createLinearGradient(0, 0, 640, 360); g.addColorStop(0, c1); g.addColorStop(1, c2);
            c.fillStyle = g; c.fillRect(0, 0, 640, 360);
            $("#gr-css", r).textContent = `background: linear-gradient(135deg, ${c1}, ${c2});`;
          },
        });
      },
    },
    {
      id: "ascii-text", name: "ASCII Box Banner", cat: "Generator", desc: "Bungkus teks menjadi banner ASCII rapi untuk README/terminal.",
      mount(ws) {
        simpleRun(ws, {
          label: "Teks Banner", def: "REYDEV TOOLS", copy: true, auto: true,
          run(v, out) {
            const t = (v || "REYDEV").trim(), bar = "═".repeat(t.length + 4);
            out.innerHTML = `<pre style="margin:0">╔${bar}╗\n║  ${esc(t.toUpperCase())}  ║\n╚${bar}╝</pre>`;
          },
        });
      },
    },
    {
      id: "fancy-font", name: "Fancy Unicode Font", cat: "Generator", desc: "Ubah teks jadi gaya Unicode Bold, Italic, Monospace, Zalgo.",
      mount(ws) {
        const shift = (s, u, l) => [...s].map((ch) => {
          const c = ch.charCodeAt(0);
          if (c >= 65 && c <= 90) return String.fromCodePoint(u + c - 65);
          if (c >= 