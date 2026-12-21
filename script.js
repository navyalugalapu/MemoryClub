const $ = id => document.getElementById(id);

/* ================= DATA ================= */
const sets = {
    animals: ["🐻", "🐸", "🦊", "🐼", "🐵", "🐰", "🐱", "🐧", "🦁", "🐨", "🐯", "🐹"],
    food: ["🍓", "🍕", "🍩", "🍉", "🍪", "🍒", "🧁", "🍦", "🍇", "🍔", "🍋", "🍭"],
    space: ["🚀", "🪐", "👽", "🌙", "⭐", "☄️", "🛸", "🌎", "🌟", "🌌", "👾", "🛰️"],
    nature: ["🌸", "🌻", "🍀", "🌈", "🍄", "🌵", "🌷", "🦋", "🌼", "🌴", "🍁", "🌺"]
};
const pairCount = { easy: 8, medium: 10, hard: 12 };
const timeLimit = { easy: 90, medium: 120, hard: 150 };
const THEMES = ["cocoa", "caramel", "midnight", "galaxy", "forest", "rose"];
const MODES = ["solo", "duo", "treasure", "timed"];
const VIEWS = ["home", "play", "modes", "friend", "achievements", "stats", "leaderboard", "preferences"];
const LEVELS = ["Little learner", "Brain sprout", "Memory maker", "Puzzle pro", "Mind wizard", "Memory legend"];

const DEF = {
    name: "Player", avatar: "🐰", theme: "cocoa", xp: 0, best: null, streak: 0, lastPlayed: "", dailyClaimed: "",
    ach: [], records: [], activity: [], leaderboard: [], miniBest: {}, treasureWins: 0, maxCombo: 0,
    challenges: [], sound: false, fx: true, defDiff: "easy", defCards: "animals"
};
const REMOVED = ["pet", "coins", "accessories", "equipped", "stickers", "wheelClaimed", "missions", "trophies",
    "history", "recent", "totalScore", "gamesPlayed", "totalPairs", "totalMoves"];

let stored = {};
try { stored = JSON.parse(localStorage.getItem("memoryClubData") || "{}"); } catch (e) { stored = {}; }
let data = { ...DEF, ...stored };
/* migrate old badges -> achievements, then drop removed features safely */
const OLD = { streak: "combo", perfect: "sharp" };
data.ach = [...new Set([...(data.ach || []), ...(stored.badges || []).map(b => OLD[b] || b), ...(stored.trophies || []).map(b => OLD[b] || b)])];
delete data.badges;
REMOVED.forEach(k => delete data[k]);
if (!THEMES.includes(data.theme)) data.theme = "cocoa";
["records", "activity", "leaderboard", "challenges"].forEach(k => { if (!Array.isArray(data[k])) data[k] = []; });
if (!data.miniBest || typeof data.miniBest !== "object") data.miniBest = {};

/* game state */
let first = null, second = null, locked = false, paused = false, finished = false, started = false;
let seconds = 0, left = 90, moves = 0, matched = 0, hints = 3, boosts = 1, combo = 0, peak = 0, turn = 1;
let scores = [0, 0], timer = null, audio = null, musicTimer = null, treasureEmoji = "💎", tBonus = 0, chal = null;

/* ================= HELPERS ================= */
const dstr = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const today = () => dstr(new Date());
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dstr(d); };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lvl = () => Math.floor(data.xp / 100) + 1;
const format = t => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
const mode = () => $("mode").value;
const limit = () => mode() === "timed" ? 60 : timeLimit[$("difficulty").value];

function save() { try { localStorage.setItem("memoryClubData", JSON.stringify(data)); } catch (e) { } }
function say(m) {
    $("toast").textContent = m; $("toast").classList.add("show");
    clearTimeout(say.t); say.t = setTimeout(() => $("toast").classList.remove("show"), 2100);
}
function shuffle(a) {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}
function tone(freq = 500, dur = .08, type = "sine") {
    if (!data.sound) return;
    try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(.06, audio.currentTime);
        g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + dur);
        o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
    } catch (e) { }
}
function music() {
    if (musicTimer || !data.sound) return;
    const notes = [523, 659, 784, 659, 587, 698, 880]; let i = 0;
    musicTimer = setInterval(() => { if (data.sound && !paused) tone(notes[i++ % notes.length], .2, "triangle"); }, 480);
}
function setSound(on) {
    data.sound = on;
    if (on) { tone(650); music(); } else { clearInterval(musicTimer); musicTimer = null; }
    render();
}
function addXp(n) { const b = lvl(); data.xp += n; if (lvl() > b) say("Level up! 🚀 Level " + lvl()); }
function played() {
    const t = today();
    if (data.lastPlayed !== t) { data.streak = data.lastPlayed === yesterday() ? data.streak + 1 : 1; data.lastPlayed = t; }
}
function act(t, s, sub) { data.activity.unshift({ t, s, sub }); data.activity = data.activity.slice(0, 15); }

/* ================= STATS + ACHIEVEMENTS ================= */
function stats() {
    const r = data.records, w = r.filter(x => x.won), sum = k => r.reduce((a, x) => a + (x[k] || 0), 0);
    return {
        games: r.length, wins: w.length, pairs: sum("pairs"), moves: sum("moves"),
        avg: r.length ? Math.round(sum("score") / r.length) : 0,
        rate: r.length ? Math.round(w.length / r.length * 100) : 0,
        bestTime: w.length ? Math.min(...w.map(x => x.time)) : null,
        fast: w.filter(x => x.time <= 45).length, sharp: w.filter(x => x.sharp).length, perfect: w.filter(x => x.perfect).length
    };
}
const ACH = [
    ["first", "🌱", "First Game", "Finish a Memory Match game", s => s.games, 1],
    ["pair", "💞", "Pair Finder", "Match 50 pairs in total", s => s.pairs, 50],
    ["speed", "⚡", "Speedy Player", "Win in 45 seconds or less", s => s.fast, 1],
    ["combo", "🔥", "Combo Star", "Match 4 pairs in a row", () => data.maxCombo, 4],
    ["sharp", "🧠", "Sharp Memory", "Win using at most pairs + 1 moves", s => s.sharp, 1],
    ["daily", "🌞", "Daily Player", "Reach a 3-day streak", () => data.streak, 3],
    ["treasure", "💎", "Treasure Seeker", "Find the treasure pair", () => data.treasureWins, 1],
    ["level", "🚀", "Level Milestone", "Reach level 5", () => lvl(), 5],
    ["perfect", "✨", "Perfect Match", "Win with zero wrong guesses", s => s.perfect, 1]
];
function checkAch() {
    const s = stats();
    ACH.forEach(([id, e, n, d, f, g]) => {
        if (!data.ach.includes(id) && f(s) >= g) { data.ach.push(id); say(`Achievement unlocked: ${n} ${e}`); }
    });
}

/* ================= ROUTER ================= */
function go(v) {
    if (!VIEWS.includes(v)) v = "home";
    if (v !== "play" && started && !finished && !paused) togglePause();
    VIEWS.forEach(x => $(x).classList.toggle("hidden", x !== v));
    document.querySelectorAll(".sidebar nav a").forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + v));
    closeMenu(); window.scrollTo(0, 0); render();
}
function nav(v) { if (location.hash === "#" + v) go(v); else location.hash = v; }
function closeMenu() { document.body.classList.remove("menu-open"); $("menuBtn").setAttribute("aria-expanded", "false"); }

/* ================= MEMORY MATCH ================= */
function showTurn() {
    $("turn").textContent = mode() === "duo"
        ? `${turn === 1 ? "🐰" : "🧸"} Player ${turn}'s turn · ${scores[0]}–${scores[1]}`
        : `${data.avatar} ${data.name}'s turn`;
}
function layout(n) {
    $("board").style.gridTemplateColumns = `repeat(${n === 12 ? 6 : n === 10 ? 5 : 4},minmax(0,1fr))`;
}
function cardFor(emoji, i) {
    const c = document.createElement("button");
    c.className = "memory-card"; c.type = "button"; c.dataset.emoji = emoji;
    c.setAttribute("aria-label", "Hidden card " + (i + 1)); c.textContent = "❔";
    c.addEventListener("click", () => flip(c));
    return c;
}
function snapshot() {
    return {
        difficulty: $("difficulty").value, mode: mode(), cardTheme: $("cardTheme").value,
        deck: [...document.querySelectorAll(".memory-card")].map(c => ({ emoji: c.dataset.emoji, matched: c.classList.contains("matched") })),
        seconds, left, moves, matched, hints, boosts, combo, peak, turn, scores, started, treasureEmoji, tBonus
    };
}
function saveGame() { if (!finished && $("board").children.length) { data.activeGame = snapshot(); save(); } }

function newGame() {
    clearInterval(timer);
    first = second = null; locked = paused = finished = started = false;
    moves = matched = seconds = combo = peak = tBonus = 0; turn = 1; scores = [0, 0]; hints = 3; boosts = 1;
    left = limit();
    $("hints").textContent = hints; $("boosts").textContent = boosts;
    $("timer").textContent = "⏳ " + format(left); $("moves").textContent = "0 moves";
    $("message").textContent = "Pick two cards and find their twins!";
    $("progress").style.width = "0%";
    $("pauseCover").classList.add("hidden"); $("pauseBtn").textContent = "⏸ Pause"; $("winModal").classList.add("hidden");
    $("treasureNote").classList.toggle("hidden", mode() !== "treasure");
    const em = sets[$("cardTheme").value].slice(0, pairCount[$("difficulty").value]);
    treasureEmoji = em[Math.floor(Math.random() * em.length)];
    layout(em.length);
    $("board").innerHTML = "";
    shuffle([...em, ...em]).forEach((e, i) => $("board").appendChild(cardFor(e, i)));
    showTurn();
    delete data.activeGame; save();
}

function restoreGame(s) {
    if (!s || !Array.isArray(s.deck) || !s.deck.length) return false;
    clearInterval(timer);
    $("difficulty").value = s.difficulty || "easy"; $("mode").value = MODES.includes(s.mode) ? s.mode : "solo"; $("cardTheme").value = s.cardTheme || "animals";
    first = second = null; locked = paused = finished = started = false;
    ({ seconds = 0, moves = 0, matched = 0, combo = 0, peak = 0, turn = 1, tBonus = 0 } = s);
    left = s.left ?? limit(); hints = s.hints ?? 3; boosts = s.boosts ?? 1; scores = s.scores || [0, 0]; treasureEmoji = s.treasureEmoji || "💎";
    const n = pairCount[$("difficulty").value];
    layout(n); $("board").innerHTML = "";
    s.deck.forEach((it, i) => {
        const c = cardFor(it.emoji, i);
        if (it.matched) { c.classList.add("flipped", "matched"); c.textContent = it.emoji; c.disabled = true; }
        $("board").appendChild(c);
    });
    $("hints").textContent = hints; $("boosts").textContent = boosts;
    $("timer").textContent = "⏳ " + format(Math.max(0, left)); $("moves").textContent = moves + " moves";
    $("progress").style.width = matched / n * 100 + "%";
    $("message").textContent = "Your saved game is back. Keep going! 💗";
    $("treasureNote").classList.toggle("hidden", mode() !== "treasure");
    $("pauseBtn").textContent = "⏸ Pause"; showTurn();
    if (s.started) startTimer();
    return true;
}

function startTimer() {
    if (started || finished || paused) return;
    started = true;
    timer = setInterval(() => {
        if (paused || finished) return;
        seconds++; left--;
        $("timer").textContent = "⏳ " + format(Math.max(0, left));
        saveGame();
        if (left <= 0) end(false);
    }, 1000);
}

function flip(card) {
    if (locked || paused || finished || card === first || card.classList.contains("matched") || card.classList.contains("flipped")) return;
    startTimer(); tone(500);
    card.classList.add("flipped"); card.textContent = card.dataset.emoji;
    if (!first) { first = card; $("message").textContent = "Great! Find its matching twin. 👀"; saveGame(); return; }
    second = card; moves++; $("moves").textContent = moves + " moves";
    check();
}

function check() {
    const n = pairCount[$("difficulty").value];
    if (first.dataset.emoji === second.dataset.emoji) {
        if (mode() === "treasure" && first.dataset.emoji === treasureEmoji) {
            data.treasureWins++; tBonus += 25; addXp(25); say("Treasure found! +25 XP 💎");
        }
        first.classList.add("matched"); second.classList.add("matched");
        first.disabled = second.disabled = true;
        matched++; combo++; peak = Math.max(peak, combo);
        if (mode() === "duo") scores[turn - 1]++;
        $("progress").style.width = matched / n * 100 + "%";
        $("message").textContent = combo > 1 ? `🔥 ${combo} matches in a row!` : "Yay! A matching pair! 💖";
        tone(740, .13); tone(990, .17);
        first = second = null; showTurn(); saveGame();
        if (matched === n) end(true);
    } else {
        combo = 0; locked = true;
        $("message").textContent = "Not a match. Try again! 🌼";
        const a = first, b = second; saveGame();
        setTimeout(() => {
            a.classList.remove("flipped"); b.classList.remove("flipped"); a.textContent = b.textContent = "❔";
            first = second = null; locked = false;
            if (mode() === "duo") turn = turn === 1 ? 2 : 1;
            showTurn(); saveGame();
        }, 850);
    }
}

function end(won) {
    if (finished) return;
    finished = true; clearInterval(timer);
    const diff = $("difficulty").value, md = mode(), n = pairCount[diff];
    const score = won ? Math.max(0, n * 100 + Math.max(0, left) * (md === "timed" ? 6 : 3) - moves * 5) : matched * 20;
    const xp = won ? 30 + n * 5 : matched * 2;
    played();
    let daily = "";
    if (won && data.dailyClaimed !== today()) { data.dailyClaimed = today(); addXp(50); daily = " · 🌞 Daily +50 XP"; }
    addXp(xp);
    data.maxCombo = Math.max(data.maxCombo, peak);
    data.records.push({ score, won, moves, time: seconds, diff, mode: md, pairs: matched, perfect: won && moves === n, sharp: won && moves <= n + 1, date: Date.now() });
    data.records = data.records.slice(-100);
    if (won) {
        if (data.best === null || score > data.best) data.best = score;
        data.leaderboard.push({ name: data.name, avatar: data.avatar, score, diff, mode: md, xp: data.xp, lvl: lvl(), date: Date.now() });
        data.leaderboard.sort((a, b) => b.score - a.score); data.leaderboard = data.leaderboard.slice(0, 50);
    }
    act(`🧠 Memory Match · ${diff}${won ? "" : " (time up)"}`, "Score " + score, `${moves} moves · ${format(seconds)} · ${md}`);

    let title = won ? "Brilliant matching!" : "Time's up! ⏰", extra = "";
    if (md === "duo" && won) title = scores[0] === scores[1] ? "It's a tie! 🤝" : `Player ${scores[0] > scores[1] ? 1 : 2} wins! 🎉`;
    if (chal) {
        const r = score > chal.s ? "win" : score < chal.s ? "lose" : "tie";
        data.challenges.unshift({ by: chal.by, theirs: chal.s, mine: score, result: r, d: chal.d, t: chal.t, date: Date.now() });
        data.challenges = data.challenges.slice(0, 15);
        extra = r === "win" ? ` 💌 You beat ${chal.by}'s ${chal.s}!` : r === "tie" ? ` 💌 Tied with ${chal.by}!` : ` 💌 ${chal.by} wins with ${chal.s}.`;
        chal = null;
    }
    data.activeGame = null;
    $("winIcon").textContent = won ? "🏆" : "⏰"; $("winEyebrow").textContent = won ? "YOU DID IT!" : "NICE TRY!";
    $("winTitle").textContent = title;
    $("winSummary").textContent = md === "duo" && won ? `Pairs: P1 ${scores[0]} · P2 ${scores[1]}` : `Score ${score} · ${moves} moves · ${format(seconds)}.${extra}`;
    $("winRewards").textContent = `✨ +${xp + tBonus} XP${daily}`;
    $("winModal").classList.remove("hidden");
    tone(880, .2); checkAch(); render();
}

function togglePause() {
    if (finished || !started) return;
    paused = !paused;
    $("pauseCover").classList.toggle("hidden", !paused);
    $("pauseBtn").textContent = paused ? "▶ Resume" : "⏸ Pause";
}
function hint() {
    if (hints <= 0) return say("No hints left 💡");
    if (paused || finished || locked) return;
    const open = [...document.querySelectorAll(".memory-card:not(.matched):not(.flipped)")];
    if (open.length < 2) return;
    const e = open[Math.floor(Math.random() * open.length)].dataset.emoji;
    const pair = open.filter(c => c.dataset.emoji === e);
    hints--; $("hints").textContent = hints; locked = true;
    pair.forEach(c => { c.textContent = e; c.classList.add("flipped"); });
    setTimeout(() => { pair.forEach(c => { c.classList.remove("flipped"); c.textContent = "❔"; }); locked = false; }, 1000);
}
function boost() {
    if (boosts <= 0 || finished) return say("No time boosts left ⏰");
    boosts--; left += 15; $("boosts").textContent = boosts; $("timer").textContent = "⏳ " + format(left); say("+15 seconds ⏰");
}
function playMode(m, opts = {}) {
    $("mode").value = m;
    if (opts.d) $("difficulty").value = opts.d;
    if (opts.t) $("cardTheme").value = opts.t;
    newGame(); nav("play"); selectTab("mmPane");
}
function selectTab(id) {
    ["mmPane", "miniPane"].forEach(p => $(p).classList.toggle("hidden", p !== id));
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === id));
    if (id !== "mmPane" && started && !finished && !paused) togglePause();
    if (id !== "miniPane") exitMini();
}

/* ================= CHALLENGES (frontend only) ================= */
/* A challenge is just a code/link holding settings + the creator's best score.
   No server: scores are NOT synced. Real online duels / shared boards would need
   a backend (e.g. POST /challenges, GET /challenges/:id, auth + score API). */
const enc = a => btoa(unescape(encodeURIComponent(JSON.stringify(a)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = c => JSON.parse(decodeURIComponent(escape(atob(c.replace(/-/g, "+").replace(/_/g, "/")))));
function parseChallenge(txt) {
    txt = (txt || "").trim(); if (!txt) return null;
    try {
        let code = txt;
        if (/[?&]/.test(txt) || /^https?:/i.test(txt)) {
            const q = new URLSearchParams(txt.slice(txt.indexOf("?") + 1));
            if (q.get("c")) code = q.get("c");
            else if (q.get("d")) return validChal({ d: q.get("d"), t: q.get("t"), m: q.get("m"), by: q.get("by"), s: q.get("s") });
            else return null;
        }
        const [d, t, m, by, s] = dec(code);
        return validChal({ d, t, m, by, s });
    } catch (e) { return null; }
}
function validChal(c) {
    if (!pairCount[c.d] || !sets[c.t]) return null;
    return { d: c.d, t: c.t, m: MODES.includes(c.m) ? c.m : "solo", by: String(c.by || "A friend").slice(0, 16), s: Math.max(0, +c.s || 0) };
}
function makeLink() {
    const code = enc([$("difficulty").value, $("cardTheme").value, mode(), data.name, data.best || 0, Date.now().toString(36)]);
    const base = location.href.split("?")[0].split("#")[0];
    const url = `${base}?c=${code}`;
    $("chCode").textContent = code; $("chLink").textContent = url;
    $("copyChallenge").disabled = false; $("copyChallenge").dataset.url = url;
}
function copyLink() {
    const url = $("copyChallenge").dataset.url, ok = () => say("Link copied! 💌");
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(ok, () => say("Copy failed. Select the link manually."));
    else { const t = document.createElement("textarea"); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); ok(); } catch (e) { } t.remove(); }
}
function setChal(c, startNow) {
    chal = c;
    if (startNow) playMode(c.m, { d: c.d, t: c.t });
    renderChal();
}
function renderChal() {
    $("chDetails").innerHTML = chal
        ? `<div class="row"><span><b>${esc(chal.by)}</b> challenges you!<br><small>${chal.d} · ${chal.t} cards · ${chal.m} mode</small></span><b>Beat ${chal.s}</b></div><div class="actions left"><button class="primary" id="chStart">▶ Start challenge</button></div>`
        : "No active challenge.";
    const b = $("chStart"); if (b) b.onclick = () => playMode(chal.m, { d: chal.d, t: chal.t });
}

/* ================= MINI GAMES ================= */
let mt = [];
const later = (f, ms) => { const t = setTimeout(f, ms); mt.push(t); return t; };
const every = (f, ms) => { const t = setInterval(f, ms); mt.push(t); return t; };
function clearMini() { mt.forEach(t => { clearTimeout(t); clearInterval(t); }); mt = []; }
const stage = html => { $("miniStage").innerHTML = `<div>${html}</div>`; };
const onEnter = (el, fn) => el.addEventListener("keydown", e => { if (e.key === "Enter") fn(); });

function miniDone(k, score, detail = "", pts = score) {
    clearMini();
    const name = minis[k][0], xp = 5 + pts * 2;
    addXp(xp); played();
    const best = score > (data.miniBest[k] || 0);
    if (best) data.miniBest[k] = score;
    act("🎮 " + name, "Score " + score, detail || "mini game");
    checkAch(); render();
    stage(`<span class="stage-emoji">${best && score > 0 ? "🏆" : "✨"}</span><b>${name}: ${score} pts${best && score > 0 ? " · New best!" : ""}</b><small>${detail}${detail ? " · " : ""}+${xp} XP</small><button class="primary" id="again">Play again</button>`);
    $("again").onclick = () => startMini(k);
}
function gNumber() {
    let lv = 1;
    const round = () => {
        const n = String(Math.floor(Math.random() * 9 * 10 ** (lv - 1)) + 10 ** (lv - 1));
        stage(`<small>Level ${lv}</small><div class="big">${n}</div>`);
        later(() => {
            stage(`<b>What was the number?</b><input id="mi" inputmode="numeric"><button class="primary" id="mg">Go</button>`);
            const go = () => { if ($("mi").value.trim() === n) { lv++; round(); } else miniDone("number", lv - 1, `Number was ${n}`); };
            $("mg").onclick = go; onEnter($("mi"), go); $("mi").focus();
        }, 1000 + lv * 500);
    };
    round();
}
function gColor() {
    const cols = ["#f28ab2", "#8ec5fc", "#ffe08a", "#9be3b4"];
    let seq = [], pos = 0;
    const next = () => { seq.push(Math.floor(Math.random() * 4)); pos = 0; show(); };
    const show = () => {
        stage(`<small>Round ${seq.length}</small><div class="pads">${cols.map((c, i) => `<button class="pad" data-i="${i}" style="background:${c}" disabled></button>`).join("")}</div><small id="ms">Watch… 👀</small>`);
        const pads = [...$("miniStage").querySelectorAll(".pad")];
        seq.forEach((s, k) => later(() => { pads[s].classList.add("lit"); tone(300 + s * 120); later(() => pads[s].classList.remove("lit"), 350); }, 600 + k * 700));
        later(() => {
            $("ms").textContent = "Your turn! ✨";
            pads.forEach(p => {
                p.disabled = false;
                p.onclick = () => {
                    const i = +p.dataset.i; tone(300 + i * 120);
                    if (i !== seq[pos]) return miniDone("color", seq.length - 1);
                    pos++; if (pos === seq.length) later(next, 500);
                };
            });
        }, 600 + seq.length * 700);
    };
    next();
}
function gTap() {
    let n = 0, t = 10, on = false;
    stage(`<b id="tt">⏱ 10s</b><button class="primary bigbtn" id="tb">TAP!</button><b id="tn">0</b>`);
    $("tb").onclick = () => {
        if (!on) { on = true; every(() => { t--; $("tt").textContent = "⏱ " + t + "s"; if (t <= 0) miniDone("tap", n, `${n} taps`, Math.round(n / 4)); }, 1000); }
        n++; $("tn").textContent = n; tone(600, .03);
    };
}
function gMath() {
    let sc = 0, t = 30, ans = 0;
    stage(`<b id="mtime">⏱ 30s · Score 0</b><div class="big" id="mq"></div><input id="mi" inputmode="numeric"><small>Type the answer + Enter</small>`);
    const q = () => {
        const a = 1 + Math.floor(Math.random() * 12), b = 1 + Math.floor(Math.random() * 12), op = ["+", "−", "×"][Math.floor(Math.random() * 3)];
        ans = op === "+" ? a + b : op === "−" ? a - b : a * b;
        $("mq").textContent = `${a} ${op} ${b} = ?`; $("mi").value = "";
    };
    const upd = () => { const e = $("mtime"); if (e) e.textContent = `⏱ ${t}s · Score ${sc}`; };
    q(); $("mi").focus();
    onEnter($("mi"), () => { if ($("mi").value !== "" && +$("mi").value === ans) { sc++; tone(800, .06); } q(); upd(); });
    every(() => { t--; upd(); if (t <= 0) miniDone("math", sc); }, 1000);
}
const words = ["rainbow", "planet", "pillow", "garden", "cookie", "bubble", "pencil", "sunset", "flower", "puzzle", "cherry", "castle"];
function gWord() {
    let r = 0, sc = 0; const pool = shuffle(words);
    const round = () => {
        if (r >= 5) return miniDone("word", sc);
        const w = pool[r]; let s = w;
        while (s === w) s = shuffle(w.split("")).join("");
        stage(`<small>Word ${r + 1}/5</small><div class="big">${s.toUpperCase()}</div><input id="mi"><button class="primary" id="mg">Check</button>`);
        const go = () => { if ($("mi").value.trim().toLowerCase() === w) { sc++; tone(800, .1); } r++; round(); };
        $("mg").onclick = go; onEnter($("mi"), go); $("mi").focus();
    };
    round();
}
function gOdd() {
    const pairs = [["🐻", "🐼"], ["🍓", "🍒"], ["🌸", "🌼"], ["🌙", "🌛"], ["😀", "😃"], ["🍩", "🍪"]];
    let sc = 0, t = 20, size = 3;
    const round = () => {
        const [a, b] = pairs[Math.floor(Math.random() * pairs.length)], odd = Math.floor(Math.random() * size * size);
        stage(`<b id="mtime">⏱ ${t}s · Found ${sc}</b><div class="oddgrid" style="grid-template-columns:repeat(${size},42px)">${Array.from({ length: size * size }, (_, i) => `<button class="oddbtn" data-i="${i}">${i === odd ? b : a}</button>`).join("")}</div>`);
        $("miniStage").querySelectorAll(".oddbtn").forEach(btn => btn.onclick = () => {
            if (+btn.dataset.i === odd) { sc++; size = Math.min(6, 3 + Math.floor(sc / 3)); tone(800, .06); } else { t = Math.max(0, t - 2); tone(200, .1); }
            round();
        });
    };
    round();
    every(() => { t--; const el = $("mtime"); if (el) el.textContent = `⏱ ${Math.max(0, t)}s · Found ${sc}`; if (t <= 0) miniDone("odd", sc); }, 1000);
}
function gReact() {
    let r = 0; const times = [];
    const round = () => {
        stage(`<small>Round ${r + 1}/3</small><button class="reactbox wait" id="rb">Wait for green…</button>`);
        let ready = false, t0 = 0; const rb = $("rb");
        const tm = later(() => { ready = true; t0 = performance.now(); rb.className = "reactbox go"; rb.textContent = "TAP NOW!"; }, 1000 + Math.random() * 3000);
        rb.onclick = () => {
            if (!ready) { clearTimeout(tm); rb.textContent = "Too early! Tap to retry"; rb.onclick = round; return; }
            times.push(performance.now() - t0); r++;
            if (r >= 3) { const avg = times.reduce((x, y) => x + y) / 3; miniDone("react", Math.max(1, Math.round((700 - avg) / 25)), `${Math.round(avg)} ms average`); }
            else round();
        };
    };
    round();
}
function gMissing() {
    let r = 0, sc = 0;
    const round = () => {
        if (r >= 5) return miniDone("missing", sc);
        const n = 4 + Math.floor(r / 2), all = shuffle([...sets.food, ...sets.nature, ...sets.animals]).slice(0, n);
        stage(`<small>Round ${r + 1}/5 · Remember!</small><div class="big">${all.join(" ")}</div>`);
        later(() => {
            const gone = all[Math.floor(Math.random() * n)];
            stage(`<b>Which one is missing?</b><div class="big">${all.filter(e => e !== gone).join(" ")}</div><div class="opts">${shuffle(all).map(e => `<button class="soft" data-e="${e}">${e}</button>`).join("")}</div>`);
            $("miniStage").querySelectorAll("[data-e]").forEach(b => b.onclick = () => { if (b.dataset.e === gone) { sc++; tone(800, .1); } r++; round(); });
        }, 2200 + n * 300);
    };
    round();
}
function gGuess() {
    const n = 1 + Math.floor(Math.random() * 50); let tries = 6;
    stage(`<b>I'm thinking of a number from 1 to 50</b><small id="gh">${tries} tries left</small><input id="mi" inputmode="numeric"><button class="primary" id="mg">Guess</button>`);
    const go = () => {
        const v = +$("mi").value; $("mi").value = ""; if (!v) return;
        tries--;
        if (v === n) return miniDone("guess", tries + 2, `Found ${n}!`, tries + 2);
        if (tries <= 0) return miniDone("guess", 0, `It was ${n}`);
        $("gh").textContent = `${v < n ? "Higher ⬆️" : "Lower ⬇️"} · ${tries} tries left`;
    };
    $("mg").onclick = go; onEnter($("mi"), go); $("mi").focus();
}
const typeWords = ["happy", "memory", "sparkle", "rainbow", "cookie", "kitten", "bubble", "smile", "dream", "cloud"];
function gTyping() {
    const list = shuffle(typeWords).slice(0, 5); let i = 0; const t0 = performance.now();
    const round = () => {
        if (i >= 5) { const s = (performance.now() - t0) / 1000; return miniDone("typing", Math.max(1, Math.round(30 - s)), `${s.toFixed(1)} seconds`); }
        stage(`<small>${i + 1}/5</small><div class="big">${list[i]}</div><input id="mi" autocomplete="off">`);
        $("mi").focus();
        $("mi").oninput = () => { if ($("mi").value.toLowerCase() === list[i]) { i++; tone(700, .05); round(); } };
    };
    round();
}
const minis = {
    number: ["Number Memory", gNumber], color: ["Color Genius", gColor], tap: ["Quick Tap", gTap], math: ["Math Sprint", gMath],
    word: ["Word Scramble", gWord], odd: ["Odd One Out", gOdd], react: ["Reaction Rush", gReact],
    missing: ["Missing Emoji", gMissing], guess: ["Number Guess", gGuess], typing: ["Speed Typer", gTyping]
};
function startMini(k) {
    clearMini();
    $("miniGrid").classList.add("hidden"); $("miniStage").classList.remove("hidden"); $("miniBack").classList.remove("hidden");
    minis[k][1]();
}
function exitMini() {
    clearMini();
    $("miniGrid").classList.remove("hidden"); $("miniStage").classList.add("hidden"); $("miniBack").classList.add("hidden");
}

/* ================= RENDER ================= */
const row = (l, r, cls = "") => `<div class="row ${cls}"><span>${l}</span><b>${r}</b></div>`;

function render() {
    const lv = lvl(), inLv = data.xp % 100, s = stats();
    document.body.dataset.theme = data.theme;
    document.body.classList.toggle("no-fx", !data.fx);
    $("mxp").textContent = $("xp").textContent = data.xp;
    $("levelTile").textContent = $("level").textContent = lv;
    $("streak").textContent = data.streak + (data.streak === 1 ? " day" : " days");
    $("best").textContent = data.best ?? "—";
    $("gamesT").textContent = s.games;
    $("levelName").textContent = LEVELS[Math.min(lv - 1, LEVELS.length - 1)];
    $("levelText").textContent = `${inLv} / 100 XP to next level`;
    $("xpProgress").style.width = inLv + "%";
    $("dailyText").textContent = data.dailyClaimed === today() ? "🌞 Daily bonus collected. Come back tomorrow!" : "🌞 Win a Memory Match today for +50 bonus XP.";
    $("sideName").textContent = $("helloName").textContent = data.name;
    $("sideAvatar").textContent = $("helloAvatar").textContent = data.avatar;
    $("recent").innerHTML = data.activity.length ? data.activity.slice(0, 4).map(a => row(`${esc(a.t)}<br><small>${esc(a.sub)}</small>`, esc(a.s))).join("") : '<p class="muted">Play a game to see activity here.</p>';

    /* achievements */
    $("achCount").textContent = `${data.ach.filter(id => ACH.some(a => a[0] === id)).length} / ${ACH.length}`;
    $("achGrid").innerHTML = ACH.map(([id, e, n, d, f, g]) => {
        const done = data.ach.includes(id), v = Math.min(f(s), g);
        return `<div class="ach ${done ? "done" : "locked"}"><span>${e}</span><b>${n}</b><small>${d}</small><div class="track"><div style="width:${v / g * 100}%"></div></div><small>${done ? "✅ Unlocked" : `${v} / ${g}`}</small></div>`;
    }).join("");

    /* stats */
    const tiles = [["GAMES PLAYED", s.games], ["WINS", s.wins], ["WIN RATE", s.rate + "%"], ["PAIRS MATCHED", s.pairs], ["TOTAL MOVES", s.moves],
    ["AVERAGE SCORE", s.avg], ["BEST SCORE", data.best ?? "—"], ["BEST TIME", s.bestTime === null ? "—" : format(s.bestTime)], ["XP · LEVEL", `${data.xp} · ${lv}`], ["STREAK", data.streak + "d"]];
    $("statTiles").innerHTML = tiles.map(([l, v]) => `<article><small>${l}</small><b>${v}</b></article>`).join("");
    const last = data.records.slice(-10).map(r => r.score), mx = Math.max(1, ...last);
    $("performanceBars").innerHTML = last.length ? last.map(v => `<div class="performance-bar" title="${v}" style="height:${Math.max(6, v / mx * 100)}%"></div>`).join("") : '<p class="muted">No games yet.</p>';
    $("statHistory").innerHTML = data.activity.length ? data.activity.slice(0, 8).map(a => row(`${esc(a.t)}<br><small>${esc(a.sub)}</small>`, esc(a.s))).join("") : '<p class="muted">Nothing here yet.</p>';

    renderLb();

    /* friend history */
    $("chHistory").innerHTML = data.challenges.length ? data.challenges.map(c => row(`vs ${esc(c.by)} · ${c.d}/${c.t}<br><small>You ${c.mine} · Them ${c.theirs}</small>`, c.result === "win" ? "🏆 Won" : c.result === "tie" ? "🤝 Tie" : "Lost")).join("") : '<p class="muted">No finished challenges yet.</p>';

    /* settings */
    $("appTheme").value = data.theme;
    $("fxToggle").textContent = data.fx ? "On" : "Off";
    $("soundToggle").textContent = data.sound ? "On 🔊" : "Off 🔇";
    $("defDiff").value = data.defDiff; $("defCards").value = data.defCards;
    $("profileInfo").textContent = `${data.avatar} ${data.name} · Level ${lv} · ${data.xp} XP`;
    save();
}

function renderLb() {
    const f = $("lbFilter").value;
    let list = data.leaderboard.map(l => ({ ...l, diff: l.diff || l.mode }));
    if (f === "recent") list = [...list].sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, 10).sort((a, b) => b.score - a.score);
    else if (f !== "all") list = list.filter(l => l.diff === f);
    const mineIdx = list.findIndex(l => l.name === data.name && l.avatar === data.avatar);
    const wins = data.leaderboard.filter(l => l.name === data.name).length;
    $("lbSummary").innerHTML = [["YOUR RANK", mineIdx >= 0 ? "#" + (mineIdx + 1) : "—"], ["XP", data.xp], ["LEVEL", lvl()], ["WINS", wins]]
        .map(([l, v]) => `<div><small>${l}</small><b>${v}</b></div>`).join("");
    $("lbList").innerHTML = list.length
        ? list.slice(0, 10).map((l, i) => row(`#${i + 1} ${l.avatar} ${esc(l.name)}<br><small>${esc(l.diff)} · ${esc(l.mode)}${l.lvl ? ` · Lv ${l.lvl} · ${l.xp} XP` : ""}</small>`, l.score, i === mineIdx ? "me" : "")).join("")
        : '<p class="muted">No local scores yet. Win a game!</p>';
}

/* ================= INIT ================= */
function confirmBtn(id, label, fn) {
    const b = $(id); let armed = false, t;
    b.onclick = () => {
        if (!armed) { armed = true; b.textContent = "Tap again to confirm"; t = setTimeout(() => { armed = false; b.textContent = label; }, 4000); }
        else { clearTimeout(t); armed = false; b.textContent = label; fn(); }
    };
}

function init() {
    /* navigation */
    window.addEventListener("hashchange", () => go(location.hash.slice(1)));
    $("menuBtn").onclick = () => { const o = document.body.classList.toggle("menu-open"); $("menuBtn").setAttribute("aria-expanded", o); };
    $("scrim").onclick = closeMenu;
    $("quickPlay").onclick = () => playMode(mode());
    document.querySelectorAll(".tab").forEach(t => t.onclick = () => selectTab(t.dataset.tab));
    document.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => playMode(b.dataset.mode));
    document.querySelectorAll("[data-mini]").forEach(b => b.onclick = () => startMini(b.dataset.mini));
    $("miniBack").onclick = exitMini;

    /* game */
    ["difficulty", "mode", "cardTheme"].forEach(id => $(id).onchange = newGame);
    $("newBtn").onclick = newGame; $("againBtn").onclick = newGame;
    $("closeWin").onclick = () => $("winModal").classList.add("hidden");
    $("hintBtn").onclick = hint; $("timeBtn").onclick = boost;
    $("pauseBtn").onclick = togglePause; $("resumeBtn").onclick = togglePause;

    /* friend */
    $("makeChallenge").onclick = makeLink; $("copyChallenge").onclick = copyLink;
    $("joinBtn").onclick = () => { const c = parseChallenge($("joinInput").value); if (!c) return say("That code or link isn't valid 🤔"); setChal(c, false); say("Challenge loaded 💌"); };

    /* settings */
    $("playerName").value = data.name; $("avatar").value = data.avatar;
    $("playerName").oninput = e => { data.name = e.target.value.trim() || "Player"; showTurn(); render(); };
    $("avatar").onchange = e => { data.avatar = e.target.value; showTurn(); render(); };
    $("appTheme").onchange = e => { data.theme = e.target.value; render(); };
    $("fxToggle").onclick = () => { data.fx = !data.fx; render(); };
    $("soundToggle").onclick = () => setSound(!data.sound);
    $("defDiff").onchange = e => { data.defDiff = e.target.value; render(); say("Default difficulty saved"); };
    $("defCards").onchange = e => { data.defCards = e.target.value; render(); say("Default cards saved"); };
    $("lbFilter").onchange = renderLb;
    $("restoreBtn").onclick = () => { if (data.activeGame && restoreGame(data.activeGame)) { nav("play"); selectTab("mmPane"); } else say("No saved game to restore"); };
    confirmBtn("clearBtn", "Clear game history", () => { data.activity = []; data.records = []; data.leaderboard = []; data.challenges = []; render(); say("History cleared"); });
    confirmBtn("resetBtn", "Reset all progress", () => {
        const keep = { name: data.name, avatar: data.avatar, theme: data.theme, sound: data.sound, fx: data.fx, defDiff: data.defDiff, defCards: data.defCards };
        data = { ...DEF, ...keep }; newGame(); render(); say("Progress reset");
    });
    if (data.sound) document.addEventListener("pointerdown", music, { once: true });

    /* start state: URL challenge > saved game > defaults */
    $("difficulty").value = data.defDiff; $("cardTheme").value = data.defCards;
    const q = location.search, c = q ? parseChallenge(q) : null;
    if (c) {
        $("mode").value = c.m; $("difficulty").value = c.d; $("cardTheme").value = c.t; chal = c; newGame();
        history.replaceState(null, "", location.pathname + "#play");
        say(`${c.by} challenged you! Beat ${c.s} points 💌`);
    } else if (!(data.activeGame && restoreGame(data.activeGame))) newGame();
    renderChal();
    go(location.hash.slice(1) || "home");
}
init();

/* =====================================================
   ✨ SPARKLE & INTERACTION EFFECTS (preserved)
   Lightweight: max 36 live particles, throttled trail,
   pointer-events:none layer, auto-cleanup, reduced-motion aware.
   Touch: no continuous trail, tap bursts only.
   ===================================================== */
(function () {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const layer = document.createElement("div");
    layer.className = "fx-layer"; layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
    const colors = ["var(--spark1)", "var(--spark2)", "var(--spark3)"], MAX = 36;
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const off = () => reduce.matches || !data.fx;

    function spark(x, y, o = {}) {
        if (off() || layer.childElementCount >= MAX) return;
        const s = document.createElement("i");
        s.className = "fx-spark";
        const size = o.size || 6 + Math.random() * 7, dx = o.dx ?? Math.random() * 30 - 15, dy = o.dy ?? 10 + Math.random() * 22;
        s.style.cssText = `left:${x}px;top:${y}px;--s:${size}px;--c:${pick(colors)};--dx:${dx}px;--dy:${dy}px;--r:${Math.random() * 180 - 90}deg;--d:${o.d || 700 + Math.random() * 500}ms`;
        s.addEventListener("animationend", () => s.remove(), { once: true });
        layer.appendChild(s);
    }
    function burst(x, y) {
        if (off()) return;
        const r = document.createElement("b");
        r.className = "fx-ripple"; r.style.cssText = `left:${x}px;top:${y}px;--c:${pick(colors)}`;
        r.addEventListener("animationend", () => r.remove(), { once: true });
        layer.appendChild(r);
        const n = 7;
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = 22 + Math.random() * 20;
            spark(x, y, { dx: Math.cos(a) * d, dy: Math.sin(a) * d, size: 5 + Math.random() * 6, d: 600 + Math.random() * 250 });
        }
    }
    /* 1. cursor trail (mouse/pen only, throttled) */
    let last = 0;
    document.addEventListener("pointermove", e => {
        if (e.pointerType === "touch") return;
        const now = performance.now();
        if (now - last < 55) return; last = now;
        spark(e.clientX + (Math.random() * 10 - 5), e.clientY + (Math.random() * 10 - 5));
    }, { passive: true });
    /* 2. click / tap burst */
    const CLICKABLE = "button, a, select, label, h1, h2, h3, .pill, .eyebrow, .dash-card, .game-card, .memory-card, .ach, .mode-card, .row, .tile, .stats-grid article";
    document.addEventListener("pointerdown", e => {
        const el = e.target.closest && e.target.closest(CLICKABLE);
        if (!el || el.disabled) return;
        burst(e.clientX, e.clientY);
    }, { passive: true });
    /* 3. bounce pop */
    document.addEventListener("click", e => {
        if (off()) return;
        const b = e.target.closest && e.target.closest("button:not(:disabled):not(.pad):not(.memory-card), .dash-card, .game-card");
        if (!b) return;
        b.classList.remove("fx-pop"); void b.offsetWidth; b.classList.add("fx-pop");
        const done = ev => { if (ev.target !== b) return; b.classList.remove("fx-pop"); b.removeEventListener("animationend", done); };
        b.addEventListener("animationend", done);
    });
})();
