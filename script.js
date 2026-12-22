/* ===== ONLINE SETUP (optional): paste your Supabase values here to switch on accounts, friends, leagues & online leaderboards ===== */
window.MC_CONFIG = window.MC_CONFIG || { SUPABASE_URL: "", SUPABASE_ANON_KEY: "" };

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
const THEMES = ["cocoa", "caramel", "midnight", "galaxy", "forest", "rose", "cbsky", "cbcontrast"];
const MODES = ["solo", "duo", "treasure", "timed"];
const VIEWS = ["home", "play", "modes", "friend", "achievements", "stats", "leaderboard", "preferences"];
const LEVELS = ["Little learner", "Brain sprout", "Memory maker", "Puzzle pro", "Mind wizard", "Memory legend"];

const DEF = {
    name: "Player", avatar: "🐰", theme: "cocoa", xp: 0, best: null, streak: 0, lastPlayed: "", dailyClaimed: "",
    ach: [], records: [], activity: [], leaderboard: [], miniBest: {}, treasureWins: 0, maxCombo: 0,
    challenges: [], sound: false, fx: true, defDiff: "easy", defCards: "animals",
    coins: 0, freezes: 1, bestStreak: 0, log: [], daily: {}, dailyRun: "", mdiff: "medium", tsize: 0,
    haptics: true, remind: false, remindAt: "19:00", lastRemind: "", setupDone: false, lastRes: null
};
const REMOVED = ["pet", "accessories", "equipped", "stickers", "wheelClaimed", "missions", "trophies",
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
if (!data.daily || typeof data.daily !== "object") data.daily = {};
if (!Array.isArray(data.log)) data.log = [];
data.coins = +data.coins || 0; data.freezes = data.freezes ?? 1; data.bestStreak = Math.max(data.bestStreak || 0, data.streak || 0);
data.mdiff = ["easy", "medium", "hard"].includes(data.mdiff) ? data.mdiff : "medium"; data.tsize = [0, 1, 2].includes(data.tsize) ? data.tsize : 0;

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
const utcDay = () => new Date().toISOString().slice(0, 10);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mk = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const r32 = () => (Math.random() * 4294967296) >>> 0;
const rid = () => Math.random().toString(36).slice(2, 8);
const MDI = () => ({ easy: 0, medium: 1, hard: 2 }[data.mdiff] ?? 1);
const DM = { easy: 1, medium: 1.5, hard: 2 };
const flame = n => n >= 100 ? "👑🔥" : n >= 30 ? "🔥🔥🔥" : n >= 7 ? "🔥🔥" : "🔥";
let RNG = null, curSeed = 0, moveLog = [];
function addCoins(n) { data.coins += n; }

function save() { try { localStorage.setItem("memoryClubData", JSON.stringify(data)); } catch (e) { } }
function say(m) {
    $("toast").textContent = m; $("toast").classList.add("show");
    clearTimeout(say.t); say.t = setTimeout(() => $("toast").classList.remove("show"), 2100);
}
function shuffle(a) {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor((RNG ? RNG() : Math.random()) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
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
const dnum = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
function played() {
    const t = today();
    if (data.lastPlayed === t) return;
    const gap = data.lastPlayed ? dnum(t) - dnum(data.lastPlayed) : 0, missed = gap - 1;
    if (!data.lastPlayed || gap < 1) data.streak = Math.max(1, data.streak || 0);
    else if (gap === 1) data.streak++;
    else if (missed <= data.freezes) { data.freezes -= missed; data.streak++; say(`❄️ Streak freeze used! Your ${data.streak - 1}-day streak is safe`); }
    else data.streak = 1;
    if (data.streak > 1 && data.streak % 7 === 0 && data.freezes < 2) { data.freezes++; say("❄️ You earned a streak freeze!"); }
    data.bestStreak = Math.max(data.bestStreak || 0, data.streak);
    if ([7, 30, 100].includes(data.streak)) say(`${flame(data.streak)} ${data.streak}-day streak! Amazing!`);
    data.lastPlayed = t;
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
        fast: w.filter(x => x.time <= 45).length, acc90: w.filter(x => (x.acc || 0) >= 90).length, hard: w.filter(x => x.diff === "hard").length, sharp: w.filter(x => x.sharp).length, perfect: w.filter(x => x.perfect).length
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
    ["perfect", "✨", "Perfect Match", "Win with zero wrong guesses", s => s.perfect, 1],
    ["acc", "🎯", "Accuracy Ace", "Win with 90%+ accuracy", s => s.acc90, 1],
    ["hard", "🏔️", "Hard Winner", "Win a game on Hard", s => s.hard, 1],
    ["flame7", "🔥", "7-day Flame", "Reach a 7-day streak", () => data.bestStreak, 7],
    ["flame30", "🔥", "30-day Blaze", "Reach a 30-day streak", () => data.bestStreak, 30],
    ["flame100", "👑", "100-day Inferno", "Reach a 100-day streak", () => data.bestStreak, 100]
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
        seconds, left, moves, matched, hints, boosts, combo, peak, turn, scores, started, treasureEmoji, tBonus, seed: curSeed, moveLog
    };
}
function saveGame() { if (!finished && $("board").children.length) { data.activeGame = snapshot(); save(); } }

function newGame(seed) {
    curSeed = typeof seed === "number" ? seed >>> 0 : r32(); RNG = mk(curSeed); moveLog = []; data.dailyRun = "";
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
    treasureEmoji = em[Math.floor(RNG() * em.length)];
    layout(em.length);
    $("board").innerHTML = "";
    shuffle([...em, ...em]).forEach((e, i) => $("board").appendChild(cardFor(e, i)));
    RNG = null;
    showTurn();
    delete data.activeGame; save();
}

function restoreGame(s) {
    if (!s || !Array.isArray(s.deck) || !s.deck.length) return false;
    clearInterval(timer);
    $("difficulty").value = s.difficulty || "easy"; $("mode").value = MODES.includes(s.mode) ? s.mode : "solo"; $("cardTheme").value = s.cardTheme || "animals";
    first = second = null; locked = paused = finished = started = false;
    ({ seconds = 0, moves = 0, matched = 0, combo = 0, peak = 0, turn = 1, tBonus = 0 } = s);
    curSeed = s.seed || 0; moveLog = s.moveLog || []; left = s.left ?? limit(); hints = s.hints ?? 3; boosts = s.boosts ?? 1; scores = s.scores || [0, 0]; treasureEmoji = s.treasureEmoji || "💎";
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
    moveLog.push(first.dataset.emoji === second.dataset.emoji ? "🟩" : "🟥");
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
    const acc = moves ? Math.min(1, n / moves) : 1, spd = Math.max(0, left) / limit(), dm = DM[diff], baseXp = won ? 30 + n * 5 : matched * 2;
    let xp = won ? baseXp + Math.round(baseXp * (dm - 1)) + (acc >= .8 ? 10 : 0) + (spd >= .5 ? 10 : 0) : baseXp;
    let coins = won ? Math.round((10 + n) * dm) + (acc >= .8 ? 5 : 0) + (spd >= .5 ? 5 : 0) : matched;
    const dayK = utcDay(), newDaily = won && data.dailyRun === dayK && !data.daily[dayK];
    if (newDaily) { xp += 40; coins += 30; }
    played();
    let daily = "";
    if (won && data.dailyClaimed !== today()) { data.dailyClaimed = today(); addXp(50); daily = " · 🌞 Daily +50 XP"; }
    addXp(xp); addCoins(coins);
    data.maxCombo = Math.max(data.maxCombo, peak);
    data.records.push({ score, won, moves, time: seconds, diff, mode: md, pairs: matched, acc: Math.round(acc * 100), perfect: won && moves === n, sharp: won && moves <= n + 1, date: Date.now() });
    data.records = data.records.slice(-100);
    if (won) {
        if (data.best === null || score > data.best) data.best = score;
        data.leaderboard.push({ name: data.name, avatar: data.avatar, score, diff, mode: md, xp: data.xp, lvl: lvl(), date: Date.now() });
        data.leaderboard.sort((a, b) => b.score - a.score); data.leaderboard = data.leaderboard.slice(0, 50);
    }
    act(`🧠 Memory Match · ${diff}${won ? "" : " (time up)"}`, "Score " + score, `${moves} moves · ${format(seconds)} · ${md}`);

    let title = won ? "Brilliant matching!" : "Time's up! ⏰", extra = "";
    if (md === "duo" && won) title = scores[0] === scores[1] ? "It's a tie! 🤝" : `Player ${scores[0] > scores[1] ? 1 : 2} wins! 🎉`;
    const chalUsed = chal;
    if (chal) {
        const r = score > chal.s ? "win" : score < chal.s ? "lose" : "tie";
        data.challenges.unshift({ by: chal.by, theirs: chal.s, mine: score, result: r, d: chal.d, t: chal.t, date: Date.now() });
        data.challenges = data.challenges.slice(0, 15);
        extra = r === "win" ? ` 💌 You beat ${chal.by}'s ${chal.s}!` : r === "tie" ? ` 💌 Tied with ${chal.by}!` : ` 💌 ${chal.by} wins with ${chal.s}.`;
        chal = null;
    }
    const res = { seed: curSeed, d: diff, t: $("cardTheme").value, m: md, won, score, moves, time: seconds, acc: Math.round(acc * 100), xp: xp + tBonus, coins, grid: moveLog.join(""), daily: newDaily };
    if (newDaily) data.daily[dayK] = { score, moves, time: seconds, grid: res.grid, acc: res.acc };
    data.lastRes = res; data.dailyRun = "";
    data.log.push({ g: "match", s: score, xp: xp + tBonus, c: coins, acc: res.acc, tm: seconds, mv: moves, d: diff, t: Date.now(), w: won ? 1 : 0 }); data.log = data.log.slice(-300);
    data.activeGame = null;
    $("winIcon").textContent = won ? "🏆" : "⏰"; $("winEyebrow").textContent = won ? "YOU DID IT!" : "NICE TRY!";
    $("winTitle").textContent = title;
    $("winSummary").textContent = md === "duo" && won ? `Pairs: P1 ${scores[0]} · P2 ${scores[1]}` : `Score ${score} · ${moves} moves · ${format(seconds)}.${extra}`;
    $("winRewards").textContent = `✨ +${xp + tBonus} XP · 🪙 +${coins}${daily}${newDaily ? " · 📅 Daily +40 XP +30 🪙" : ""}`;
    $("winModal").classList.remove("hidden");
    tone(880, .2); checkAch(); render();
    if (window.MCX) MCX.end(res, chalUsed);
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
    newGame(opts.seed); nav("play"); selectTab("mmPane");
}
function selectTab(id) {
    ["mmPane", "miniPane", "dailyPane"].forEach(p => $(p).classList.toggle("hidden", p !== id));
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === id));
    if (id !== "mmPane" && started && !finished && !paused) togglePause();
    if (id !== "miniPane") exitMini();
}

/* ================= CHALLENGES ================= */
/* A challenge link holds: difficulty, cards, mode, creator, creator score, id, board SEED, moves, time.
   The seed makes everyone play the exact same card layout, on any device. Without a backend the
   friend's result isn't sent back automatically; with Supabase (online.js) results are stored. */
const enc = a => btoa(unescape(encodeURIComponent(JSON.stringify(a)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = c => JSON.parse(decodeURIComponent(escape(atob(c.replace(/-/g, "+").replace(/_/g, "/")))));
function parseChallenge(txt) {
    txt = (txt || "").trim(); if (!txt) return null;
    try {
        let code = txt;
        if (/[?&=]/.test(txt) || /^https?:/i.test(txt)) {
            const q = new URLSearchParams(txt.slice(txt.indexOf("?") + 1));
            if (q.get("c")) code = q.get("c");
            else if (q.get("d")) return validChal({ d: q.get("d"), t: q.get("t"), m: q.get("m"), by: q.get("by"), s: q.get("s") });
            else return null;
        }
        const [d, t, m, by, s, id, seed, mv, tm] = dec(code);
        return validChal({ d, t, m, by, s, id, seed, mv, tm });
    } catch (e) { return null; }
}
function validChal(c) {
    if (!pairCount[c.d] || !sets[c.t]) return null;
    return { d: c.d, t: c.t, m: ["solo", "treasure", "timed"].includes(c.m) ? c.m : "solo", by: String(c.by || "A friend").slice(0, 16),
        s: Math.max(0, +c.s || 0), id: String(c.id || "").replace(/[^a-z0-9]/gi, "").slice(0, 12), seed: (+c.seed || 0) >>> 0, mv: +c.mv || 0, tm: +c.tm || 0 };
}
function chalLink(o) {
    const code = enc([o.d, o.t, o.m, o.by, o.s, o.id, o.seed, o.mv, o.tm]);
    return { code, url: `${location.href.split(/[?#]/)[0]}?c=${code}` };
}
function makeLink() {
    if (!curSeed) newGame();
    const r = data.lastRes && data.lastRes.seed === curSeed ? data.lastRes : null;
    const o = { d: $("difficulty").value, t: $("cardTheme").value, m: mode() === "duo" ? "solo" : mode(), by: data.name, s: r ? r.score : 0, id: rid(), seed: curSeed, mv: r ? r.moves : 0, tm: r ? r.time : 0 };
    const { code, url } = chalLink(o);
    $("chCode").textContent = code; $("chLink").textContent = url + (r ? "" : "  (no score yet — your friend will play this exact board first-come)");
    $("copyChallenge").disabled = false; $("copyChallenge").dataset.url = url;
    if (window.MCOnline) MCOnline.challenge(o);
}
function copyLink() {
    const url = $("copyChallenge").dataset.url, ok = () => say("Link copied! 💌");
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(ok, () => say("Copy failed. Select the link manually."));
    else { const t = document.createElement("textarea"); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); ok(); } catch (e) { } t.remove(); }
}
function setChal(c, startNow) {
    chal = c;
    if (startNow) playMode(c.m, { d: c.d, t: c.t, seed: c.seed || undefined });
    renderChal();
}
function renderChal() {
    $("chDetails").innerHTML = chal
        ? `<div class="row"><span><b>${esc(chal.by)}</b> challenges you!<br><small>${chal.d} · ${chal.t} cards · ${chal.m} mode${chal.seed ? " · same board for both of you" : ""}${chal.s ? ` · ${chal.mv} moves, ${format(chal.tm)}` : ""}</small></span><b>${chal.s ? "Beat " + chal.s : "Be first!"}</b></div><div class="actions left"><button class="primary" id="chStart">▶ Start challenge</button></div>`
        : "No active challenge.";
    const b = $("chStart"); if (b) b.onclick = () => playMode(chal.m, { d: chal.d, t: chal.t, seed: chal.seed || undefined });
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
    const name = minis[k][0]; pts = Math.round(pts * [1, 1.5, 2][MDI()]);
    const xp = 5 + pts * 2, coins = 2 + Math.floor(pts / 2);
    addXp(xp); addCoins(coins); played();
    data.log.push({ g: k, s: score, xp, c: coins, d: data.mdiff, t: Date.now() }); data.log = data.log.slice(-300);
    const best = score > (data.miniBest[k] || 0);
    if (best) data.miniBest[k] = score;
    act("🎮 " + name, "Score " + score, detail || "mini game");
    checkAch(); render(); if (window.MCX) MCX.mini(k, score, xp);
    stage(`<span class="stage-emoji">${best && score > 0 ? "🏆" : "✨"}</span><b>${name}: ${score} pts${best && score > 0 ? " · New best!" : ""}</b><small>${detail}${detail ? " · " : ""}+${xp} XP · 🪙 +${coins}</small><button class="primary" id="again">Play again</button>`);
    $("again").onclick = () => startMini(k);
}
function gNumber() {
    let lv = 1 + MDI() * 2;
    const round = () => {
        const n = String(Math.floor(Math.random() * 9 * 10 ** (lv - 1)) + 10 ** (lv - 1));
        stage(`<small>Level ${lv}</small><div class="big">${n}</div>`);
        later(() => {
            stage(`<b>What was the number?</b><input id="mi" inputmode="numeric"><button class="primary" id="mg">Go</button>`);
            const go = () => { if ($("mi").value.trim() === n) { lv++; round(); } else miniDone("number", lv - 1 - MDI() * 2, `Number was ${n}`); };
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
        seq.forEach((s, k) => later(() => { pads[s].classList.add("lit"); tone(300 + s * 120); later(() => pads[s].classList.remove("lit"), 350); }, 600 + k * [800, 650, 500][MDI()]));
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
        }, 600 + seq.length * [800, 650, 500][MDI()]);
    };
    next();
}
function gTap() {
    let n = 0, t = [12, 10, 8][MDI()], on = false;
    stage(`<b id="tt">⏱ ${t}s</b><button class="primary bigbtn" id="tb">TAP!</button><b id="tn">0</b>`);
    $("tb").onclick = () => {
        if (!on) { on = true; every(() => { t--; $("tt").textContent = "⏱ " + t + "s"; if (t <= 0) miniDone("tap", n, `${n} taps`, Math.round(n / 4)); }, 1000); }
        n++; $("tn").textContent = n; tone(600, .03);
    };
}
function gMath() {
    let sc = 0, t = [40, 30, 25][MDI()], ans = 0;
    stage(`<b id="mtime">⏱ ${t}s · Score 0</b><div class="big" id="mq"></div><input id="mi" inputmode="numeric"><small>Type the answer + Enter</small>`);
    const q = () => {
        const R = [12, 20, 30][MDI()], a = 1 + Math.floor(Math.random() * R), b = 1 + Math.floor(Math.random() * R), op = ["+", "−", "×"][Math.floor(Math.random() * 3)];
        ans = op === "+" ? a + b : op === "−" ? a - b : a * b;
        $("mq").textContent = `${a} ${op} ${b} = ?`; $("mi").value = "";
    };
    const upd = () => { const e = $("mtime"); if (e) e.textContent = `⏱ ${t}s · Score ${sc}`; };
    q(); $("mi").focus();
    onEnter($("mi"), () => { if ($("mi").value !== "" && +$("mi").value === ans) { sc++; tone(800, .06); } q(); upd(); });
    every(() => { t--; upd(); if (t <= 0) miniDone("math", sc); }, 1000);
}
const words = ["rainbow", "planet", "pillow", "garden", "cookie", "bubble", "pencil", "sunset", "flower", "puzzle", "cherry", "castle", "butterfly", "chocolate", "adventure", "wonderful", "strawberry", "dinosaur", "umbrella", "mountain"];
function gWord() {
    let r = 0, sc = 0; const pool = shuffle(words.filter(w => [w.length <= 6, w.length >= 6 && w.length <= 8, w.length >= 7][MDI()]));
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
    let sc = 0, t = 20, size = 3 + MDI();
    const round = () => {
        const [a, b] = pairs[Math.floor(Math.random() * pairs.length)], odd = Math.floor(Math.random() * size * size);
        stage(`<b id="mtime">⏱ ${t}s · Found ${sc}</b><div class="oddgrid" style="grid-template-columns:repeat(${size},42px)">${Array.from({ length: size * size }, (_, i) => `<button class="oddbtn" data-i="${i}">${i === odd ? b : a}</button>`).join("")}</div>`);
        $("miniStage").querySelectorAll(".oddbtn").forEach(btn => btn.onclick = () => {
            if (+btn.dataset.i === odd) { sc++; size = Math.min(6, 3 + MDI() + Math.floor(sc / 3)); tone(800, .06); } else { t = Math.max(0, t - 2); tone(200, .1); }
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
            if (r >= 3) { const avg = times.reduce((x, y) => x + y) / 3; miniDone("react", Math.max(1, Math.round(([800, 700, 600][MDI()] - avg) / 25)), `${Math.round(avg)} ms average`); }
            else round();
        };
    };
    round();
}
function gMissing() {
    let r = 0, sc = 0;
    const round = () => {
        if (r >= 5) return miniDone("missing", sc);
        const n = 4 + MDI() + Math.floor(r / 2), all = shuffle([...sets.food, ...sets.nature, ...sets.animals]).slice(0, n);
        stage(`<small>Round ${r + 1}/5 · Remember!</small><div class="big">${all.join(" ")}</div>`);
        later(() => {
            const gone = all[Math.floor(Math.random() * n)];
            stage(`<b>Which one is missing?</b><div class="big">${all.filter(e => e !== gone).join(" ")}</div><div class="opts">${shuffle(all).map(e => `<button class="soft" data-e="${e}">${e}</button>`).join("")}</div>`);
            $("miniStage").querySelectorAll("[data-e]").forEach(b => b.onclick = () => { if (b.dataset.e === gone) { sc++; tone(800, .1); } r++; round(); });
        }, [2600, 2200, 1800][MDI()] + n * 300);
    };
    round();
}
function gGuess() {
    const MX = [30, 50, 100][MDI()], n = 1 + Math.floor(Math.random() * MX); let tries = [6, 6, 7][MDI()];
    stage(`<b>I'm thinking of a number from 1 to ${MX}</b><small id="gh">${tries} tries left</small><input id="mi" inputmode="numeric"><button class="primary" id="mg">Guess</button>`);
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
    const list = shuffle(typeWords).slice(0, [4, 5, 7][MDI()]); let i = 0; const t0 = performance.now();
    const round = () => {
        if (i >= list.length) { const s = (performance.now() - t0) / 1000; return miniDone("typing", Math.max(1, Math.round(30 - s)), `${s.toFixed(1)} seconds`); }
        stage(`<small>${i + 1}/${list.length}</small><div class="big">${list[i]}</div><input id="mi" autocomplete="off">`);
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
    $("streak").textContent = flame(data.streak) + " " + data.streak + (data.streak === 1 ? " day" : " days") + " · ❄️" + data.freezes;
    $("best").textContent = data.best ?? "—";
    $("gamesT").textContent = s.games; $("coinsT").textContent = data.coins;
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
        data = { ...JSON.parse(JSON.stringify(DEF)), ...keep }; newGame(); render(); say("Progress reset");
    });
    if (data.sound) document.addEventListener("pointerdown", music, { once: true });

    /* start state: URL challenge > saved game > defaults */
    $("difficulty").value = data.defDiff; $("cardTheme").value = data.defCards;
    const q = location.search, c = q ? parseChallenge(q) : null;
    if (c) {
        $("mode").value = c.m; $("difficulty").value = c.d; $("cardTheme").value = c.t; chal = c; newGame(c.seed || undefined);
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


/* Memory Club upgrade layer. Loads after script.js (uses its globals). */
(() => {
    const DL = { easy: "Easy", medium: "Medium", hard: "Hard" };
    const TL = { animals: "Cute animals", food: "Yummy treats", space: "Space buddies", nature: "Nature magic" };
    const siteUrl = () => location.href.split(/[?#]/)[0];
    const on = (id, ev, fn) => { const e = $(id); if (e) e[ev] = fn; };
    const buzz = p => { if (data.haptics && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { } };

    /* ---------- share cards ---------- */
    const gridOf = g => { const a = Array.from(g || ""); const rows = []; for (let i = 0; i < a.length; i += 6) rows.push(a.slice(i, i + 6).join("")); return rows.join("\n"); };
    const shareText = (title, r, url) => `🧸 Memory Club · ${title}\n${DL[r.d]} · ⏱ ${format(r.time)} · 🎯 ${r.moves} moves · ⭐ ${r.score}\n${gridOf(r.grid)}${url ? "\n" + url : ""}`;
    async function shareOrCopy(text, url) {
        try { if (navigator.share) { await navigator.share({ text, url: url || undefined }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
        try { await navigator.clipboard.writeText(text); say("Result card copied! 📋"); } catch (e) { say("Couldn't copy. Select the text manually."); }
    }

    /* ---------- hooks called from script.js ---------- */
    const dailyNo = () => Math.floor((Date.parse(utcDay()) - Date.UTC(2026, 0, 1)) / 864e5) + 1;
    window.MCX = {
        end(res, used) {
            const box = $("winExtra"); box.innerHTML = "";
            if (res.won && res.m !== "duo") {
                const o = { d: res.d, t: res.t, m: res.m, by: data.name, s: res.score, id: rid(), seed: res.seed, mv: res.moves, tm: res.time };
                const link = res.seed ? chalLink(o).url : "";
                if (res.seed && window.MCOnline) MCOnline.challenge(o);
                const text = shareText(res.daily ? `Daily #${dailyNo()}` : "Memory Match", res, link);
                box.innerHTML = `<pre class="share-pre">${esc(text)}</pre><div class="actions"><button class="soft" data-w="share">📤 Share</button>${link ? '<button class="soft" data-w="link">🔗 Challenge link</button>' : ""}<button class="soft" data-w="again">🔁 Rematch</button></div>`;
                box.dataset.text = text; box.dataset.url = link;
                buzz([40, 60, 40]);
            } else box.innerHTML = '<div class="actions"><button class="soft" data-w="again">🔁 Rematch</button></div>';
            if (window.MCOnline) {
                if (res.won && res.m !== "duo") MCOnline.score({ game: "match", kind: res.daily ? "daily" : "match", diff: res.d, score: res.score, xp: res.xp, day: res.daily ? utcDay() : null });
                if (used && used.id) MCOnline.result(used, res.score);
            }
        },
        mini(k, score, xp) { buzz(25); if (window.MCOnline) MCOnline.score({ game: k, kind: "mini", diff: data.mdiff, score, xp, day: null }); }
    };
    $("winExtra").addEventListener("click", e => {
        const b = e.target.closest("[data-w]"); if (!b) return; const box = $("winExtra");
        if (b.dataset.w === "share") shareOrCopy(box.dataset.text, box.dataset.url);
        else if (b.dataset.w === "link") navigator.clipboard ? navigator.clipboard.writeText(box.dataset.url).then(() => say("Challenge link copied 💌"), () => say("Copy failed")) : say("Copy not supported here");
        else { $("winModal").classList.add("hidden"); newGame(); }
    });

    /* ---------- daily challenge (same board for everyone, seeded by the UTC date) ---------- */
    const dcfg = () => { const day = utcDay(), th = Object.keys(sets); return { day, seed: hash("mc-daily-" + day), d: "medium", t: th[hash("th-" + day) % th.length] }; };
    function playDaily() {
        const c = dcfg(); $("mode").value = "solo"; $("difficulty").value = c.d; $("cardTheme").value = c.t; chal = null;
        newGame(c.seed); data.dailyRun = c.day; save(); nav("play"); selectTab("mmPane"); say(`Daily #${dailyNo()}: same board for everyone 📅`);
    }
    on("dailyPlay", "onclick", playDaily);
    on("homeDaily", "onclick", e => { e.preventDefault(); selectTab("dailyPane"); nav("play"); });
    on("dailyShare", "onclick", () => { const d = data.daily[utcDay()]; if (d) shareOrCopy(shareText(`Daily #${dailyNo()}`, { ...d, d: "medium" }, siteUrl())); });
    function renderDaily() {
        const c = dcfg(), done = data.daily[c.day];
        $("dailyNum").textContent = "#" + dailyNo();
        $("dailyInfo").textContent = `Today: Medium · ${TL[c.t]}. Everyone gets the exact same card layout, so scores are fair. Resets at midnight UTC.`;
        $("dailyStatus").textContent = done ? `✅ Done: ${done.score} ⭐ in ${done.moves} moves (${format(done.time)}). You can replay for practice, no extra reward.` : "Not played yet today. Win it for +40 XP and +30 🪙 bonus.";
        $("dailyShare").disabled = !done;
        const days = Object.keys(data.daily).sort().reverse().slice(0, 7);
        $("dailyHist").innerHTML = days.length ? days.map(k => row(k, data.daily[k].score + " ⭐")).join("") : '<p class="muted tiny">No daily results yet.</p>';
    }

    /* ---------- insights ---------- */
    const GN = { match: "Memory Match", number: "Number Memory", color: "Color Genius", tap: "Quick Tap", math: "Math Sprint", word: "Word Scramble", odd: "Odd One Out", react: "Reaction Rush", missing: "Missing Emoji", guess: "Number Guess", typing: "Speed Typer" };
    const REF = { match: 1100, number: 8, color: 8, tap: 60, math: 15, word: 5, odd: 12, react: 20, missing: 5, guess: 8, typing: 25 };
    const SK = { Memory: ["match", "number"], Speed: ["tap", "react"], Focus: ["color", "word"], Math: ["math", "guess"], Attention: ["odd", "missing", "typing"] };
    const pc = r => Math.min(100, Math.round(r.s / REF[r.g] * 100));
    const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
    function renderInsights() {
        const L = data.log.filter(r => REF[r.g]), day0 = new Date(); day0.setHours(0, 0, 0, 0);
        const rng = (from, to) => L.filter(r => r.t >= from && r.t < to);
        const bars = [...Array(7)].map((_, i) => { const a = new Date(day0); a.setDate(a.getDate() - 6 + i); const t0 = a.getTime(), rs = rng(t0, t0 + 864e5); return { l: a.toLocaleDateString(undefined, { weekday: "short" }), xp: rs.reduce((s, r) => s + (r.xp || 0), 0), n: rs.length }; });
        const mx = Math.max(1, ...bars.map(b => b.xp));
        $("weekChart").innerHTML = bars.map(b => `<div class="wc" title="${b.n} games · ${b.xp} XP"><i style="height:${Math.max(3, b.xp / mx * 100)}%"></i><em>${b.xp}</em><small>${b.l}</small></div>`).join("");
        const t7 = day0.getTime() - 6 * 864e5, cur = rng(t7, Infinity), prev = rng(t7 - 7 * 864e5, t7);
        const cx = cur.reduce((s, r) => s + (r.xp || 0), 0), px = prev.reduce((s, r) => s + (r.xp || 0), 0), dd = bars.filter(b => b.n).length;
        const trend = px ? ` · ${cx >= px ? "▲" : "▼"} ${Math.abs(Math.round((cx - px) / px * 100))}% vs last week` : "";
        $("weekSummary").textContent = cur.length ? `${cur.length} games · ${cx} XP · active ${dd}/7 days${trend}` : "No games in the last 7 days. Play one to start your weekly chart!";
        $("skills").innerHTML = Object.entries(SK).map(([n, gs]) => { const v = avg(L.filter(r => gs.includes(r.g)).slice(-10).map(pc)); return `<div class="skill"><span>${n}<b>${v === null ? "—" : v + "%"}</b></span><div><i style="width:${v || 0}%"></i></div></div>`; }).join("");
        const per = Object.keys(REF).map(g => ({ g, v: avg(L.filter(r => r.g === g).slice(-10).map(pc)) })).filter(x => x.v !== null).sort((a, b) => b.v - a.v);
        $("bestWorst").innerHTML = per.length ? row("⭐ Best game", `${GN[per[0].g]} · ${per[0].v}%`) + (per.length > 1 ? row("🌱 Weakest game", `${GN[per[per.length - 1].g]} · ${per[per.length - 1].v}%`) : "") + '<p class="tiny muted">Based on your last 10 plays of each game.</p>' : '<p class="muted tiny">Play a couple of different games to see your best and weakest.</p>';
        const m = data.log.filter(r => r.g === "match" && r.w), s = stats();
        const recs = [["🏅 Best Memory Match score", data.best ?? "—"], ["⚡ Fastest win", m.length ? format(Math.min(...m.map(r => r.tm))) : "—"], ["🎯 Best accuracy", m.length ? Math.max(...m.map(r => r.acc || 0)) + "%" : "—"], ["🔥 Longest streak", (data.bestStreak || 0) + " days"], ["📅 Daily challenges done", Object.keys(data.daily).length], ["🎮 Mini-game bests", Object.keys(data.miniBest).length + " games"]];
        $("personalRecs").innerHTML = recs.map(r => row(...r)).join("");
    }

    /* ---------- render wrapper ---------- */
    const _render = render;
    render = function () { _render(); try { extras(); } catch (e) { console.error(e); } };
    function applySize() { document.querySelector(".app").style.zoom = [1, 1.12, 1.25][data.tsize] || 1; }
    function extras() {
        $("miniDiff").value = data.mdiff; $("textSize").value = data.tsize;
        $("hapticsToggle").textContent = data.haptics ? "On" : "Off"; $("remindToggle").textContent = data.remind ? "On" : "Off"; $("remindTime").value = data.remindAt;
        applySize(); renderDaily(); renderInsights();
    }
    const _save = save;
    save = function () { _save(); if (window.MCOnline) MCOnline.dirty(); };

    /* ---------- tabs & prefs ---------- */
    document.querySelectorAll("[data-st]").forEach(b => b.onclick = () => { ["statsOverview", "statsInsights"].forEach(i => $(i).classList.toggle("hidden", i !== b.dataset.st)); document.querySelectorAll("[data-st]").forEach(t => t.classList.toggle("active", t === b)); });
    document.querySelectorAll("[data-lbt]").forEach(b => b.onclick = () => { ["lbLocal", "lbOnlineWrap"].forEach(i => $(i).classList.toggle("hidden", i !== b.dataset.lbt)); document.querySelectorAll("[data-lbt]").forEach(t => t.classList.toggle("active", t === b)); if (window.MCOnline) MCOnline.refresh(); });
    on("miniDiff", "onchange", e => { data.mdiff = e.target.value; render(); say("Mini-game level: " + DL[data.mdiff]); });
    on("textSize", "onchange", e => { data.tsize = +e.target.value; render(); });
    on("hapticsToggle", "onclick", () => { data.haptics = !data.haptics; render(); buzz(30); });
    on("remindTime", "onchange", e => { data.remindAt = e.target.value || "19:00"; render(); });
    async function setRemind(v) {
        if (v) {
            if (!("Notification" in window)) { $("remindNote").textContent = "This browser doesn't support notifications."; return false; }
            const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
            if (p !== "granted") { $("remindNote").textContent = "Notifications are blocked. Allow them in your browser settings to get reminders."; return false; }
        }
        data.remind = v; render(); return true;
    }
    on("remindToggle", "onclick", () => setRemind(!data.remind));
    function notify(t, b) { try { navigator.serviceWorker.getRegistration().then(r => r ? r.showNotification(t, { body: b, icon: "icon-192.png" }) : new Notification(t, { body: b })); } catch (e) { } }
    function remindTick() {
        if (!data.remind || !("Notification" in window) || Notification.permission !== "granted") return;
        if (data.lastPlayed === today() || data.lastRemind === today()) return;
        const [h, m] = data.remindAt.split(":").map(Number), n = new Date();
        if (n.getHours() * 60 + n.getMinutes() >= h * 60 + m) { data.lastRemind = today(); save(); notify("🧸 Memory Club", data.streak ? `Keep your ${data.streak}-day streak alive!` : "Time for a little memory magic!"); }
    }
    setInterval(remindTick, 60000); document.addEventListener("visibilitychange", remindTick); remindTick();
    document.addEventListener("click", e => { if (e.target.closest("button,.dash-card,a,.memory-card")) buzz(8); }, true);

    /* ---------- install + offline ---------- */
    let ip = null;
    window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); ip = e; $("installBtn").classList.remove("hidden"); });
    on("installBtn", "onclick", async () => { if (!ip) return; ip.prompt(); await ip.userChoice; ip = null; $("installBtn").classList.add("hidden"); });
    if (/iphone|ipad/i.test(navigator.userAgent)) $("installNote").textContent = "📲 iPhone: tap Share → Add to Home Screen";
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => { });

    /* ---------- 3-step first-time setup ---------- */
    function setup() {
        if (data.setupDone || data.xp > 0 || (data.records && data.records.length)) { data.setupDone = true; return; }
        const m = $("setupModal"); m.classList.remove("hidden"); let s = 1;
        $("setTheme").innerHTML = $("appTheme").innerHTML; $("setTheme").value = data.theme;
        const tg = (id, key, fn) => { $(id).textContent = data[key] ? "On" : "Off"; $(id).onclick = () => { fn ? fn() : (data[key] = !data[key]); $(id).textContent = data[key] ? "On" : "Off"; }; };
        tg("setSound", "sound", () => setSound(!data.sound)); tg("setHaptics", "haptics"); $("setRemind").textContent = "Off";
        let remind = false; $("setRemind").onclick = () => { remind = !remind; $("setRemind").textContent = remind ? "On" : "Off"; };
        const paint = () => { document.querySelectorAll("#setupModal .step").forEach(e => e.classList.toggle("hidden", +e.dataset.s !== s)); $("stepNo").textContent = s; $("stepBack").classList.toggle("hidden", s === 1); $("stepNext").textContent = s === 3 ? "Start playing ✨" : "Next"; };
        $("stepBack").onclick = () => { s--; paint(); };
        $("stepNext").onclick = async () => {
            if (s === 1) { data.name = $("setName").value.trim() || "Player"; data.avatar = $("setAvatar").value; }
            if (s === 2) { data.theme = $("setTheme").value; data.tsize = +$("setText").value; render(); }
            if (s < 3) { s++; paint(); return; }
            if (remind) await setRemind(true);
            data.setupDone = true; m.classList.add("hidden"); $("playerName").value = data.name; $("avatar").value = data.avatar; newGame(); render(); say(`Welcome, ${data.name}! 🧸`);
        };
        paint();
    }
    
    /* ---------- installable app manifest (inline, so no extra files are needed) ---------- */
    try {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="110" fill="#3a2b25"/><circle cx="150" cy="150" r="62" fill="#a8734e"/><circle cx="362" cy="150" r="62" fill="#a8734e"/><ellipse cx="256" cy="280" rx="170" ry="150" fill="#a8734e"/><ellipse cx="256" cy="335" rx="70" ry="52" fill="#efd2b3"/><ellipse cx="256" cy="305" rx="26" ry="18" fill="#3b2418"/><circle cx="195" cy="250" r="17" fill="#3b2418"/><circle cx="317" cy="250" r="17" fill="#3b2418"/></svg>';
        const icon = "data:image/svg+xml," + encodeURIComponent(svg), here = siteUrl();
        const man = { name: "Memory Club", short_name: "MemoryClub", start_url: here, scope: here, display: "standalone", background_color: "#2b1f1a", theme_color: "#2b1f1a", icons: [{ src: icon, sizes: "any", type: "image/svg+xml", purpose: "any" }] };
        const l = document.createElement("link"); l.rel = "manifest"; l.href = "data:application/manifest+json," + encodeURIComponent(JSON.stringify(man)); document.head.appendChild(l);
        const f = document.createElement("link"); f.rel = "icon"; f.href = icon; document.head.appendChild(f);
    } catch (e) { }
    render(); setup();
})();


/* Memory Club online layer (Supabase). Inactive until config.js has your URL + anon key. */
(() => {
    const cfg = window.MC_CONFIG, ON = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
    const api = window.MCOnline = { score() { }, challenge() { }, result() { }, dirty() { }, refresh() { }, on: ON };
    if (!ON) return;
    $("onlineOff").classList.add("hidden"); $("onlineOn").classList.remove("hidden");
    let sb = null, me = null, prof = null, ready = false, lastKey = "", pushT = null, cloud = null;
    const msg = t => { $("authMsg").textContent = t || ""; };
    const R = (i, p, v, mine) => `<div class="row ${mine ? "me" : ""}"><span>#${i + 1} ${esc(p.avatar || "🐰")} ${esc(p.name || "Player")}</span><b>${v}</b></div>`;
    const LG = { bronze: "🥉 Bronze", silver: "🥈 Silver", gold: "🥇 Gold" };
    const code = () => "MC-" + [...Array(6)].map(() => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
    const snap = () => { const d = JSON.parse(JSON.stringify(data)); delete d.activeGame; return d; };

    function boot() {
        if (window.supabase) return start();
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
        s.onload = start; s.onerror = () => msg("Couldn't load online services (are you offline?)."); document.head.appendChild(s);
    }
    async function start() {
        sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
        const { data: { session } } = await sb.auth.getSession(); await setUser(session && session.user);
        sb.auth.onAuthStateChange((_e, s) => setTimeout(() => setUser(s && s.user), 0));
    }
    async function setUser(u) {
        if ((u && me && u.id === me.id) || (!u && !me)) return;
        me = u || null; ready = false;
        $("authBox").classList.toggle("hidden", !!me); $("acct").classList.toggle("hidden", !me);
        if (!me) { prof = null; renderAll(); return; }
        await ensureProfile(); await reconcile(); renderAll();
    }
    async function ensureProfile() {
        let { data: p } = await sb.from("profiles").select("*").eq("id", me.id).maybeSingle();
        for (let i = 0; !p && i < 5; i++) {
            const { error } = await sb.from("profiles").insert({ id: me.id, name: data.name, avatar: data.avatar, friend_code: code() });
            if (error && !/duplicate|unique/i.test(error.message)) { msg(error.message); return; }
            ({ data: p } = await sb.from("profiles").select("*").eq("id", me.id).maybeSingle());
        }
        prof = p; $("myCode").textContent = p ? p.friend_code : "—";
    }
    async function reconcile() {
        const { data: row } = await sb.from("progress").select("data").eq("user_id", me.id).maybeSingle();
        cloud = row && row.data;
        if (cloud && (cloud.xp || 0) > (data.xp || 0)) {
            $("conflictBox").classList.remove("hidden");
            $("conflictText").textContent = `Cloud: level ${Math.floor(cloud.xp / 100) + 1}, ${cloud.xp} XP · This device: ${data.xp} XP`;
            return;
        }
        $("conflictBox").classList.add("hidden"); ready = true; await push();
    }
    $("cloudUse").onclick = () => { Object.assign(data, cloud); try { localStorage.setItem("memoryClubData", JSON.stringify(data)); } catch (e) { } location.reload(); };
    $("cloudKeep").onclick = async () => { $("conflictBox").classList.add("hidden"); ready = true; await push(); say("Cloud save replaced with this device ☁️"); };
    async function push() {
        if (!me || !ready) return;
        const level = Math.floor((data.xp || 0) / 100) + 1;
        await sb.from("progress").upsert({ user_id: me.id, data: snap(), updated_at: new Date().toISOString() });
        await sb.from("profiles").update({ name: data.name, avatar: data.avatar, streak: data.streak, coins: data.coins, level }).eq("id", me.id);
        lastKey = key();
    }
    const key = () => [data.xp, data.coins, data.streak, data.ach.length, data.name, data.avatar, data.records.length].join("|");
    api.dirty = () => { if (!me || !ready || key() === lastKey) return; clearTimeout(pushT); pushT = setTimeout(push, 5000); };

    api.score = async r => {
        if (!me) return;
        const { error } = await sb.from("scores").insert({ user_id: me.id, game: r.game, kind: r.kind, diff: r.diff, score: r.score, xp: Math.max(0, Math.min(500, r.xp || 0)), day: r.day });
        if (!error) { await ensureProfile(); renderAll(); }
    };
    api.challenge = async o => { if (me) await sb.from("challenges").upsert({ id: o.id, creator: me.id, config: o, creator_score: o.s }); };
    api.result = async (c, score) => { if (me && c.id) await sb.from("challenge_results").upsert({ challenge_id: c.id, user_id: me.id, score }); };
    api.refresh = () => renderAll();

    async function renderAll() {
        if (!sb) return;
        const f = $("lbOnFilter").value; $("lbOnNote").textContent = me ? "" : "Sign in under Challenge a Friend to see the online board.";
        if (!me) { $("lbOnline").innerHTML = ""; $("dailyOnline").innerHTML = '<p class="muted tiny">Sign in under Challenge a Friend to join the online daily board.</p>'; return; }
        const fr = await friendIds(), lists = [];
        let rows = [];
        if (f === "daily") rows = await dailyRows(); else rows = await xpRows(f, fr);
        $("lbOnline").innerHTML = rows.length ? rows.join("") : '<p class="muted tiny">Nothing here yet.</p>';
        $("dailyOnline").innerHTML = (await dailyRows()).join("") || '<p class="muted tiny">No one has finished today\'s daily yet. Be the first!</p>';
        $("friendsRank").innerHTML = (await xpRows("friends", fr)).join("") || '<p class="muted tiny">Add a friend with their code to compare.</p>';
        await renderLeague(); await renderChallenges();
    }
    async function friendIds() { const { data: r } = await sb.from("friendships").select("friend_id").eq("user_id", me.id); return (r || []).map(x => x.friend_id); }
    async function xpRows(f, fr) {
        let q = sb.from("profiles").select("id,name,avatar,xp,weekly_xp").limit(20);
        if (f === "friends") q = q.in("id", [me.id, ...fr]);
        const col = f === "all" ? "xp" : "weekly_xp"; const { data: r } = await q.order(col, { ascending: false });
        return (r || []).map((p, i) => R(i, p, `${p[col]} XP`, p.id === me.id));
    }
    async function dailyRows() {
        const { data: r } = await sb.from("scores").select("score,user_id,profiles(name,avatar)").eq("kind", "daily").eq("day", utcDay()).order("score", { ascending: false }).limit(20);
        return (r || []).map((x, i) => R(i, x.profiles || {}, `${x.score} ⭐`, x.user_id === me.id));
    }
    async function renderLeague() {
        if (!prof) return;
        const { data: p } = await sb.from("profiles").select("league,league_group,weekly_xp").eq("id", me.id).single(); if (!p) return;
        $("leagueTitle").textContent = `${LG[p.league] || p.league} league · ${p.weekly_xp} XP this week`;
        const { data: r } = await sb.from("profiles").select("id,name,avatar,weekly_xp").eq("league", p.league).eq("league_group", p.league_group).order("weekly_xp", { ascending: false }).limit(20);
        $("leagueBox").innerHTML = (r || []).map((x, i) => R(i, x, `${x.weekly_xp} XP`, x.id === me.id)).join("") + '<p class="tiny muted">Top players move up each week, bottom players move down.</p>';
    }
    async function renderChallenges() {
        const { data: r } = await sb.from("challenges").select("id,creator_score,config,challenge_results(score,profiles(name,avatar))").eq("creator", me.id).order("created_at", { ascending: false }).limit(8);
        $("myChallenges").innerHTML = (r || []).length ? r.map(c => { const res = c.challenge_results || []; return `<div class="row"><span>${esc(c.config.d)} · your ${c.creator_score}<br><small>${res.length ? res.map(x => `${esc((x.profiles || {}).name || "Friend")}: ${x.score}${x.score > c.creator_score ? " 🏆" : ""}`).join(" · ") : "No results yet"}</small></span><b>${res.length}</b></div>`; }).join("") : '<p class="muted tiny">Challenges you create while signed in show up here with friends\' results.</p>';
    }

    $("signInBtn").onclick = async () => { msg("Signing in…"); const { error } = await sb.auth.signInWithPassword({ email: $("authEmail").value.trim(), password: $("authPass").value }); msg(error ? error.message : ""); };
    $("signUpBtn").onclick = async () => { msg("Creating account…"); const { data: d, error } = await sb.auth.signUp({ email: $("authEmail").value.trim(), password: $("authPass").value }); msg(error ? error.message : d.session ? "" : "Check your email to confirm, then sign in."); };
    $("signOutBtn").onclick = async () => { await sb.auth.signOut(); say("Signed out"); };
    $("copyCode").onclick = () => navigator.clipboard ? navigator.clipboard.writeText($("myCode").textContent).then(() => say("Friend code copied 👥")) : say("Copy not supported");
    $("addFriendBtn").onclick = async () => {
        const c = $("friendCode").value.trim().toUpperCase(); if (!c) return;
        const { data: name, error } = await sb.rpc("add_friend", { code: c });
        if (error) return say(/self/i.test(error.message) ? "That's your own code 😄" : /not found/i.test(error.message) ? "No player with that code" : "Couldn't add friend");
        $("friendCode").value = ""; say(`Added ${name}! 🎉`); renderAll();
    };
    $("lbOnFilter").onchange = renderAll;
    boot();
})();
