import { scenarios } from "./scenarios.js";

const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const ui = {
  scenarioSelect: /** @type {HTMLSelectElement} */ ($("scenarioSelect")),
  callBtn: /** @type {HTMLButtonElement} */ ($("callBtn")),
  hangBtn: /** @type {HTMLButtonElement} */ ($("hangBtn")),
  repeatBtn: /** @type {HTMLButtonElement} */ ($("repeatBtn")),
  listenBtn: /** @type {HTMLButtonElement} */ ($("listenBtn")),
  sendTextBtn: /** @type {HTMLButtonElement} */ ($("sendTextBtn")),
  textInput: /** @type {HTMLTextAreaElement} */ ($("textInput")),
  modeVoice: /** @type {HTMLInputElement} */ ($("modeVoice")),
  modeText: /** @type {HTMLInputElement} */ ($("modeText")),
  autoListen: /** @type {HTMLInputElement} */ ($("autoListen")),
  messages: $("messages"),
  stepHint: $("stepHint"),
  micState: $("micState"),
  callBadge: $("callBadge"),
  callTimer: $("callTimer"),
  callTitle: $("callTitle"),
  callSubtitle: $("callSubtitle"),
  diag: $("diag"),
  diagAsr: $("diagAsr"),
  diagHeard: $("diagHeard"),
  diagCheck: $("diagCheck"),
};

/** @typedef {"idle"|"calling"|"connected"|"ended"} CallState */
/** @typedef {{ id: string, dispatcherText: string, dispatcherAudioUrl?: string, hint?: string, expect?: any }} Step */

/** @type {CallState} */
let callState = "idle";
let timerStartMs = 0;
/** @type {number | null} */
let timerHandle = null;

let scenarioId = scenarios[0]?.id ?? null;
let stepIndex = -1;
/** @type {Step | null} */
let currentStep = null;

let speechAbort = new AbortController();
let stepFailStreak = 0;

const SpeechRecognitionImpl =
  window.SpeechRecognition || window.webkitSpeechRecognition;

function setCallState(next) {
  callState = next;
  const isLive = callState === "calling" || callState === "connected";

  ui.callBadge.classList.toggle("badge--live", isLive);
  ui.callBadge.textContent =
    callState === "idle"
      ? "Не в звонке"
      : callState === "calling"
        ? "Идёт вызов…"
        : callState === "connected"
          ? "Соединение установлено"
          : "Звонок завершён";

  ui.callBtn.disabled = isLive;
  ui.hangBtn.disabled = !isLive;
  ui.repeatBtn.disabled = !(callState === "connected" && !!currentStep);
  ui.listenBtn.disabled = !(callState === "connected");
  ui.sendTextBtn.disabled = !(callState === "connected" && ui.modeText.checked);
  ui.textInput.disabled = !(callState === "connected" && ui.modeText.checked);

  ui.callTitle.textContent =
    callState === "idle"
      ? "Готовы потренироваться?"
      : callState === "calling"
        ? "Набираем скорую…"
        : callState === "connected"
          ? "Разговор со скорой"
          : "Звонок завершён";

  ui.callSubtitle.textContent =
    callState === "idle"
      ? "Нажмите «Позвонить», затем отвечайте голосом или текстом."
      : callState === "calling"
        ? "Идёт соединение. Сейчас «диспетчер» ответит."
        : callState === "connected"
          ? "Слушайте диспетчера и отвечайте."
          : "Можно начать заново и выбрать сценарий.";
}

function startTimer() {
  stopTimer();
  timerStartMs = Date.now();
  ui.callTimer.textContent = "00:00";
  timerHandle = window.setInterval(() => {
    const elapsed = Math.max(0, Date.now() - timerStartMs);
    const s = Math.floor(elapsed / 1000);
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    ui.callTimer.textContent = `${mm}:${ss}`;
  }, 250);
}

function stopTimer() {
  if (timerHandle != null) window.clearInterval(timerHandle);
  timerHandle = null;
}

function clearMessages() {
  ui.messages.innerHTML = "";
}

function addMessage(role, text) {
  const el = document.createElement("div");
  el.className = `msg ${role === "dispatcher" ? "msg--dispatcher" : "msg--user"}`;

  const meta = document.createElement("div");
  meta.className = "msg__meta";
  meta.textContent = role === "dispatcher" ? "Диспетчер" : "Вы";

  const body = document.createElement("div");
  body.className = "msg__text";
  body.textContent = text;

  el.appendChild(meta);
  el.appendChild(body);
  ui.messages.appendChild(el);
  ui.messages.scrollTop = ui.messages.scrollHeight;
}

function normalizeRu(text) {
  return (text || "")
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function setDiag({ asr, heard, check } = {}) {
  if (!ui.diag) return;
  ui.diag.hidden = false;
  if (ui.diagAsr) ui.diagAsr.textContent = asr ?? "—";
  if (ui.diagHeard) ui.diagHeard.textContent = heard ?? "—";
  if (ui.diagCheck) ui.diagCheck.textContent = check ?? "—";
}

const NUMBER_WORDS = new Map([
  ["ноль", 0],
  ["один", 1],
  ["одна", 1],
  ["одно", 1],
  ["два", 2],
  ["две", 2],
  ["три", 3],
  ["четыре", 4],
  ["пять", 5],
  ["шесть", 6],
  ["семь", 7],
  ["восемь", 8],
  ["девять", 9],
  ["десять", 10],
  ["одиннадцать", 11],
  ["двенадцать", 12],
  ["тринадцать", 13],
  ["четырнадцать", 14],
  ["пятнадцать", 15],
  ["шестнадцать", 16],
  ["семнадцать", 17],
  ["восемнадцать", 18],
  ["девятнадцать", 19],
  ["двадцать", 20],
]);

function extractAnyNumber(text) {
  const m = text.match(/\b\d{1,3}\b/);
  if (m) return Number(m[0]);
  for (const [w, n] of NUMBER_WORDS.entries()) {
    if (text.includes(w)) return n;
  }
  return null;
}

function isAddressLike(text) {
  const hasNumber = /\b\d{1,4}\b/.test(text);
  const hasStreetWord =
    /\b(улица|ул|проспект|пр|переулок|пер|шоссе|площадь|наб|набережная)\b/.test(
      text,
    );
  const hasHouseWord = /\b(дом|д)\b/.test(text);
  const hasLongWord = text.split(" ").some((t) => t.length >= 5);

  return hasNumber && (hasStreetWord || hasHouseWord || hasLongWord);
}

function isFloorEntranceLike(text) {
  const hasFloor = /\bэтаж\b/.test(text);
  const hasEntrance = /\bподъезд\b/.test(text);
  const hasAnyNum = extractAnyNumber(text) != null;
  return hasAnyNum && (hasFloor || hasEntrance);
}

function isAgeLike(text) {
  const n = extractAnyNumber(text);
  if (n == null) return false;
  return n >= 0 && n <= 120;
}

function isPhoneLike(text) {
  const digits = (text.match(/\d/g) || []).length;
  return digits >= 7;
}

async function playAudioUrl(url, { signal } = {}) {
  if (!url) return;

  // stop any current speech first
  window.speechSynthesis.cancel();

  const audio = new Audio(url);
  audio.preload = "auto";

  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  await new Promise((resolve, reject) => {
    const onAbort = () => {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore
      }
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };
    const cleanup = () => signal?.removeEventListener("abort", onAbort);

    signal?.addEventListener("abort", onAbort, { once: true });
    audio.onended = () => {
      cleanup();
      resolve();
    };
    audio.onerror = () => {
      cleanup();
      resolve(); // don't hard fail on audio errors
    };

    audio.play().catch(() => {
      cleanup();
      resolve();
    });
  });
}

function countSatisfied(tokens, patterns) {
  let hits = 0;
  for (const pat of patterns) {
    if (Array.isArray(pat)) {
      const ok = pat.every((p) => tokens.includes(p));
      if (ok) hits += 1;
    } else if (typeof pat === "string") {
      if (tokens.includes(pat)) hits += 1;
    }
  }
  return hits;
}

function evaluateAnswer(step, rawText) {
  const expect = step?.expect;
  if (!expect) return { ok: true, score: 1, reason: "" };

  const text = normalizeRu(rawText);
  const tokens = text.split(" ").filter(Boolean);

  if (expect.type === "address") {
    return { ok: isAddressLike(text), score: 1, reason: "type:address" };
  }
  if (expect.type === "floor_entrance") {
    return {
      ok: isFloorEntranceLike(text),
      score: 1,
      reason: "type:floor_entrance",
    };
  }
  if (expect.type === "age") {
    return { ok: isAgeLike(text), score: 1, reason: "type:age" };
  }
  if (expect.type === "phone") {
    return { ok: isPhoneLike(text), score: 1, reason: "type:phone" };
  }

  // exact: full normalized match
  if (typeof expect.exact === "string" && expect.exact.trim().length > 0) {
    const want = normalizeRu(expect.exact);
    if (text !== want) return { ok: false, reason: "exact" };
  }

  // regexAny: at least one regex matches full text
  if (Array.isArray(expect.regexAny) && expect.regexAny.length > 0) {
    const ok = expect.regexAny.some((re) => {
      try {
        return new RegExp(re, "i").test(text);
      } catch {
        return false;
      }
    });
    if (!ok) return { ok: false, reason: "regexAny" };
  }

  // all: each group must be satisfied (each group is array of prefixes)
  if (Array.isArray(expect.all) && expect.all.length > 0) {
    const missingGroups = [];
    for (const group of expect.all) {
      const groupOk = group.some((prefix) =>
        tokens.some((t) => t.startsWith(prefix)),
      );
      if (!groupOk) missingGroups.push(group.join("/"));
    }
    if (missingGroups.length > 0) {
      return { ok: false, reason: `missing:${missingGroups.join(",")}` };
    }
  }

  // any: collect matches; optionally require minMatches
  let anyMatches = 0;
  if (Array.isArray(expect.any) && expect.any.length > 0) {
    anyMatches = 0;
    for (const group of expect.any) {
      // group can be array of prefixes that must all be present (as token startsWith)
      const groupOk = group.every((prefix) =>
        tokens.some((t) => t.startsWith(prefix)),
      );
      if (groupOk) anyMatches += 1;
    }
  }

  const minMatches = Number(expect.minMatches ?? 0);
  if (minMatches > 0 && anyMatches < minMatches) {
    return { ok: false, reason: `minMatches:${anyMatches}/${minMatches}` };
  }

  // if any exists but nothing matched, consider fail
  if (Array.isArray(expect.any) && expect.any.length > 0 && anyMatches === 0) {
    return { ok: false, reason: "any" };
  }

  return { ok: true, score: anyMatches, reason: "" };
}

function setHint(text) {
  ui.stepHint.textContent = text || "—";
}

function setMicState(text, listening = false) {
  ui.micState.textContent = `Микрофон: ${text}`;
  ui.micState.classList.toggle("dialog__mic--listening", listening);
}

async function speakRu(text, { signal } = {}) {
  if (!text) return;

  // stop any current speech first
  window.speechSynthesis.cancel();

  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "ru-RU";
  utter.rate = 1.02;
  utter.pitch = 1;

  const voices = window.speechSynthesis.getVoices?.() ?? [];
  const ru = voices.find((v) => (v.lang || "").toLowerCase().startsWith("ru"));
  if (ru) utter.voice = ru;

  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  await new Promise((resolve, reject) => {
    const onAbort = () => {
      window.speechSynthesis.cancel();
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };
    const cleanup = () => signal?.removeEventListener("abort", onAbort);

    signal?.addEventListener("abort", onAbort, { once: true });
    utter.onend = () => {
      cleanup();
      resolve();
    };
    utter.onerror = () => {
      cleanup();
      resolve(); // don't hard fail on TTS errors
    };
    window.speechSynthesis.speak(utter);
  });
}

function getSelectedScenario() {
  return scenarios.find((s) => s.id === scenarioId) ?? scenarios[0] ?? null;
}

function setScenario(nextId) {
  scenarioId = nextId;
  const sc = getSelectedScenario();
  if (!sc) return;
  if (callState === "idle" || callState === "ended") {
    clearMessages();
    setHint(sc.description || "—");
  }
}

function loadScenarioSelect() {
  ui.scenarioSelect.innerHTML = "";
  for (const s of scenarios) {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.title;
    ui.scenarioSelect.appendChild(opt);
  }
  ui.scenarioSelect.value = scenarioId;
}

function stopOngoing() {
  speechAbort.abort();
  speechAbort = new AbortController();
  window.speechSynthesis.cancel();
  setMicState("—", false);
}

async function runStep(idx) {
  const sc = getSelectedScenario();
  if (!sc) return;

  if (!Array.isArray(sc.steps) || sc.steps.length === 0) {
    addMessage(
      "dispatcher",
      "Этот сценарий пока пустой. Выберите другой сценарий.",
    );
    return;
  }

  stepIndex = idx;
  currentStep = sc.steps[stepIndex] ?? null;
  stepFailStreak = 0;

  if (!currentStep) {
    addMessage(
      "dispatcher",
      "Сценарий завершён. Нажмите «Позвонить», чтобы начать заново.",
    );
    ui.repeatBtn.disabled = true;
    return;
  }

  setHint(currentStep.hint || sc.description || "—");
  addMessage("dispatcher", currentStep.dispatcherText);

  try {
    if (currentStep.dispatcherAudioUrl) {
      await playAudioUrl(currentStep.dispatcherAudioUrl, {
        signal: speechAbort.signal,
      });
    } else {
      await speakRu(currentStep.dispatcherText, { signal: speechAbort.signal });
    }
  } catch {
    // ignore abort / tts failures
  }

  ui.repeatBtn.disabled = !(callState === "connected" && !!currentStep);

  if (ui.autoListen.checked && ui.modeVoice.checked) {
    await listenOnceAndHandle();
  }
}

async function repeatCurrentStep() {
  if (!currentStep) return;
  addMessage("dispatcher", currentStep.dispatcherText);
  try {
    if (currentStep.dispatcherAudioUrl) {
      await playAudioUrl(currentStep.dispatcherAudioUrl, {
        signal: speechAbort.signal,
      });
    } else {
      await speakRu(currentStep.dispatcherText, { signal: speechAbort.signal });
    }
  } catch {
    // ignore
  }
}

async function handleUserAnswer(rawText) {
  if (!currentStep) return;
  const text = (rawText || "").trim();
  if (!text) return;
  addMessage("user", text);

  const res = evaluateAnswer(currentStep, text);
  setDiag({
    heard: normalizeRu(text),
    check: res.ok ? "OK" : `НЕ ОК (${res.reason || "no_reason"})`,
  });
  if (res.ok) {
    stepFailStreak = 0;
    const onSuccess = currentStep.expect?.onSuccess;
    if (onSuccess === "repeat_audio") {
      // replay the same operator message (audio or TTS) and keep waiting on same step
      await repeatCurrentStep();
      return;
    }
    if (stepIndex + 1 >= (getSelectedScenario()?.steps?.length ?? 0)) {
      currentStep = null;
      ui.repeatBtn.disabled = true;
      setHint("Сценарий завершён.");
      return;
    }
    await runStep(stepIndex + 1);
    return;
  }

  stepFailStreak += 1;

  const maxFails = Number(currentStep.expect?.maxFails ?? 0);
  if (maxFails > 0 && stepFailStreak >= maxFails) {
    const finalText = currentStep.expect?.finalFailText || "ОЙ ДА ИДИТЕ ВЫ";
    addMessage("dispatcher", finalText);
    try {
      await speakRu(finalText, { signal: speechAbort.signal });
    } catch {
      // ignore
    }
    const finalAction = currentStep.expect?.finalFailAction;
    if (finalAction === "hangup") {
      hangUp();
      return;
    }
  }

  const onFail = currentStep.expect?.onFail;
  if (onFail === "hangup") {
    hangUp();
    return;
  }

  const failText =
    currentStep.expect?.failText || "Я вас плохо расслышала. Повторите, пожалуйста.";
  addMessage("dispatcher", failText);
  try {
    await speakRu(failText, { signal: speechAbort.signal });
  } catch {
    // ignore
  }

  if (ui.autoListen.checked && ui.modeVoice.checked) {
    await listenOnceAndHandle();
  }
}

function listenOnce() {
  return new Promise((resolve) => {
    if (!SpeechRecognitionImpl) {
      resolve({ ok: false, text: "", error: "not_supported" });
      return;
    }

    const rec = new SpeechRecognitionImpl();
    rec.lang = "ru-RU";
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    let done = false;
    const finish = (payload) => {
      if (done) return;
      done = true;
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop?.();
      } catch {
        // ignore
      }
      resolve(payload);
    };

    setMicState("слушаю…", true);

    rec.onresult = (ev) => {
      const res = ev.results?.[0]?.[0]?.transcript ?? "";
      finish({ ok: true, text: res });
    };
    rec.onerror = (ev) => {
      finish({ ok: false, text: "", error: ev?.error || "error" });
    };
    rec.onend = () => {
      setMicState("—", false);
      // onend can fire without result
      if (!done) finish({ ok: false, text: "", error: "no_speech" });
    };

    try {
      rec.start();
    } catch {
      setMicState("—", false);
      finish({ ok: false, text: "", error: "start_failed" });
    }
  });
}

async function listenOnceAndHandle() {
  if (callState !== "connected") return;
  if (!ui.modeVoice.checked) return;

  const result = await listenOnce();
  setMicState("—", false);

  if (!result.ok) {
    setDiag({
      asr: `ошибка: ${result.error}`,
      heard: "—",
      check: "—",
    });
    const msg =
      result.error === "not_supported"
        ? "Распознавание речи в этом браузере недоступно. Переключитесь на «Текстом»."
        : "Не расслышала. Повторите, пожалуйста.";
    addMessage("dispatcher", msg);
    try {
      await speakRu(msg, { signal: speechAbort.signal });
    } catch {
      // ignore
    }
    return;
  }

  setDiag({
    asr: "OK",
    heard: normalizeRu(result.text),
    check: "—",
  });
  await handleUserAnswer(result.text);
}

function syncModeUI() {
  const voice = ui.modeVoice.checked;
  ui.listenBtn.disabled = !(callState === "connected" && voice);
  ui.sendTextBtn.disabled = !(callState === "connected" && !voice);
  ui.textInput.disabled = !(callState === "connected" && !voice);
}

async function startCall() {
  stopOngoing();
  clearMessages();

  const sc = getSelectedScenario();
  setHint(sc?.description || "—");

  setCallState("calling");
  startTimer();

  // small "dial" delay
  await new Promise((r) => setTimeout(r, 900));

  setCallState("connected");
  syncModeUI();

  await runStep(0);
}

function hangUp() {
  stopOngoing();
  stopTimer();
  setCallState("ended");
  setHint("Звонок завершён. Можно начать заново.");
}

function init() {
  loadScenarioSelect();
  setScenario(scenarioId);
  setCallState("idle");
  setMicState("—", false);
  syncModeUI();

  ui.scenarioSelect.addEventListener("change", () => {
    setScenario(ui.scenarioSelect.value);
  });

  ui.callBtn.addEventListener("click", () => {
    void startCall();
  });
  ui.hangBtn.addEventListener("click", () => hangUp());
  ui.repeatBtn.addEventListener("click", () => void repeatCurrentStep());
  ui.listenBtn.addEventListener("click", () => void listenOnceAndHandle());

  ui.modeVoice.addEventListener("change", syncModeUI);
  ui.modeText.addEventListener("change", syncModeUI);

  ui.sendTextBtn.addEventListener("click", () => {
    const t = ui.textInput.value.trim();
    ui.textInput.value = "";
    void handleUserAnswer(t);
  });

  ui.textInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      ui.sendTextBtn.click();
    }
  });

  // Ensure voices list is available (some browsers load lazily)
  window.speechSynthesis?.getVoices?.();
  window.speechSynthesis?.addEventListener?.("voiceschanged", () => {
    // no-op: just trigger voice availability
  });
}

init();

