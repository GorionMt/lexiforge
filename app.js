/* LexiForge — app.js (Parte 2: Núcleo, Estado, Multi-idioma, Vocab 1k-20k, Parênteses, IA + Offline, SRS) */
(() => {
  "use strict";

  const STORAGE_KEY = "lexiforge_state_v1";
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const todayISO = () => new Date().toISOString().slice(0, 10);
  const addDays = (iso, days) => {
    const d = new Date(iso + "T12:00:00");
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const escapeHTML = (s) =>
    String(s || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  const defaultState = () => ({
    activeLang: "en-US",
    mode: "normal",
    dailyGoal: 2,
    streak: 0,
    lastStreakDate: null,
    todayBlocks: 0,
    todayDate: todayISO(),
    tokensEstimated: 0,
    settings: {
      apiKey: "",
      model: "gemini-2.5-flash-lite"
    },
    languages: {
      "en-US": { code: "en-US", name: "Inglês (US)", level: "B1→C1", register: "neutro", vocabTier: "1k" },
      "en-GB": { code: "en-GB", name: "Inglês (UK)", level: "B1→C1", register: "neutro", vocabTier: "1k" },
      "ja-JP": { code: "ja-JP", name: "Japonês", level: "A1", register: "polido", vocabTier: "1k" }
    },
    questions: [
      {
        id: "q_en_1",
        lang: "en-US",
        level: "B1",
        skill: "precisao_gramatical",
        source_type: "book_import",
        topic: "past-continuous-vs-simple",
        prompt: "Traduza/reescreva: 'Eu estava indo para o hospital quando lembrei que tinha esquecido meu crachá.'",
        context: "Use contraste entre ação em andamento e interrupção no passado.",
        reference: "I was heading to the hospital when I remembered I had forgotten my badge.",
        upgradeC1: "I was on my way to the hospital when it hit me that I had left my badge behind.",
        needs_review: false,
        srs: { interval: 1, due: todayISO(), reps: 0, crutchCount: 0 }
      },
      {
        id: "q_en_2",
        lang: "en-US",
        level: "B2",
        skill: "reescrita_registro",
        source_type: "book_import",
        topic: "polite-email",
        prompt: "Reescreva de forma mais diplomática (e-mail profissional): 'You didn't send the file. Send it today.'",
        context: "Mantenha clareza sem soar agressivo.",
        reference: "Could you please share the file by the end of the day?",
        upgradeC1: "I don't seem to have received the file yet — would you mind sending it over before the end of the day?",
        needs_review: false,
        srs: { interval: 1, due: todayISO(), reps: 0, crutchCount: 0 }
      },
      {
        id: "q_ja_1",
        lang: "ja-JP",
        level: "A1",
        skill: "precisao_gramatical",
        source_type: "book_import",
        topic: "intro-desu",
        prompt: "Escreva em japonês (pode usar romaji): 'Eu sou estudante de medicina.'",
        context: "Forma polida com です (desu).",
        reference: "私は医学生です (Watashi wa igakusei desu).",
        upgradeC1: "医学部で医学を学んでいます (Igakubu de igaku o manande imasu).",
        needs_review: false,
        srs: { interval: 1, due: todayISO(), reps: 0, crutchCount: 0 }
      }
    ],
    vocab: [
      {
        id: "v_bank",
        lang: "en-US",
        tier: "1k",
        word: "bank",
        ipa: "/bæŋk/",
        contextSentence: "We sat on the river ___ and watched the sunset.",
        targetSenseId: "s2",
        senses: [
          { id: "s1", meaningPt: ["banco", "instituição financeira"], hint: "dinheiro/conta" },
          { id: "s2", meaningPt: ["margem", "margem de rio", "beira do rio"], hint: "rio/água" }
        ],
        srs: { interval: 1, due: todayISO() }
      },
      {
        id: "v_charge",
        lang: "en-US",
        tier: "2k",
        word: "charge",
        ipa: "/tʃɑːrdʒ/",
        contextSentence: "How much do they ___ for express delivery?",
        targetSenseId: "s1",
        senses: [
          { id: "s1", meaningPt: ["cobrar", "preço", "taxa"], hint: "valor em dinheiro" },
          { id: "s2", meaningPt: ["carregar", "bateria"], hint: "energia/celular" },
          { id: "s3", meaningPt: ["acusar", "acusação"], hint: "jurídico" }
        ],
        srs: { interval: 1, due: todayISO() }
      },
      {
        id: "v_run",
        lang: "en-US",
        tier: "1k",
        word: "run",
        ipa: "/rʌn/",
        contextSentence: "She decided to ___ her own small business.",
        targetSenseId: "s2",
        senses: [
          { id: "s1", meaningPt: ["correr"], hint: "esporte/movimento" },
          { id: "s2", meaningPt: ["gerenciar", "administrar", "tocar"], hint: "empresa/negócio" }
        ],
        srs: { interval: 1, due: todayISO() }
      },
      {
        id: "v_taberu",
        lang: "ja-JP",
        tier: "1k",
        word: "食べる (たべる)",
        ipa: "taberu",
        contextSentence: "朝ごはんを ___ (tomar/comer café da manhã).",
        targetSenseId: "s1",
        senses: [{ id: "s1", meaningPt: ["comer"], hint: "refeição" }],
        srs: { interval: 1, due: todayISO() }
      }
    ],
    logs: [], // { id, date, lang, type, itemId, prompt, answer, parens[], brackets[], certainty, verdict, topic, needs_ai_upgrade }
    streetCaptures: [],
    reverseQueue: [], // traduções reversas pendentes/geradas
    parenTracker: {}, // topic -> [dates...] para detector de "parêntese viciado"
    aiCache: {},
    shadowDoneToday: false,
    shadowPhrasesCustom: {},
  });

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch {
      return defaultState();
    }
  }

  let state = loadState();
  if (state.todayDate !== todayISO()) {
    state.todayDate = todayISO();
    state.todayBlocks = 0;
    state.shadowDoneToday = false;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      updateStorageStatus();
    } catch (e) {
      console.warn("Falha ao salvar localStorage:", e);
    }
  }

  function updateStorageStatus() {
    const el = $("#storageStatus");
    if (!el) return;
    const kb = Math.round((JSON.stringify(state).length * 2) / 1024);
    el.textContent = `Armazenamento local ativo · ~${kb} KB usados · ${state.questions.length} questões · ${state.logs.length} registros.`;
  }

  // Parser de parênteses () e colchetes []
  function parseMarkers(text) {
    const parens = [...String(text || "").matchAll(/\(([^)]+)\)/g)].map((m) => m[1].trim()).filter(Boolean);
    const brackets = [...String(text || "").matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim()).filter(Boolean);
    const clean = String(text || "").replace(/\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
    return { parens, brackets, clean };
  }

  function renderHighlight() {
    const input = $("#answerInput");
    const out = $("#editorHighlight");
    if (!input || !out) return;
    let html = escapeHTML(input.value);
    html = html.replace(/\(([^)]*)\)/g, '<span class="mark-paren">($1)</span>');
    html = html.replace(/\[([^\]]*)\]/g, '<span class="mark-bracket">[$1]</span>');
    out.innerHTML = html || '<span class="muted">Prévia em tempo real dos seus (socorros) e [perguntas]...</span>';
  }

  // TTS reutilizável
  function speak(text, lang) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang || state.activeLang;
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  }

  // Chamada opcional à Gemini API com cache e contagem estimada de tokens
  async function callGeminiJSON(systemPrompt, userPrompt, cacheKey) {
    if (cacheKey && state.aiCache[cacheKey]) {
      return { ...state.aiCache[cacheKey], fromCache: true };
    }
    const apiKey = (state.settings.apiKey || "").trim();
    if (!apiKey) throw new Error("NO_API_KEY");

    const model = state.settings.model || "gemini-2.5-flash-lite";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.25 }
    };

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    const data = await res.json();
    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const est = Math.round((systemPrompt.length + userPrompt.length + txt.length) / 4);
    state.tokensEstimated += est;
    $("#tokenEstimate").textContent = String(state.tokensEstimated);

    const parsed = JSON.parse(txt);
    if (cacheKey) state.aiCache[cacheKey] = parsed;
    saveState();
    return parsed;
  }

  // Ofensiva por mérito
  function registerStudyCredit() {
    const today = todayISO();
    if (state.todayDate !== today) {
      state.todayDate = today;
      state.todayBlocks = 0;
    }
    state.todayBlocks += 1;
    if (state.lastStreakDate !== today) {
      const yesterday = addDays(today, -1);
      if (state.lastStreakDate === yesterday) state.streak += 1;
      else state.streak = 1;
      state.lastStreakDate = today;
    }
    saveState();
    renderToday();
  }

  // Detector de "parêntese viciado" (3+ dias distintos com dúvida no mesmo tópico)
  function trackParenHabit(topic, count) {
    if (!count || !topic) return;
    if (!state.parenTracker[topic]) state.parenTracker[topic] = [];
    const today = todayISO();
    if (!state.parenTracker[topic].includes(today)) {
      state.parenTracker[topic].push(today);
    }
  }

  function getAddictedParenTopics() {
    return Object.entries(state.parenTracker)
      .filter(([, dates]) => dates.length >= 3)
      .map(([topic, dates]) => ({ topic, days: dates.length }));
  }

  // Repetição espaçada com penalidade por "muleta"
  function applySRS(q, outcome, crutchCount) {
    if (!q.srs) q.srs = { interval: 1, due: todayISO(), reps: 0, crutchCount: 0 };
    q.srs.reps += 1;
    q.srs.crutchCount = crutchCount;
    let nextInterval = q.srs.interval || 1;

    if (outcome === "erro") {
      nextInterval = 1;
    } else if (crutchCount >= 2) {
      nextInterval = Math.max(1, Math.round(nextInterval * 0.8)); // penalidade por muleta
    } else if (crutchCount === 1) {
      nextInterval = Math.max(1, Math.round(nextInterval * 1.2));
    } else {
      nextInterval = Math.min(30, Math.round(nextInterval * 2.1));
    }
    q.srs.interval = nextInterval;
    q.srs.due = addDays(todayISO(), nextInterval);
  }

  // UI — Tabs
  function switchTab(tabId) {
    $$(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
    $$(".panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tabId}`));
  }

  // UI — Idiomas
  function renderLangSelect() {
    const sel = $("#langSelect");
    sel.innerHTML = Object.values(state.languages)
      .map((l) => `<option value="${l.code}" ${l.code === state.activeLang ? "selected" : ""}>${l.name} (${l.level})</option>`)
      .join("");
    const active = state.languages[state.activeLang];
    $("#activeLangLabel").textContent = `${active.code} · ${active.level}`;
  }

  // UI — Hoje / Cobrança
  function renderToday() {
    $("#streakCount").textContent = String(state.streak);
    $("#tokenEstimate").textContent = String(state.tokensEstimated);
    $("#modeSelect").value = state.mode;
    $("#dailyGoalInput").value = state.dailyGoal;

    const langQs = state.questions.filter((q) => q.lang === state.activeLang);
    const dueCount = langQs.filter((q) => (q.srs?.due || todayISO()) <= todayISO()).length;
    const pendingParens = state.logs.filter((l) => l.lang === state.activeLang && l.parens?.length > 0).length;

    $("#todayStats").innerHTML = `
      <div class="stat"><strong>${state.todayBlocks}/${state.dailyGoal}</strong><span class="muted">blocos hoje</span></div>
      <div class="stat"><strong>${dueCount}</strong><span class="muted">revisões devidas</span></div>
      <div class="stat"><strong>${pendingParens}</strong><span class="muted">travas com ()</span></div>
      <div class="stat"><strong>${state.reverseQueue.length}</strong><span class="muted">trad. reversas</span></div>
    `;

    const alerts = [];
    const addicted = getAddictedParenTopics();
    addicted.forEach((a) => alerts.push(`<li><strong>Parêntese viciado:</strong> "${escapeHTML(a.topic)}" apareceu em ${a.days} dias — abra uma micro-trilha de 3 passos.</li>`));
    if (state.mode === "correria") alerts.push(`<li><strong>Modo Correria ativo:</strong> foque só nas travas e copie o relatório semanal.</li>`);
    if (!state.shadowDoneToday) alerts.push(`<li><strong>Shadowing pendente:</strong> faça 1 ciclo A/B hoje na aba Shadowing.</li>`);
    if (!alerts.length) alerts.push(`<li>Tudo em dia! Bora manter a ofensiva com 1 bloco focado.</li>`);
    $("#alertsList").innerHTML = alerts.join("");

    const sc = $("#streetCaptureList");
    sc.innerHTML = state.streetCaptures.length
      ? state.streetCaptures.slice().reverse().slice(0, 8).map((c) => `<div><strong>${escapeHTML(c.term)}</strong> <span class="muted">· ${escapeHTML(c.ctx || "sem contexto")} (${c.date})</span></div>`).join("")
      : `<div class="muted">Nenhuma dúvida de rua capturada ainda. Use o botão roxo "+ Dúvida de rua" no topo.</div>`;
  }

  // UI — Estúdio de Questão
  let qIndex = 0;
  let currentCertainty = "certeza";
  let blindMode = false;

  function activeQuestions() {
    const list = state.questions.filter((q) => q.lang === state.activeLang);
    return list.length ? list : state.questions;
  }

  function renderStudio() {
    const list = activeQuestions();
    if (qIndex >= list.length) qIndex = 0;
    const q = list[qIndex];
    if (!q) return;
    $("#qSourceBadge").textContent = q.source_type;
    $("#qMetaBadge").textContent = `${q.level} · ${q.topic}`;
    $("#qPrompt").textContent = blindMode ? `[Reconstrução às cegas] Tema: ${q.topic}` : q.prompt;
    $("#qContext").textContent = blindMode ? "Escreva do zero sem ver o enunciado completo." : (q.context || "");
    renderHighlight();
  }

  async function gradeCurrent(useAI) {
    const list = activeQuestions();
    const q = list[qIndex];
    if (!q) return;
    const raw = $("#answerInput").value.trim();
    if (!raw) return;

    const { parens, brackets, clean } = parseMarkers(raw);
    const card = $("#feedbackCard");
    card.classList.remove("hidden");
    $("#feedbackDeep").classList.add("hidden");

    let verdict = "Funciona com ressalvas";
    let parenHtml = parens.length || brackets.length
      ? `<strong>Parênteses / Dúvidas detectados:</strong> ${escapeHTML([...parens, ...brackets].join(" · "))}`
      : `<strong>Sem muletas:</strong> resposta limpa sem parênteses.`;
    let diagHtml = `<strong>Referência:</strong> ${escapeHTML(q.reference || "—")}`;
    let upgradeHtml = q.upgradeC1 ? `<strong>Upgrade B2→C1:</strong> ${escapeHTML(q.upgradeC1)}` : "";
    let deepText = "Dica: compare sua estrutura principal com a referência e reescreva sem olhar em 24h.";
    let outcome = "parcial";

    if (useAI) {
      try {
        $("#feedbackVerdict").textContent = "Consultando IA...";
        const cacheKey = `${state.activeLang}|${q.id}|${raw}`;
        const sys = `Você é um tutor rigoroso de ${state.activeLang}. Responda SOMENTE JSON: {"verdict":"Funciona|Funciona com ressalvas|Quebra o sentido","parenthetical_answers":"resposta curta em PT para () e []","diagnosis":"causa real do erro em PT","upgrade_c1":"1 reescrita mais natural","deep_why":"explicação detalhada em PT","outcome":"acerto|parcial|erro"}`;
        const usr = `Questão: ${q.prompt}\nReferência: ${q.reference}\nResposta do aluno: ${raw}`;
        const ai = await callGeminiJSON(sys, usr, cacheKey);
        verdict = ai.verdict || verdict;
        parenHtml = `<strong>Resolução () e []:</strong> ${escapeHTML(ai.parenthetical_answers || "Sem dúvidas pendentes.")}`;
        diagHtml = `<strong>Diagnóstico:</strong> ${escapeHTML(ai.diagnosis || "—")}`;
        upgradeHtml = `<strong>Upgrade B2→C1:</strong> ${escapeHTML(ai.upgrade_c1 || q.upgradeC1 || "—")}`;
        deepText = ai.deep_why || deepText;
        outcome = ai.outcome || "parcial";
      } catch (err) {
        diagHtml = `<strong>Modo offline/fallback:</strong> ${err.message === "NO_API_KEY" ? "Configure sua chave Gemini em 'IA & Backup' ou copie o relatório." : "Erro de rede/API (" + err.message + ")."}<br/>Referência: ${escapeHTML(q.reference || "—")}`;
      }
    } else {
      const lowerClean = clean.toLowerCase();
      const lowerRef = (q.reference || "").toLowerCase();
      if (lowerClean && lowerRef && lowerClean === lowerRef.replace(/[.,?!]/g, "")) {
        verdict = parens.length ? "Funciona (mas usou muleta)" : "Funciona";
        outcome = parens.length ? "parcial" : "acerto";
      } else {
        verdict = "Registrado (pré-avaliação offline)";
        outcome = parens.length || currentCertainty === "travei" ? "erro" : "parcial";
      }
    }

    $("#feedbackVerdict").textContent = verdict;
    $("#feedbackParens").innerHTML = parenHtml;
    $("#feedbackDiag").innerHTML = diagHtml;
    $("#feedbackUpgrade").innerHTML = upgradeHtml;
    $("#feedbackDeep").textContent = deepText;

    // Salva log sem latência + fila de tradução reversa local
    state.logs.push({
      id: "log_" + Date.now(),
      date: todayISO(),
      lang: state.activeLang,
      type: "question",
      itemId: q.id,
      topic: q.topic,
      prompt: q.prompt,
      answer: raw,
      parens,
      brackets,
      certainty: currentCertainty,
      verdict,
      needs_ai_upgrade: !useAI
    });

    if (outcome === "erro" || parens.length > 0) {
      state.reverseQueue.push({
        id: "rev_" + Date.now(),
        date: todayISO(),
        lang: state.activeLang,
        topic: q.topic,
        ptHint: q.prompt,
        targetRef: q.reference,
        needs_ai_upgrade: true
      });
    }

    trackParenHabit(q.topic, parens.length + brackets.length);
    applySRS(q, outcome, parens.length + brackets.length);
    registerStudyCredit();
  }

  // UI — Vocabulário 1k–20k com múltiplos sentidos
  let vIndex = 0;
  function renderVocab() {
    const tier = $("#vocabTierSelect").value;
    const mode = $("#vocabModeSelect").value;
    const pool = state.vocab.filter((v) => v.lang === state.activeLang && v.tier === tier);
    const items = pool.length ? pool : state.vocab.filter((v) => v.lang === state.activeLang);
    const area = $("#vocabCardArea");
    if (!items.length) {
      area.innerHTML = `<p class="muted">Sem palavras cadastradas para ${state.activeLang} nessa faixa.</p>`;
      return;
    }
    if (vIndex >= items.length) vIndex = 0;
    const v = items[vIndex];
    const targetSense = v.senses.find((s) => s.id === v.targetSenseId) || v.senses[0];

    let promptHtml = "";
    if (mode === "audio-target" || mode === "audio-pt") {
      promptHtml = `<button class="btn btn-secondary" id="btnVocabPlay" type="button">🔊 Ouvir palavra (sem escrita)</button>`;
    } else if (mode === "pt-target") {
      promptHtml = `<p class="quote">${escapeHTML(targetSense.meaningPt[0])} <span class="muted">(${escapeHTML(targetSense.hint)})</span></p>`;
    } else {
      promptHtml = `<p class="quote">${escapeHTML(v.word)} <span class="muted">${escapeHTML(v.ipa || "")}</span></p>`;
    }

    area.innerHTML = `
      <div class="callout">
        <span class="badge">${v.tier}</span>
        <p class="mt">${promptHtml}</p>
        <p class="muted">Contexto: ${escapeHTML(v.contextSentence)}</p>
        <div class="row gap wrap mt">
          <input id="vocabAnswerInput" type="text" placeholder="Digite sua resposta..." style="flex:1; min-width:200px;" />
          <button id="btnVocabCheck" class="btn btn-primary" type="button">Avaliar contexto</button>
          <button id="btnVocabNext" class="btn btn-ghost" type="button">Próxima →</button>
        </div>
        <div id="vocabResult" class="mt"></div>
      </div>
    `;

    const playBtn = $("#btnVocabPlay");
    if (playBtn) playBtn.onclick = () => speak(v.word, v.lang);
    $("#btnVocabNext").onclick = () => { vIndex = (vIndex + 1) % items.length; renderVocab(); };
   $("#btnVocabCheck").onclick = () => {
      const ans = $("#vocabAnswerInput").value.trim().toLowerCase();
      const res = $("#vocabResult");
      if (!ans) return;
      const isTargetMode = mode === "audio-target" || mode === "pt-target";
      if (isTargetMode) {
        const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
        const ansNorm = norm(ans);
        const wordBase = norm(v.word.split(" ")[0]);
        const wordFull = norm(v.word);
        const ipaParts = String(v.ipa || "")
          .split("|")
          .map((p) => norm(p))
          .filter(Boolean);

        const isExact = ansNorm === wordBase || ansNorm === wordFull;
        const isJaReading = v.lang === "ja-JP" && ipaParts.includes(ansNorm);
        const ok = isExact || isJaReading;

        if (ok && isJaReading && !isExact) {
          res.innerHTML = `<div class="verdict">Acerto (leitura/kana/romaji) — revise o kanji: ${escapeHTML(v.word)}</div>`;
        } else {
          res.innerHTML = ok
            ? `<div class="verdict">Acerto pleno! (${escapeHTML(v.word)})</div>`
            : `<div class="verdict">Erro - esperado: ${escapeHTML(v.word)}</div>`;
        }
      } else {
        const hitTarget = targetSense.meaningPt.some((m) => m.toLowerCase() === ans);
        const hitOther = v.senses.some((s) => s.id !== targetSense.id && s.meaningPt.some((m) => m.toLowerCase() === ans));
        if (hitTarget) res.innerHTML = `<div class="verdict">Acerto pleno no contexto!</div>`;
        else if (hitOther) res.innerHTML = `<div class="verdict">Acerto parcial / fora do contexto atual – esse sentido existe em "${escapeHTML(v.word)}", mas aqui o foco era: ${escapeHTML(targetSense.meaningPt[0])}</div>`;
        else res.innerHTML = `<div class="verdict">Erro – sentido neste contexto: ${escapeHTML(targetSense.meaningPt.join(", "))}</div>`;
      }
      state.logs.push({
        id: "vlog_" + Date.now(),
        date: todayISO(),
        lang: state.activeLang,
        type: "vocab",
        topic: `vocab-${v.tier}`,
        prompt: `${v.word} (${v.contextSentence})`,
        answer: ans,
        parens: [],
        brackets: [],
        certainty: "certeza",
        verdict: res.textContent.trim(),
        needs_ai_upgrade: false
      });
      saveState();
    };
  }

  // Export API interna para o modules.js (Parte 3)
  window.LexiForge = {
    getState: () => state,
    saveState,
    todayISO,
    escapeHTML,
    speak,
    parseMarkers,
    callGeminiJSON,
    registerStudyCredit,
    renderLangSelect,
    renderToday,
    renderStudio,
    renderVocab,
    switchTab
  };

  // Eventos iniciais
  function bindCore() {
    $$(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
    $("#langSelect").addEventListener("change", (e) => {
      state.activeLang = e.target.value;
      saveState();
      renderLangSelect();
      renderToday();
      renderStudio();
      renderVocab();
    });
    $("#modeSelect").addEventListener("change", (e) => { state.mode = e.target.value; saveState(); renderToday(); });
    $("#dailyGoalInput").addEventListener("change", (e) => { state.dailyGoal = Number(e.target.value) || 2; saveState(); renderToday(); });
    $("#btnStartBlock").addEventListener("click", () => switchTab("studio"));
    $("#btnTravasOnly").addEventListener("click", () => switchTab("reports"));
    $("#btnRescueStreak").addEventListener("click", () => {
      alert("Resgate condicionado: conclua 1 revisão de erro antigo no Estúdio ou 1 shadowing para selar a ofensiva.");
      switchTab("studio");
    });

    $("#answerInput").addEventListener("input", renderHighlight);
    $$("[data-insert]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ta = $("#answerInput");
        const token = btn.dataset.insert;
        ta.value += (ta.value && !ta.value.endsWith(" ") ? " " : "") + token;
        ta.focus();
        renderHighlight();
      });
    });
    $$("#certaintyGroup .btn-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("#certaintyGroup .btn-chip").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        currentCertainty = btn.dataset.cert;
      });
    });

    $("#btnSpeakPrompt").addEventListener("click", () => speak(activeQuestions()[qIndex]?.reference || activeQuestions()[qIndex]?.prompt || "", state.activeLang));
    $("#btnToggleBlind").addEventListener("click", () => { blindMode = !blindMode; renderStudio(); });
    $("#btnPrevQ").addEventListener("click", () => { qIndex = (qIndex - 1 + activeQuestions().length) % activeQuestions().length; renderStudio(); });
    $("#btnNextQ").addEventListener("click", () => { qIndex = (qIndex + 1) % activeQuestions().length; renderStudio(); });
    $("#btnGradeLocal").addEventListener("click", () => gradeCurrent(false));
    $("#btnGradeAI").addEventListener("click", () => gradeCurrent(true));
    $("#btnWhyWrong").addEventListener("click", () => $("#feedbackDeep").classList.toggle("hidden"));
    $("#btnCompareBeforeAfter").addEventListener("click", () => {
      const q = activeQuestions()[qIndex];
      const hist = state.logs.filter((l) => l.itemId === q?.id);
      if (!hist.length) return alert("Ainda não há histórico para esta questão.");
      const first = hist[0];
      const last = hist[hist.length - 1];
      alert(`ANTES (${first.date}): ${first.answer}\n\nDEPOIS (${last.date}): ${last.answer}`);
    });
    $("#btnGenVariation").addEventListener("click", async () => {
      const q = activeQuestions()[qIndex];
      try {
        const ai = await callGeminiJSON(
          `Crie 1 exercício equivalente testando a mesma regra (${q.topic}) em ${q.lang}. Retorne JSON: {"prompt":"","context":"","reference":"","upgradeC1":""}`,
          `Original: ${q.prompt}`
        );
        state.questions.push({
          id: "q_ai_" + Date.now(),
          lang: q.lang, level: q.level, skill: q.skill,
          source_type: "ai_variation", topic: q.topic,
          prompt: ai.prompt, context: ai.context, reference: ai.reference, upgradeC1: ai.upgradeC1,
          needs_review: false, srs: { interval: 1, due: todayISO(), reps: 0, crutchCount: 0 }
        });
        saveState();
        alert("Variação criada e adicionada ao banco!");
      } catch {
        alert("Para gerar variações automáticas, adicione sua chave Gemini em 'IA & Backup'.");
      }
    });

    $("#vocabTierSelect").addEventListener("change", () => { vIndex = 0; renderVocab(); });
    $("#vocabModeSelect").addEventListener("change", renderVocab);

    // Captura relâmpago (Dúvida de rua)
    const dlg = $("#quickCaptureDialog");
    $("#btnQuickCapture").addEventListener("click", () => dlg.showModal());
    $("#btnCancelQuickCapture").addEventListener("click", () => dlg.close());
    $("#btnSaveQuickCapture").addEventListener("click", () => {
      const term = $("#quickTerm").value.trim();
      const ctx = $("#quickCtx").value.trim();
      if (!term) return alert("Digite a expressão ou palavra.");
      state.streetCaptures.push({ id: "sc_" + Date.now(), date: todayISO(), term, ctx });
      $("#quickTerm").value = "";
      $("#quickCtx").value = "";
      saveState();
      renderToday();
      dlg.close();
    });

    // Configurações & Backup
    $("#apiKeyInput").value = state.settings.apiKey || "";
    $("#modelSelect").value = state.settings.model || "gemini-2.5-flash-lite";
    $("#btnSaveSettings").addEventListener("click", () => {
      state.settings.apiKey = $("#apiKeyInput").value.trim();
      state.settings.model = $("#modelSelect").value;
      saveState();
      alert("Configurações salvas localmente.");
    });
    $("#btnClearCache").addEventListener("click", () => {
      state.aiCache = {};
      saveState();
      alert("Cache de IA limpo.");
    });
    $("#btnExportBackup").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `lexiforge-backup-${todayISO()}.json`;
      a.click();
    });
    $("#restoreFileInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          state = { ...defaultState(), ...JSON.parse(reader.result) };
          saveState();
          renderLangSelect(); renderToday(); renderStudio(); renderVocab();
          alert("Backup restaurado com sucesso!");
        } catch {
          alert("Arquivo JSON inválido.");
        }
      };
      reader.readAsText(file);
    });

   if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    // + Adicionar Nova Língua (lista pronta)
    const btnAddLang = $("#btnAddLanguage");
    if (btnAddLang) {
      btnAddLang.addEventListener("click", () => {
        const [code, name] = $("#newLangPreset").value.split("|");
        const level = $("#newLangLevel").value;
        state.languages[code] = { code, name, level, register: "neutro", vocabTier: "1k" };
        state.activeLang = code;
        saveState();
        renderLangSelect();
        renderToday();
        renderStudio();
        renderVocab();
        alert(`Língua "${name}" (${level}) adicionada e ativada!`);
      });
    }
    // Importar Vocabulário JSON (1k-20k)
    const btnImpVocab = $("#btnImportVocab");
    if (btnImpVocab) {
      btnImpVocab.addEventListener("click", () => {
        const raw = $("#vocabImportInput").value.trim();
        if (!raw) return alert("Cole o array JSON de palavras.");
        try {
          const arr = JSON.parse(raw);
          const list = Array.isArray(arr) ? arr : [arr];
          let added = 0;
          list.forEach((v, i) => {
            if (!v.word || !v.senses) return;
            state.vocab.push({
              id: v.id || `v_imp_${Date.now()}_${i}`,
              lang: v.lang || state.activeLang,
              tier: v.tier || "1k",
              word: v.word,
              ipa: v.ipa || "",
              contextSentence: v.contextSentence || `Use "${v.word}" em uma frase.`,
              targetSenseId: v.targetSenseId || v.senses[0]?.id || "s1",
              senses: v.senses,
              srs: { interval: 1, due: todayISO() }
            });
            added++;
          });
          $("#vocabImportInput").value = "";
          saveState();
          renderVocab();
          alert(`${added} palavra(s) importada(s) para o vocabulário!`);
        } catch {
          alert("JSON inválido. Confira se copiou do '[' até o ']'.");
        }
      });
    }
  // Forçar atualização (limpa cache/SW sem apagar localStorage)
    const btnUpd = $("#btnForceUpdate");
    if (btnUpd) {
      btnUpd.addEventListener("click", async () => {
        if ("serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        location.reload();
    });
  }
}

bindCore();
renderLangSelect();
renderToday();
renderStudio();
renderVocab();
updateStorageStatus();
})();