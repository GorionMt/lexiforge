/* LexiForge — modules.js (Parte 3: Shadowing A/B, Diário & Cenários, Importador PDF/OCR, Relatórios & Tradução Reversa em Lote) */
(() => {
  "use strict";

  const LF = window.LexiForge;
  if (!LF) {
    console.error("LexiForge core (app.js) não carregado.");
    return;
  }

  const $ = (sel) => document.querySelector(sel);
  const { getState, saveState, todayISO, escapeHTML, speak, parseMarkers, callGeminiJSON, registerStudyCredit, renderToday, renderStudio } = LF;

  /* =========================================================
     1. SHADOWING OBRIGATÓRIO (TTS + MediaRecorder + A/B + STT)
     ========================================================= */
  const SHADOW_PHRASES = {
    "en-US": [
      "I was heading to the hospital when it hit me that I had left my badge behind.",
      "Could you please share the updated file before the end of the day?",
      "If I had known about the delay, I would have left twenty minutes earlier.",
      "To be completely honest, this sounds much more natural than a literal translation."
    ],
    "en-GB": [
      "Would you mind popping that over to me by half past four?",
      "I'm afraid I haven't quite got my head around that explanation yet.",
      "Shall we grab a quick coffee before the next lecture starts?"
    ],
    "ja-JP": [
      "すみません、もう一度ゆっくり言っていただけますか。",
      "毎日少しずつ日本語を勉強しています。"
    ]
  };

  let mediaRecorder = null;
  let audioChunks = [];
  let userAudioURL = null;
  let heardRef = false;
  let recordedUser = false;
  let comparedAB = false;

  function pickShadowPhrase() {
    const state = getState();
    const custom = (state.shadowPhrasesCustom && state.shadowPhrasesCustom[state.activeLang]) || [];
    const fallback = SHADOW_PHRASES[state.activeLang] || SHADOW_PHRASES["en-US"];
    const list = custom.length ? custom : fallback;
    const phrase = list[Math.floor(Math.random() * list.length)];
    const el = $("#shadowPhrase");
    if (el) el.textContent = phrase;
    heardRef = false;
    recordedUser = false;
    comparedAB = false;
    updateShadowButtons();
  }

  function updateShadowButtons() {
    const btnPlayAB = $("#btnShadowPlayAB");
    const btnCheck = $("#btnShadowCheck");
    if (btnPlayAB) btnPlayAB.disabled = !(heardRef && recordedUser);
    if (btnCheck) btnCheck.disabled = !(heardRef && recordedUser && comparedAB);
  }

  function bindShadowing() {
    const btnRef = $("#btnShadowRef");
    const btnRec = $("#btnShadowRec");
    const btnStop = $("#btnShadowStop");
    const btnAB = $("#btnShadowPlayAB");
    const btnCheck = $("#btnShadowCheck");
    const userAudioEl = $("#shadowAudioUser");
    const transcriptEl = $("#shadowTranscript");

    if (!btnRef) return;
    pickShadowPhrase();

    btnRef.addEventListener("click", () => {
      const state = getState();
      const phrase = $("#shadowPhrase").textContent;
      speak(phrase, state.activeLang);
      heardRef = true;
      updateShadowButtons();
    });

    btnRec.addEventListener("click", async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Seu navegador não suporta gravação local de microfone. Teste no Chrome/Edge via Live Server ou HTTPS.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunks.push(e.data);
        };
        mediaRecorder.onstop = () => {
          const blob = new Blob(audioChunks, { type: "audio/webm" });
          if (userAudioURL) URL.revokeObjectURL(userAudioURL);
          userAudioURL = URL.createObjectURL(blob);
          userAudioEl.src = userAudioURL;
          userAudioEl.classList.remove("hidden");
          recordedUser = true;
          updateShadowButtons();
          stream.getTracks().forEach((t) => t.stop());
        };
        mediaRecorder.start();
        btnRec.disabled = true;
        btnStop.disabled = false;

        // Apoio visual opcional com Speech-to-Text do navegador (não bloqueia nada se falhar)
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
          const rec = new SpeechRecognition();
          rec.lang = getState().activeLang;
          rec.interimResults = false;
          rec.maxAlternatives = 1;
          rec.onresult = (ev) => {
            const said = ev.results?.[0]?.[0]?.transcript || "";
            transcriptEl.classList.remove("hidden");
            transcriptEl.innerHTML = `<strong>Transcrição de apoio (STT):</strong> ${escapeHTML(said)}<br><span class="muted">Use apenas como apoio visual — seu ouvido comparando A/B é o juiz real.</span>`;
          };
          rec.onerror = () => {};
          try { rec.start(); } catch {}
        }
      } catch (err) {
        alert("Permissão de microfone negada ou indisponível: " + err.message);
      }
    });

    btnStop.addEventListener("click", () => {
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
      }
      btnRec.disabled = false;
      btnStop.disabled = true;
    });

    btnAB.addEventListener("click", () => {
      const state = getState();
      const phrase = $("#shadowPhrase").textContent;
      // 1) Toca referência; 2) em seguida toca a gravação do usuário
      speak(phrase, state.activeLang);
      setTimeout(() => {
        if (userAudioURL) {
          userAudioEl.currentTime = 0;
          userAudioEl.play().catch(() => {});
        }
        comparedAB = true;
        updateShadowButtons();
      }, Math.min(4500, Math.max(1800, phrase.length * 65)));
    });

    btnCheck.addEventListener("click", () => {
      const state = getState();
      state.shadowDoneToday = true;
      state.logs.push({
        id: "sh_" + Date.now(),
        date: todayISO(),
        lang: state.activeLang,
        type: "shadowing",
        topic: "shadowing-ab",
        prompt: $("#shadowPhrase").textContent,
        answer: "[gravação local concluída + comparação A/B]",
        parens: [],
        brackets: [],
        certainty: "certeza",
        verdict: "Shadowing concluído",
        needs_ai_upgrade: false
      });
      saveState();
      registerStudyCredit();
      alert("Shadowing concluído e registrado na sua ofensiva!");
      pickShadowPhrase();
    }); // <-- linha 173 do seu print

    const btnNextPhrase = $("#btnShadowNextPhrase");
    if (btnNextPhrase) btnNextPhrase.addEventListener("click", pickShadowPhrase);

    const btnGenAI = $("#btnShadowGenAI");
    if (btnGenAI) {
      btnGenAI.addEventListener("click", async () => {
        const state = getState();
        const lang = state.activeLang;
        const level = state.languages[lang]?.level || "A1";
        btnGenAI.disabled = true;
        btnGenAI.textContent = "Gerando...";
        try {
          const ai = await callGeminiJSON(
            `Gere 8 frases naturais e úteis do dia a dia para treino de shadowing em ${lang}, nível ${level}. Retorne SOMENTE JSON: {"phrases":["frase 1","frase 2"]}`,
            `Idioma: ${lang}, Nível: ${level}`
          );
          if (ai.phrases?.length) {
            if (!state.shadowPhrasesCustom) state.shadowPhrasesCustom = {};
            state.shadowPhrasesCustom[lang] = ai.phrases;
            saveState();
            pickShadowPhrase();
            alert(`${ai.phrases.length} frases de shadowing geradas para ${lang} e salvas offline!`);
          }
        } catch (e) {
          alert(`Não foi possível gerar agora (${e.message}). Verifique sua chave Gemini em 'IA & Backup'.`);
        } finally {
          btnGenAI.disabled = false;
          btnGenAI.textContent = "Gerar frases (IA)";
        }
      });
    }
  } // <-- linha 174 do seu print

  /* =========================================================
     2. DIÁRIO ALEATÓRIO & ROTEIROS HIPOTÉTICOS ENCADEADOS
     ========================================================= */
  const DIARY_PROMPTS = {
    cotidiano: [
      "O que você comeu hoje? O que achou do sabor e se teria mudado alguma coisa?",
      "Como está o clima hoje onde você mora e como isso afetou sua energia?",
      "Descreva 3 coisas que você precisa resolver hoje em ordem de prioridade.",
      "Conte um pequeno imprevisto que aconteceu esta semana e como você lidou com ele.",
      "Se você pudesse escolher qualquer lugar para descansar por 2 horas agora, onde seria e por quê?"
    ],
    hipotetico: [
      "[Padaria — Etapa 1 a 4] Você entra numa padaria e quer 5 pães franceses e 1 café. Peça com educação, pergunte se tem opção sem açúcar, pague no cartão e peça uma sacola no final.",
      "[Transporte] Você perdeu o ônibus e está atrasado 10 minutos para um compromisso importante. Explique o atraso, pergunte qual é a próxima linha/rota e agradeça.",
      "[Atendimento / Devolução] Um produto que você comprou veio com defeito na embalagem. Descreva o problema com firmeza e educação, peça troca ou reembolso e confirme o prazo.",
      "[Restaurante] O pedido chegou errado (veio com um ingrediente que você pediu para tirar). Chame o garçom, explique sem ser grosso e confirme quando o prato certo chega."
    ]
  };

  function bindDiary() {
    const cat = $("#diaryCategory");
    const txt = $("#diaryPromptText");
    const ans = $("#diaryAnswer");
    const btnNew = $("#btnNewPrompt");
    const btnCopy = $("#btnCopyQA");
    const btnAI = $("#btnDiaryGradeAI");
    const fb = $("#diaryFeedback");

    if (!cat) return;

    const loadPrompt = () => {
      const list = DIARY_PROMPTS[cat.value] || DIARY_PROMPTS.cotidiano;
      txt.textContent = list[Math.floor(Math.random() * list.length)];
      fb.classList.add("hidden");
    };

    loadPrompt();
    cat.addEventListener("change", loadPrompt);
    btnNew.addEventListener("click", loadPrompt);

    btnCopy.addEventListener("click", async () => {
      const state = getState();
      const raw = ans.value.trim();
      if (!raw) return alert("Escreva sua resposta primeiro.");
      const { parens, brackets } = parseMarkers(raw);
      const formatted = [
        `Idioma alvo: ${state.activeLang} (${state.languages[state.activeLang]?.level || "B1"})`,
        `Categoria: ${cat.value}`,
        `Pergunta/Cenário: ${txt.textContent}`,
        `Minha resposta: ${raw}`,
        parens.length ? `Dúvidas/socorros (): ${parens.join(" | ")}` : "Dúvidas (): nenhuma",
        brackets.length ? `Perguntas diretas []: ${brackets.join(" | ")}` : "",
        "",
        "Por favor, corrija minha resposta com: 1) veredito rápido, 2) resolução dos parênteses, 3) diagnóstico dos erros e 4) versão mais natural."
      ].filter(Boolean).join("\n");

      try {
        await navigator.clipboard.writeText(formatted);
        fb.classList.remove("hidden");
        fb.textContent = "Pergunta + resposta copiadas! É só colar em qualquer IA externa.";
      } catch {
        prompt("Copie manualmente:", formatted);
      }

      state.logs.push({
        id: "dia_" + Date.now(),
        date: todayISO(),
        lang: state.activeLang,
        type: "diary",
        topic: cat.value,
        prompt: txt.textContent,
        answer: raw,
        parens,
        brackets,
        certainty: "certeza",
        verdict: "Copiado para IA externa",
        needs_ai_upgrade: true
      });
      saveState();
      registerStudyCredit();
    });

    btnAI.addEventListener("click", async () => {
      const state = getState();
      const raw = ans.value.trim();
      if (!raw) return alert("Escreva sua resposta primeiro.");
      const { parens, brackets } = parseMarkers(raw);
      fb.classList.remove("hidden");
      fb.textContent = "Corrigindo com IA...";
      try {
        const ai = await callGeminiJSON(
          `Corrija o diário/cenário em ${state.activeLang}. Responda JSON: {"verdict":"","parenthetical_answers":"","diagnosis":"","natural_version":""}`,
          `Cenário: ${txt.textContent}\nResposta: ${raw}`
        );
        fb.innerHTML = `<strong>${escapeHTML(ai.verdict)}</strong><br><strong>Parênteses:</strong> ${escapeHTML(ai.parenthetical_answers || "—")}<br><strong>Diagnóstico:</strong> ${escapeHTML(ai.diagnosis || "—")}<br><strong>Versão natural:</strong> ${escapeHTML(ai.natural_version || "—")}`;
        state.logs.push({
          id: "dia_" + Date.now(),
          date: todayISO(),
          lang: state.activeLang,
          type: "diary",
          topic: cat.value,
          prompt: txt.textContent,
          answer: raw,
          parens,
          brackets,
          certainty: "certeza",
          verdict: ai.verdict || "Corrigido via IA",
          needs_ai_upgrade: false
        });
        saveState();
        registerStudyCredit();
      } catch (e) {
        fb.textContent = `Sem API disponível (${e.message}). Use o botão "Copiar Pergunta + Resposta" (custo R$ 0).`;
      }
    });
  }

  /* =========================================================
     3. IMPORTADOR DE PDF / LOTE COM LIMPEZA OCR E FILA DE TRIAGEM
     ========================================================= */
  let pendingImport = [];

  function normalizeOCRText(raw) {
    return raw
      .replace(/\r/g, "")
      .replace(/-\n/g, "") // junta palavra quebrada com hífen
      .replace(/_{2,}/g, "___") // padroniza lacunas
      .replace(/\(\s*\d+\s*\)/g, "___") // converte (1), (2) em lacuna padrão
      .replace(/[ \t]+/g, " ")
      .trim();
  }

  function parseImportBatch(rawText) {
    const state = getState();
    const cleaned = normalizeOCRText(rawText);
    const items = [];

    // Tenta JSON primeiro
    if (cleaned.startsWith("[") || cleaned.startsWith("{")) {
      try {
        const parsed = JSON.parse(cleaned);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        arr.forEach((q, i) => {
          const needsReview = !q.prompt || !q.reference;
          items.push({
            id: "imp_" + Date.now() + "_" + i,
            lang: q.lang || state.activeLang,
            level: q.level || "B1",
            skill: q.skill || "precisao_gramatical",
            source_type: "book_import",
            topic: q.topic || "lote-importado",
            prompt: String(q.prompt || "").trim(),
            context: String(q.context || "").trim(),
            reference: String(q.reference || "").trim(),
            upgradeC1: String(q.upgradeC1 || "").trim(),
            needs_review: needsReview,
            srs: { interval: 1, due: todayISO(), reps: 0, crutchCount: 0 }
          });
        });
        return items;
      } catch {
        // segue para parser de texto bruto
      }
    }

    // Parser de texto bruto linha a linha
    const lines = cleaned.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    lines.forEach((line, i) => {
      const noNum = line.replace(/^\d+[\.\)\-]\s*/, "");
      const parts = noNum.split(/\b(?:Answer|Gabarito|Resp\.?)\s*:\s*/i);
      const prompt = (parts[0] || "").trim();
      const reference = (parts[1] || "").trim();
      const needsReview = !reference || prompt.length < 8;
      items.push({
        id: "imp_" + Date.now() + "_" + i,
        lang: state.activeLang,
        level: state.languages[state.activeLang]?.level?.slice(0, 2) || "B1",
        skill: "precisao_gramatical",
        source_type: "book_import",
        topic: "lote-pdf",
        prompt,
        context: "",
        reference,
        upgradeC1: "",
        needs_review: needsReview,
        srs: { interval: 1, due: todayISO(), reps: 0, crutchCount: 0 }
      });
    });
    return items;
  }

  function bindImporter() {
    const rawEl = $("#importRawInput");
    const btnParse = $("#btnParseImport");
    const btnApprove = $("#btnApproveImport");
    const queueEl = $("#importQueue");

    if (!btnParse) return;

    const renderQueue = () => {
      if (!pendingImport.length) {
        queueEl.innerHTML = `<div class="muted">Nenhuma questão na fila de triagem.</div>`;
        btnApprove.disabled = true;
        return;
      }
      const validCount = pendingImport.filter((x) => !x.needs_review).length;
      btnApprove.disabled = false;
      btnApprove.textContent = `Aprovar válidos (${validCount}/${pendingImport.length})`;
      queueEl.innerHTML = pendingImport.map((q, idx) => `
        <div>
          <span class="badge">${q.needs_review ? "ALERTA OCR" : "PRONTO"}</span>
          <span class="badge subtle">${escapeHTML(q.lang)} · ${escapeHTML(q.level)}</span>
          <p class="mt"><strong>Q${idx + 1}:</strong> ${escapeHTML(q.prompt)}</p>
          <p class="muted"><strong>Gabarito:</strong> ${escapeHTML(q.reference || "(ausente — revisar antes de aprovar)")}</p>
        </div>
      `).join("");
    };

    btnParse.addEventListener("click", () => {
      const txt = rawEl.value.trim();
      if (!txt) return alert("Cole texto bruto de PDF ou JSON antes de auditar.");
      pendingImport = parseImportBatch(txt);
      renderQueue();
    });

    btnApprove.addEventListener("click", () => {
      const state = getState();
      const valid = pendingImport.filter((x) => !x.needs_review);
      const toAdd = valid.length ? valid : pendingImport;
      state.questions.push(...toAdd);
      saveState();
      pendingImport = [];
      rawEl.value = "";
      renderQueue();
      renderToday();
      renderStudio();
      alert(`${toAdd.length} questão(ões) adicionada(s) ao banco!`);
    });
  }

  /* =========================================================
     4. RELATÓRIOS POR HOJE / DATA / FAIXA + TRADUÇÃO REVERSA
     ========================================================= */
  function filterLogsByPeriod(mode, start, end) {
    const state = getState();
    const today = todayISO();
    return state.logs.filter((l) => {
      if (l.lang !== state.activeLang) return false;
      if (mode === "today") return l.date === today;
      if (mode === "date") return l.date === (start || today);
      if (mode === "range") {
        const s = start || "1900-01-01";
        const e = end || "2999-12-31";
        return l.date >= s && l.date <= e;
      }
      return true;
    });
  }

  function topPatterns(logs) {
    const freq = {};
    logs.forEach((l) => {
      const key = l.topic || "geral";
      const weight = (l.parens?.length || 0) + (l.brackets?.length || 0) + (/erro|ressalva/i.test(l.verdict || "") ? 1 : 0);
      freq[key] = (freq[key] || 0) + (weight || 1);
    });
    return Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 3);
  }

  function buildReportText(mode, start, end) {
    const state = getState();
    const logs = filterLogsByPeriod(mode, start, end);
    const patterns = topPatterns(logs);
    const periodLabel = mode === "today" ? todayISO() : mode === "date" ? start : `${start} até ${end}`;

    const lines = [
      `=== RELATÓRIO LEXIFORGE (${state.activeLang}) ===`,
      `Período: ${periodLabel} | Registros: ${logs.length}`,
      "",
      "TOP 3 PADRÕES RECORRENTES:"
    ];
    if (patterns.length) patterns.forEach(([t, n], i) => lines.push(`${i + 1}. ${t} (peso: ${n})`));
    else lines.push("- Sem padrões registrados nesse período.");

    lines.push("", "DETALHE DE ERROS, PARÊNTESES E DÚVIDAS:");
    logs.forEach((l, idx) => {
      lines.push(`\n[#${idx + 1} · ${l.date} · ${l.type} · ${l.topic}]`);
      lines.push(`Enunciado: ${l.prompt}`);
      lines.push(`Resposta: ${l.answer}`);
      if (l.parens?.length) lines.push(`Parênteses (): ${l.parens.join(" | ")}`);
      if (l.brackets?.length) lines.push(`Perguntas []: ${l.brackets.join(" | ")}`);
      lines.push(`Veredito: ${l.verdict}`);
    });

    if (state.reverseQueue.length) {
      lines.push("", `TRADUÇÕES REVERSAS NA FILA (${state.reverseQueue.length}):`);
      state.reverseQueue.slice(-10).forEach((r) => {
        lines.push(`- [${r.topic}] ${r.ptHint}${r.aiGenerated ? " -> " + r.aiGenerated : ""}`);
      });
    }

    return { text: lines.join("\n"), json: JSON.stringify({ period: periodLabel, lang: state.activeLang, topPatterns: patterns, logs, reverseQueue: state.reverseQueue }, null, 2) };
  }

  function bindReports() {
    const modeEl = $("#reportMode");
    const startEl = $("#reportDateStart");
    const endEl = $("#reportDateEnd");
    const outEl = $("#reportOutput");
    const btnBuild = $("#btnBuildReport");
    const btnCopyTxt = $("#btnCopyReportText");
    const btnCopyJSON = $("#btnCopyReportJSON");
    const btnBatchAI = $("#btnBatchReverseAI");

    if (!modeEl) return;
    startEl.value = todayISO();
    endEl.value = todayISO();

    let lastReport = { text: "", json: "{}" };

    const update = () => {
      lastReport = buildReportText(modeEl.value, startEl.value, endEl.value);
      outEl.textContent = lastReport.text;
    };

    btnBuild.addEventListener("click", update);
    modeEl.addEventListener("change", update);
    btnCopyTxt.addEventListener("click", async () => {
      update();
      await navigator.clipboard.writeText(lastReport.text);
      alert("Relatório em texto copiado para colar na IA!");
    });
    btnCopyJSON.addEventListener("click", async () => {
      update();
      await navigator.clipboard.writeText(lastReport.json);
      alert("Relatório em JSON copiado!");
    });

    btnBatchAI.addEventListener("click", async () => {
      const state = getState();
      const logs = filterLogsByPeriod(modeEl.value, startEl.value, endEl.value);
      const relevant = logs.filter((l) => (l.parens?.length || 0) > 0 || /erro|ressalva/i.test(l.verdict || ""));
      if (!relevant.length) return alert("Sem erros ou parênteses nesse período para gerar tradução reversa.");

      outEl.textContent = "Gerando traduções reversas em lote via Gemini API...";
      try {
        const ai = await callGeminiJSON(
          `Você é um professor de ${state.activeLang}. Com base nos erros e dúvidas () abaixo, gere 3 frases em português para tradução reversa mirando exatamente esses pontos fracos. Responda JSON: {"items":[{"topic":"","pt_sentence":"","target_reference":""}]}`,
          JSON.stringify(relevant.slice(-8).map((l) => ({ topic: l.topic, answer: l.answer, parens: l.parens })))
        );
        const items = ai.items || [];
        items.forEach((it) => {
          state.reverseQueue.push({
            id: "rev_ai_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
            date: todayISO(),
            lang: state.activeLang,
            topic: it.topic || "reforço",
            ptHint: it.pt_sentence,
            targetRef: it.target_reference,
            aiGenerated: it.target_reference,
            needs_ai_upgrade: false
          });
        });
        saveState();
        renderToday();
        update();
        alert(`${items.length} traduções reversas geradas em lote e salvas na fila!`);
      } catch (e) {
        update();
        alert(`Não foi possível gerar via API (${e.message}). Você ainda pode copiar o relatório em texto (custo R$ 0).`);
      }
    });

    update();
  }

  bindShadowing();
  bindDiary();
  bindImporter();
  bindReports();
})();