const $ = id => document.getElementById(id);

const sets = {
    animals: ["🐻", "🐸", "🦊", "🐼", "🐵", "🐰", "🐱", "🐧", "🦁", "🐨", "🐯", "🐹"],
    food: ["🍓", "🍕", "🍩", "🍉", "🍪", "🍒", "🧁", "🍦", "🍇", "🍔", "🍋", "🍭"],
    space: ["🚀", "🪐", "👽", "🌙", "⭐", "☄️", "🛸", "🌎", "🌟", "🌌", "👾", "🛰️"],
    nature: ["🌸", "🌻", "🍀", "🌈", "🍄", "🌵", "🌷", "🦋", "🌼", "🌴", "🍁", "🌺"]
};

const pairCount = { easy: 8, medium: 10, hard: 12 };
const timeLimit = { easy: 90, medium: 120, hard: 150 };

const badgeDefs = [
    ["first", "🌱", "First game"],
    ["pair", "💞", "Pair finder"],
    ["speed", "⚡", "Speedy"],
    ["streak", "🔥", "Combo star"],
    ["collector", "🪙", "Coin collector"],
    ["perfect", "💎", "Sharp memory"],
    ["daily", "🌞", "Daily player"]
];

const trophyDefs = [
    ...badgeDefs,
    ["treasure", "💎", "Treasure seeker"],
    ["pet", "🐾", "Pet parent"],
    ["shopper", "🛍️", "Shop lover"],
    ["mission", "🎯", "Mission ace"],
    ["wheel", "🎡", "Lucky spin"]
];

const stickerDefs = [
    { id: "hello", emoji: "👋", name: "Hello" },
    { id: "star", emoji: "🌟", name: "Star" },
    { id: "heart", emoji: "💖", name: "Love" },
    { id: "brain", emoji: "🧠", name: "Brainy" },
    { id: "crown", emoji: "👑", name: "Royal" },
    { id: "rainbow", emoji: "🌈", name: "Rainbow" },
    { id: "pet", emoji: "🐾", name: "Paw" },
    { id: "diamond", emoji: "💎", name: "Gem" },
    { id: "party", emoji: "🎉", name: "Party" },
    { id: "flower", emoji: "🌸", name: "Bloom" }
];

const shopCatalog = [
    { id: "bow", emoji: "🎀", name: "Pink bow", price: 35, type: "accessory", value: "🎀" },
    { id: "crown", emoji: "👑", name: "Royal crown", price: 80, type: "accessory", value: "👑" },
    { id: "shades", emoji: "🕶️", name: "Cool shades", price: 55, type: "accessory", value: "🕶️" },
    { id: "flower", emoji: "🌸", name: "Flower clip", price: 45, type: "accessory", value: "🌸" },
    { id: "cap", emoji: "🧢", name: "Cute cap", price: 60, type: "accessory", value: "🧢" },
    { id: "sticker-rainbow", emoji: "🌈", name: "Rainbow sticker", price: 25, type: "sticker", value: "rainbow" },
    { id: "sticker-heart", emoji: "💖", name: "Heart sticker", price: 25, type: "sticker", value: "heart" },
    { id: "sticker-star", emoji: "🌟", name: "Star sticker", price: 25, type: "sticker", value: "star" }
];

const defaults = {
    name: "Player",
    avatar: "🐰",
    theme: "cocoa",
    xp: 0,
    coins: 0,
    best: null,
    badges: [],
    history: [],
    leaderboard: [],
    streak: 0,
    lastPlayed: "",
    dailyClaimed: "",
    gamesPlayed: 0,
    totalPairs: 0,
    totalMoves: 0,
    accessories: [],
    equipped: "",
    stickers: ["hello"],
    pet: { happiness: 70, level: 1, name: "Bubbles" },
    wheelClaimed: "",
    missions: {},
    trophies: [],
    treasureWins: 0
};

let stored = {};

try {
    stored = JSON.parse(localStorage.getItem("memoryClubData") || "{}");
} catch (e) {
    stored = {};
}

let data = { ...defaults, ...stored };
data.pet = { ...defaults.pet, ...(stored.pet || {}) };

if (!["cocoa", "caramel", "midnight", "galaxy", "forest", "rose"].includes(data.theme)) {
    data.theme = "cocoa";
}

let first = null;
let second = null;
let locked = false;
let paused = false;
let finished = false;
let started = false;
let seconds = 0;
let left = 90;
let moves = 0;
let matched = 0;
let hints = 3;
let boosts = 1;
let combo = 0;
let turn = 1;
let scores = [0, 0];
let timer = null;
let audio = null;
let sound = false;
let musicTimer = null;
let treasureEmoji = "💎";
let lastScore = 0;

const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

const yesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

const weekKey = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

const esc = s => String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
}[c]));

function save() {
    localStorage.setItem("memoryClubData", JSON.stringify(data));
}

function say(message) {
    $("toast").textContent = message;
    $("toast").classList.add("show");
    clearTimeout(say.t);
    say.t = setTimeout(() => $("toast").classList.remove("show"), 2100);
}

function format(t) {
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

function shuffle(array) {
    array = [...array];
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

function tone(freq = 500, dur = .08, type = "sine") {
    if (!sound) return;
    try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = type;
        oscillator.frequency.value = freq;
        gain.gain.setValueAtTime(.06, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + dur);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        oscillator.stop(audio.currentTime + dur);
    } catch (e) { }
}

function music() {
    if (musicTimer || !sound) return;
    const notes = [523, 659, 784, 659, 587, 698, 880];
    let i = 0;
    musicTimer = setInterval(() => {
        if (sound && !paused) tone(notes[i++ % notes.length], .2, "triangle");
    }, 480);
}

function toggleSound() {
    sound = !sound;
    $("soundBtn").textContent = sound ? "🔊" : "🔇";
    if (sound) {
        tone(650);
        music();
        say("Sound is on 🎵");
    } else {
        clearInterval(musicTimer);
        musicTimer = null;
        say("Sound is off");
    }
}

function currentSnapshot() {
    return {
        difficulty: $("difficulty").value,
        mode: $("mode").value,
        cardTheme: $("cardTheme").value,
        deck: [...document.querySelectorAll(".memory-card")].map(card => ({
            emoji: card.dataset.emoji,
            flipped: card.classList.contains("flipped"),
            matched: card.classList.contains("matched")
        })),
        seconds, left, moves, matched, hints, boosts, combo, turn, scores, started, finished, treasureEmoji
    };
}

function saveGame() {
    if (!finished && $("board").children.length) {
        data.activeGame = currentSnapshot();
        save();
    }
}

function cardFor(emoji, index) {
    const card = document.createElement("button");
    card.className = "memory-card";
    card.type = "button";
    card.dataset.emoji = emoji;
    card.setAttribute("aria-label", "Hidden card " + (index + 1));
    card.textContent = "❔";
    card.addEventListener("click", () => flip(card));
    return card;
}

function restoreGame(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.deck) || !snapshot.deck.length) {
        return false;
    }

    clearInterval(timer);

    $("difficulty").value = snapshot.difficulty || "easy";
    $("mode").value = snapshot.mode || "solo";
    $("cardTheme").value = snapshot.cardTheme || "animals";

    first = second = null;
    locked = false;
    paused = false;
    finished = !!snapshot.finished;
    started = false;

    seconds = snapshot.seconds || 0;
    left = snapshot.left ?? timeLimit[$("difficulty").value];
    moves = snapshot.moves || 0;
    matched = snapshot.matched || 0;
    hints = snapshot.hints ?? 3;
    boosts = snapshot.boosts ?? 1;
    combo = snapshot.combo || 0;
    turn = snapshot.turn || 1;
    scores = snapshot.scores || [0, 0];
    treasureEmoji = snapshot.treasureEmoji || "💎";

    $("board").innerHTML = "";

    const n = pairCount[$("difficulty").value];

    $("board").style.gridTemplateColumns =
        n === 12 ? "repeat(6,minmax(0,1fr))" :
            n === 10 ? "repeat(5,minmax(0,1fr))" :
                "repeat(4,minmax(0,1fr))";

    snapshot.deck.forEach((item, index) => {
        const card = cardFor(item.emoji, index);
        if (item.flipped || item.matched) {
            card.classList.add("flipped");
            card.textContent = item.emoji;
        }
        if (item.matched) {
            card.classList.add("matched");
            card.disabled = true;
        }
        $("board").appendChild(card);
    });

    $("hints").textContent = hints;
    $("boosts").textContent = boosts;
    $("timer").textContent = "⏳ " + format(left);
    $("moves").textContent = moves + " moves";
    $("progress").style.width = matched / n * 100 + "%";
    $("message").textContent = "Your saved game is back. Keep going! 💗";
    $("treasureNote").classList.toggle("hidden", $("mode").value !== "treasure");
    $("pauseBtn").textContent = "⏸ Pause";

    if (!finished && snapshot.started) startTimer();

    return true;
}

function newGame() {
    clearInterval(timer);

    first = second = null;
    locked = paused = finished = started = false;
    moves = matched = seconds = combo = 0;
    turn = 1;
    scores = [0, 0];
    hints = 3;
    boosts = 1;
    left = timeLimit[$("difficulty").value];

    $("hints").textContent = hints;
    $("boosts").textContent = boosts;
    $("timer").textContent = "⏳ " + format(left);
    $("moves").textContent = "0 moves";

    $("turn").textContent = $("mode").value === "duo"
        ? "🐰 Player 1's turn"
        : data.avatar + " " + data.name + "'s turn";

    $("message").textContent = "Pick two cards and find their twins!";
    $("progress").style.width = "0%";
    $("pauseCover").classList.add("hidden");
    $("pauseBtn").textContent = "⏸ Pause";
    $("winModal").classList.add("hidden");
    $("treasureNote").classList.toggle("hidden", $("mode").value !== "treasure");

    const emojis = sets[$("cardTheme").value].slice(0, pairCount[$("difficulty").value]);

    $("board").style.gridTemplateColumns =
        emojis.length === 12 ? "repeat(6,minmax(0,1fr))" :
            emojis.length === 10 ? "repeat(5,minmax(0,1fr))" :
                "repeat(4,minmax(0,1fr))";

    $("board").innerHTML = "";

    shuffle([...emojis, ...emojis]).forEach((emoji, index) => {
        $("board").appendChild(cardFor(emoji, index));
    });

    delete data.activeGame;
    save();
}

function startTimer() {
    if (started || finished || paused) return;

    started = true;

    timer = setInterval(() => {
        if (paused || finished) return;

        seconds++;
        left--;

        $("timer").textContent = "⏳ " + format(Math.max(0, left));
        saveGame();

        if (left <= 0) {
            clearInterval(timer);
            finished = true;
            data.activeGame = null;
            save();

            $("message").textContent = "Time's up! Start a new round. 💗";
            say("Time's up!");
        }
    }, 1000);
}

function flip(card) {
    if (
        locked ||
        paused ||
        finished ||
        card === first ||
        card.classList.contains("matched") ||
        card.classList.contains("flipped")
    ) return;

    startTimer();
    tone(500);

    card.classList.add("flipped");
    card.textContent = card.dataset.emoji;

    if (!first) {
        first = card;
        $("message").textContent = "Great! Find its matching twin. 👀";
        saveGame();
        return;
    }

    second = card;
    moves++;

    $("moves").textContent = moves + " moves";
    check();
}

function check() {
    if (first.dataset.emoji === second.dataset.emoji) {
        const gotTreasure =
            first.dataset.emoji === treasureEmoji &&
            $("mode").value === "treasure";

        first.classList.add("matched");
        second.classList.add("matched");

        first.disabled = true;
        second.disabled = true;

        matched++;
        combo++;

        if ($("mode").value === "duo") {
            scores[turn - 1]++;
        }

        if (gotTreasure) {
            data.treasureWins++;
            data.coins += 25;
            awardBadge("treasure");
            unlockSticker("diamond");
            say("Treasure found! +25 coins 💎");
        }

        $("progress").style.width = matched / pairCount[$("difficulty").value] * 100 + "%";

        $("message").textContent = combo > 1
            ? `🔥 ${combo} matches in a row!`
            : "Yay! A matching pair! 💖";

        tone(740, .13);
        tone(990, .17);

        first = second = null;
        saveGame();

        if (matched === pairCount[$("difficulty").value]) {
            win();
        }
    } else {
        combo = 0;
        locked = true;

        $("message").textContent = "Not a match. Try again! 🌼";

        const a = first;
        const b = second;

        saveGame();

        setTimeout(() => {
            a?.classList.remove("flipped");
            b?.classList.remove("flipped");

            if (a) a.textContent = "❔";
            if (b) b.textContent = "❔";

            first = second = null;
            locked = false;

            if ($("mode").value === "duo") {
                turn = turn === 1 ? 2 : 1;
                $("turn").textContent = `🧸 Player ${turn}'s turn`;
            }

            saveGame();
        }, 850);
    }
}

function awardBadge(id) {
    if (!data.badges.includes(id)) {
        data.badges.push(id);

        if (!data.trophies.includes(id)) {
            data.trophies.push(id);
        }

        say("Achievement unlocked! 🏅");
    }
}

function unlockSticker(id) {
    if (!data.stickers.includes(id)) {
        data.stickers.push(id);
        say("New sticker unlocked! 💌");
    }
}

/* ======== PART 2 — paste this at the END of script.js (after unlockSticker) ======== */

const LEVELS = ["Little learner", "Brain sprout", "Memory maker", "Puzzle pro", "Mind wizard", "Memory legend"];
const lvlOf = xp => Math.floor(xp / 100) + 1;

data.miniBest = data.miniBest || {};
data.recent = data.recent || [];
data.totalScore = data.totalScore || 0;
data.accessories = data.accessories || [];
data.stickers = data.stickers || ["hello"];

/* ---------- streak + missions ---------- */
function played() {
    const t = today();
    if (data.lastPlayed !== t) {
        data.streak = data.lastPlayed === yesterday() ? data.streak + 1 : 1;
        data.lastPlayed = t;
    }
}

const missionDefs = [
    { id: "games", text: "Play 5 Memory Match games", goal: 5, coins: 40 },
    { id: "pairs", text: "Match 40 pairs", goal: 40, coins: 50 },
    { id: "mini", text: "Play 5 mini games", goal: 5, coins: 40 }
];

function weekly() {
    const w = weekKey();
    if (!data.missions || data.missions.week !== w) data.missions = { week: w, progress: {}, done: [] };
    return data.missions;
}

function bump(id, n = 1) {
    const m = weekly();
    m.progress[id] = (m.progress[id] || 0) + n;
    missionDefs.forEach(d => {
        if ((m.progress[d.id] || 0) >= d.goal && !m.done.includes(d.id)) {
            m.done.push(d.id);
            data.coins += d.coins;
            awardBadge("mission");
            unlockSticker("party");
            say(`Mission done! +${d.coins} coins 🎯`);
        }
    });
}

/* ---------- rendering ---------- */
function applyTheme() {
    document.body.dataset.theme = data.theme;
    $("appTheme").value = data.theme;
}

function renderPet() {
    const h = data.pet.happiness;
    $("petFace").textContent = h >= 70 ? "🐥" : h >= 40 ? "🐣" : "🥺";
    $("petName").textContent = data.pet.name;
    $("petMood").textContent = h >= 70 ? "Your pet is feeling happy!" : h >= 40 ? "Your pet is okay. Play with it!" : "Your pet is sad. Feed it! 🍓";
    $("petStatus").textContent = `Pet happiness: ${h}/100`;
    $("petBar").style.width = h + "%";
}

function renderShop() {
    $("shopItems").innerHTML = shopCatalog.map(i => {
        const own = i.type === "accessory" ? data.accessories.includes(i.id) : data.stickers.includes(i.value);
        return `<div class="shop-item"><span>${i.emoji}</span><b>${i.name}</b><small>${own ? "Owned ✅" : "🪙 " + i.price}</small><button data-buy="${i.id}" ${own ? "disabled" : ""}>${own ? "Owned" : "Buy"}</button></div>`;
    }).join("");
    $("shopItems").querySelectorAll("[data-buy]").forEach(b => b.onclick = () => buy(b.dataset.buy));
}

function fillAcc() {
    const owned = shopCatalog.filter(i => i.type === "accessory" && data.accessories.includes(i.id));
    $("accessory").innerHTML = '<option value="">No accessory</option>' +
        owned.map(i => `<option value="${i.value}">${i.emoji} ${i.name}</option>`).join("");
    $("accessory").value = data.equipped;
}

function buy(id) {
    const i = shopCatalog.find(x => x.id === id);
    if (!i) return;
    if (data.coins < i.price) return say("Not enough coins yet 🪙");
    data.coins -= i.price;
    if (i.type === "accessory") { data.accessories.push(i.id); data.equipped = i.value; }
    else unlockSticker(i.value);
    awardBadge("shopper");
    say(`Bought ${i.name}! 🛍️`);
    fillAcc();
    render();
}

function render() {
    const lv = lvlOf(data.xp), inLv = data.xp % 100;
    $("coins").textContent = data.coins;
    $("xp").textContent = data.xp;
    $("streak").textContent = data.streak + (data.streak === 1 ? " day" : " days");
    $("best").textContent = data.best ?? "—";
    $("level").textContent = lv;
    $("levelPill").textContent = "LEVEL " + lv;
    $("levelName").textContent = LEVELS[Math.min(lv - 1, LEVELS.length - 1)];
    $("levelText").textContent = `${inLv} / 100 XP to next level`;
    $("xpProgress").style.width = inLv + "%";

    $("sideName").textContent = $("helloName").textContent = data.name;
    $("sideAvatar").textContent = data.avatar;
    $("helloAvatar").textContent = data.avatar + data.equipped;

    $("dailyText").textContent = data.dailyClaimed === today()
        ? "Daily reward collected! ✅ Come back tomorrow."
        : "Finish a game today to collect your daily reward.";

    renderPet();

    $("badges").innerHTML = badgeDefs.map(([id, e, n]) =>
        `<div class="badge-item ${data.badges.includes(id) ? "" : "locked"}">${e}<small>${n}</small></div>`).join("");

    $("stickerShelf").innerHTML = stickerDefs.map(s =>
        `<div class="sticker ${data.stickers.includes(s.id) ? "" : "locked"}" title="${s.name}">${s.emoji}</div>`).join("");

    const m = weekly();
    $("missionList").innerHTML = missionDefs.map(d => {
        const p = Math.min(m.progress[d.id] || 0, d.goal);
        return `<div class="mission-item"><span>${m.done.includes(d.id) ? "✅" : "🎯"} ${d.text}</span><b>${p}/${d.goal}</b></div>`;
    }).join("");

    $("trophyRoom").innerHTML = trophyDefs.map(([id, e, n]) =>
        `<div class="trophy-item ${data.trophies.includes(id) ? "" : "locked"}" style="${data.trophies.includes(id) ? "" : "opacity:.35;filter:grayscale(1)"}">${e}<small>${n}</small></div>`).join("");

    $("statGames").textContent = data.gamesPlayed;
    $("statPairs").textContent = data.totalPairs;
    $("statMoves").textContent = data.totalMoves;
    $("statAverage").textContent = data.gamesPlayed ? Math.round(data.totalScore / data.gamesPlayed) : 0;

    const mx = Math.max(1, ...data.recent);
    $("performanceBars").innerHTML = data.recent.map(s =>
        `<div class="performance-bar" title="${s}" style="height:${Math.max(6, s / mx * 100)}%"></div>`).join("");

    const g = data.gamesPlayed, ms = [];
    if (g >= 1) ms.push("🌱 First game done");
    if (g >= 10) ms.push("🔥 10 games played");
    if (data.totalPairs >= 50) ms.push("💞 50 pairs matched");
    if (data.streak >= 3) ms.push(`🔥 ${data.streak}-day streak`);
    $("milestones").textContent = ms.length ? ms.join(" · ") : "Play your first game to start your stats journey.";

    $("leaderboard").innerHTML = data.leaderboard.length
        ? data.leaderboard.map((l, i) => `<div class="record-item"><span>#${i + 1} ${l.avatar} ${esc(l.name)}<br><small>${esc(l.mode)}</small></span><b>${l.score}</b></div>`).join("")
        : '<p class="muted">No scores yet. Win a game!</p>';

    $("history").innerHTML = data.history.length
        ? data.history.map(h => `<div class="record-item"><span>${esc(h.title || "Game")}<br><small>${esc(h.sub || "")}</small></span><b>${h.score ?? ""}</b></div>`).join("")
        : '<p class="muted">Nothing here yet.</p>';

    if (data.coins >= 100) awardBadge("collector");
    renderShop();
    save();
}

/* ---------- Memory Match win ---------- */
function win() {
    finished = true;
    clearInterval(timer);
    const diff = $("difficulty").value, mode = $("mode").value, n = pairCount[diff];
    const score = Math.max(0, n * 100 + Math.max(0, left) * 3 - moves * 5);
    const xp = 30 + n * 5;
    let coins = 10 + n + (moves <= n + 3 ? 10 : 0);

    played();
    data.gamesPlayed++;
    data.totalPairs += n;
    data.totalMoves += moves;
    data.totalScore += score;
    data.recent = [...data.recent, score].slice(-7);

    awardBadge("first");
    awardBadge("pair");
    if (seconds <= 45) awardBadge("speed");
    if (combo >= 4) awardBadge("streak");
    if (moves <= n + 1) awardBadge("perfect");

    let dailyTxt = "";
    if (data.dailyClaimed !== today()) {
        data.dailyClaimed = today();
        data.xp += 50;
        coins += 20;
        awardBadge("daily");
        dailyTxt = " · 🌞 Daily +50 XP";
    }

    data.xp += xp;
    data.coins += coins;
    if (data.best === null || score > data.best) data.best = score;

    data.leaderboard.push({ name: data.name, avatar: data.avatar, score, mode: diff });
    data.leaderboard.sort((a, b) => b.score - a.score);
    data.leaderboard = data.leaderboard.slice(0, 5);

    data.history.unshift({ title: `🧠 Memory Match · ${diff}`, score, sub: `${moves} moves · ${format(seconds)}` });
    data.history = data.history.slice(0, 10);

    bump("games");
    bump("pairs", n);
    data.activeGame = null;

    let title = "Brilliant matching!";
    if (mode === "duo") {
        title = scores[0] === scores[1] ? "It's a tie! 🤝" : `Player ${scores[0] > scores[1] ? 1 : 2} wins! 🎉`;
    }

    $("winTitle").textContent = title;
    $("winSummary").textContent = `Score ${score} · ${moves} moves · ${format(seconds)}`;
    $("winRewards").textContent = `✨ +${xp} XP · 🪙 +${coins} coins${dailyTxt}`;
    $("winModal").classList.remove("hidden");
    tone(880, .2);
    render();
}

/* ---------- new round (handles treasure) ---------- */
function startRound() {
    newGame();
    const emojis = [...document.querySelectorAll(".memory-card")].map(c => c.dataset.emoji);
    treasureEmoji = emojis[Math.floor(Math.random() * emojis.length)];
    if ($("mode").value === "treasure") {
        $("treasureNote").textContent = "💎 Treasure hunt: one hidden pair is the treasure. Find it for +25 bonus coins!";
    }
}

/* ======================= MINI GAMES (10) ======================= */
let mt = [];
const later = (f, ms) => { const t = setTimeout(f, ms); mt.push(t); return t; };
const every = (f, ms) => { const t = setInterval(f, ms); mt.push(t); return t; };
function clearMini() { mt.forEach(t => { clearTimeout(t); clearInterval(t); }); mt = []; }
const stage = html => { $("miniStage").innerHTML = `<div>${html}</div>`; };
const onEnter = (el, fn) => el.addEventListener("keydown", e => { if (e.key === "Enter") fn(); });

function miniDone(k, score, detail = "", pts = score) {
    clearMini();
    const name = minis[k][0];
    const xp = 5 + pts * 2, co = 2 + Math.floor(pts / 2);
    data.xp += xp;
    data.coins += co;
    played();
    bump("mini");
    const isBest = score > (data.miniBest[k] || 0);
    if (isBest) data.miniBest[k] = score;
    data.history.unshift({ title: "🎮 " + name, score, sub: detail || "mini game" });
    data.history = data.history.slice(0, 10);
    if (score > 0) unlockSticker("brain");
    render();
    stage(`<span class="stage-emoji">${isBest && score > 0 ? "🏆" : "✨"}</span><b>${name}: ${score} pts${isBest && score > 0 ? " · New best!" : ""}</b><small>${detail} ${detail ? "·" : ""} +${xp} XP · +${co} 🪙</small><button class="primary" id="again">Play again</button>`);
    $("again").onclick = () => startMini(k);
}

/* 1. Number Memory */
function gNumber() {
    let lv = 1;
    const round = () => {
        const n = String(Math.floor(Math.random() * 9 * 10 ** (lv - 1)) + 10 ** (lv - 1));
        stage(`<small>Level ${lv}</small><div class="big">${n}</div>`);
        later(() => {
            stage(`<b>What was the number?</b><input id="mi" inputmode="numeric" style="max-width:200px"><button class="primary" id="mg">Go</button>`);
            const go = () => { if ($("mi").value.trim() === n) { lv++; round(); } else miniDone("number", lv - 1, `Number was ${n}`); };
            $("mg").onclick = go; onEnter($("mi"), go); $("mi").focus();
        }, 1000 + lv * 500);
    };
    round();
}

/* 2. Color Genius */
function gColor() {
    const cols = ["#f28ab2", "#8ec5fc", "#ffe08a", "#9be3b4"];
    let seq = [], pos = 0;
    const next = () => { seq.push(Math.floor(Math.random() * 4)); pos = 0; show(); };
    const show = () => {
        stage(`<small>Round ${seq.length}</small><div class="pads">${cols.map((c, i) => `<button class="pad" data-i="${i}" style="background:${c}" disabled></button>`).join("")}</div><small id="ms">Watch… 👀</small>`);
        const pads = [...$("miniStage").querySelectorAll(".pad")];
        seq.forEach((s, k) => later(() => {
            pads[s].classList.add("lit"); tone(300 + s * 120);
            later(() => pads[s].classList.remove("lit"), 350);
        }, 600 + k * 700));
        later(() => {
            $("ms").textContent = "Your turn! ✨";
            pads.forEach(p => {
                p.disabled = false;
                p.onclick = () => {
                    const i = +p.dataset.i; tone(300 + i * 120);
                    if (i !== seq[pos]) return miniDone("color", seq.length - 1);
                    pos++;
                    if (pos === seq.length) later(next, 500);
                };
            });
        }, 600 + seq.length * 700);
    };
    next();
}

/* 3. Quick Tap */
function gTap() {
    let n = 0, t = 10, on = false;
    stage(`<b id="tt">⏱ 10s</b><button class="primary bigbtn" id="tb">TAP!</button><b id="tn">0</b>`);
    $("tb").onclick = () => {
        if (!on) {
            on = true;
            every(() => {
                t--; $("tt").textContent = "⏱ " + t + "s";
                if (t <= 0) miniDone("tap", n, `${n} taps`, Math.round(n / 4));
            }, 1000);
        }
        n++; $("tn").textContent = n; tone(600, .03);
    };
}

/* 4. Math Sprint */
function gMath() {
    let sc = 0, t = 30, ans = 0;
    stage(`<b id="mtime">⏱ 30s · Score 0</b><div class="big" id="mq"></div><input id="mi" inputmode="numeric" style="max-width:160px"><small>Type the answer + Enter</small>`);
    const q = () => {
        const a = 1 + Math.floor(Math.random() * 12), b = 1 + Math.floor(Math.random() * 12);
        const op = ["+", "−", "×"][Math.floor(Math.random() * 3)];
        ans = op === "+" ? a + b : op === "−" ? a - b : a * b;
        $("mq").textContent = `${a} ${op} ${b} = ?`; $("mi").value = "";
    };
    const upd = () => $("mtime").textContent = `⏱ ${t}s · Score ${sc}`;
    q(); $("mi").focus();
    onEnter($("mi"), () => {
        if ($("mi").value !== "" && +$("mi").value === ans) { sc++; tone(800, .06); }
        q(); upd();
    });
    every(() => { t--; upd(); if (t <= 0) miniDone("math", sc); }, 1000);
}

/* 5. Word Scramble */
const words = ["rainbow", "planet", "pillow", "garden", "cookie", "bubble", "pencil", "sunset", "flower", "puzzle", "cherry", "castle"];
function gWord() {
    let r = 0, sc = 0;
    const pool = shuffle(words);
    const round = () => {
        if (r >= 5) return miniDone("word", sc);
        const w = pool[r]; let s = w;
        while (s === w) s = shuffle(w.split("")).join("");
        stage(`<small>Word ${r + 1}/5</small><div class="big">${s.toUpperCase()}</div><input id="mi" style="max-width:200px"><button class="primary" id="mg">Check</button>`);
        const go = () => { if ($("mi").value.trim().toLowerCase() === w) { sc++; tone(800, .1); } r++; round(); };
        $("mg").onclick = go; onEnter($("mi"), go); $("mi").focus();
    };
    round();
}

/* 6. Odd One Out */
function gOdd() {
    const pairs = [["🐻", "🐼"], ["🍓", "🍒"], ["🌸", "🌼"], ["🌙", "🌛"], ["😀", "😃"], ["🍩", "🍪"]];
    let sc = 0, t = 20, size = 3;
    const round = () => {
        const [a, b] = pairs[Math.floor(Math.random() * pairs.length)];
        const odd = Math.floor(Math.random() * size * size);
        stage(`<b id="mtime">⏱ ${t}s · Found ${sc}</b><div class="oddgrid" style="grid-template-columns:repeat(${size},44px)">${Array.from({ length: size * size }, (_, i) => `<button class="oddbtn" data-i="${i}">${i === odd ? b : a}</button>`).join("")}</div>`);
        $("miniStage").querySelectorAll(".oddbtn").forEach(btn => btn.onclick = () => {
            if (+btn.dataset.i === odd) { sc++; size = Math.min(6, 3 + Math.floor(sc / 3)); tone(800, .06); }
            else { t = Math.max(0, t - 2); tone(200, .1); }
            round();
        });
    };
    round();
    every(() => {
        t--;
        const el = $("mtime"); if (el) el.textContent = `⏱ ${Math.max(0, t)}s · Found ${sc}`;
        if (t <= 0) miniDone("odd", sc);
    }, 1000);
}

/* 7. Reaction Rush */
function gReact() {
    let r = 0; const times = [];
    const round = () => {
        stage(`<small>Round ${r + 1}/3</small><button class="reactbox wait" id="rb">Wait for green…</button>`);
        let ready = false, t0 = 0; const rb = $("rb");
        const tm = later(() => { ready = true; t0 = performance.now(); rb.className = "reactbox go"; rb.textContent = "TAP NOW!"; }, 1000 + Math.random() * 3000);
        rb.onclick = () => {
            if (!ready) { clearTimeout(tm); rb.textContent = "Too early! Tap to retry"; rb.onclick = round; return; }
            times.push(performance.now() - t0); r++;
            if (r >= 3) {
                const avg = times.reduce((x, y) => x + y) / 3;
                miniDone("react", Math.max(1, Math.round((700 - avg) / 25)), `${Math.round(avg)} ms average`);
            } else round();
        };
    };
    round();
}

/* 8. Missing Emoji */
function gMissing() {
    let r = 0, sc = 0;
    const round = () => {
        if (r >= 5) return miniDone("missing", sc);
        const n = 4 + Math.floor(r / 2);
        const all = shuffle([...sets.food, ...sets.nature, ...sets.animals]).slice(0, n);
        stage(`<small>Round ${r + 1}/5 · Remember!</small><div class="big">${all.join(" ")}</div>`);
        later(() => {
            const gone = all[Math.floor(Math.random() * n)];
            stage(`<b>Which one is missing?</b><div class="big">${all.filter(e => e !== gone).join(" ")}</div><div class="opts">${shuffle(all).map(e => `<button class="soft" data-e="${e}">${e}</button>`).join("")}</div>`);
            $("miniStage").querySelectorAll("[data-e]").forEach(b => b.onclick = () => {
                if (b.dataset.e === gone) { sc++; tone(800, .1); }
                r++; round();
            });
        }, 2200 + n * 300);
    };
    round();
}

/* 9. Number Guess */
function gGuess() {
    const n = 1 + Math.floor(Math.random() * 50); let tries = 6;
    stage(`<b>I'm thinking of a number from 1 to 50</b><small id="gh">${tries} tries left</small><input id="mi" inputmode="numeric" style="max-width:160px"><button class="primary" id="mg">Guess</button>`);
    const go = () => {
        const v = +$("mi").value; $("mi").value = "";
        if (!v) return;
        tries--;
        if (v === n) return miniDone("guess", tries + 2, `Found ${n}!`, tries + 2);
        if (tries <= 0) return miniDone("guess", 0, `It was ${n}`);
        $("gh").textContent = `${v < n ? "Higher ⬆️" : "Lower ⬇️"} · ${tries} tries left`;
    };
    $("mg").onclick = go; onEnter($("mi"), go); $("mi").focus();
}

/* 10. Speed Typer */
const typeWords = ["happy", "memory", "sparkle", "rainbow", "cookie", "kitten", "bubble", "smile", "dream", "cloud"];
function gTyping() {
    const list = shuffle(typeWords).slice(0, 5); let i = 0; const t0 = performance.now();
    const round = () => {
        if (i >= 5) {
            const s = (performance.now() - t0) / 1000;
            return miniDone("typing", Math.max(1, Math.round(30 - s)), `${s.toFixed(1)} seconds`);
        }
        stage(`<small>${i + 1}/5</small><div class="big">${list[i]}</div><input id="mi" autocomplete="off" style="max-width:200px">`);
        $("mi").focus();
        $("mi").oninput = () => { if ($("mi").value.toLowerCase() === list[i]) { i++; tone(700, .05); round(); } };
    };
    round();
}

const minis = {
    number: ["Number Memory", gNumber], color: ["Color Genius", gColor], tap: ["Quick Tap", gTap],
    math: ["Math Sprint", gMath], word: ["Word Scramble", gWord], odd: ["Odd One Out", gOdd],
    react: ["Reaction Rush", gReact], missing: ["Missing Emoji", gMissing], guess: ["Number Guess", gGuess],
    typing: ["Speed Typer", gTyping]
};

function startMini(k) {
    clearMini();
    minis[k][1]();
}

/* ======================= EXTRAS ======================= */
function spin() {
    if (data.wheelClaimed === today()) return say("You already spun today! Come back tomorrow 🎡");
    data.wheelClaimed = today();
    const prizes = [
        ["🪙 +10 coins", () => data.coins += 10], ["🪙 +25 coins", () => data.coins += 25],
        ["🪙 +50 coins", () => data.coins += 50], ["✨ +30 XP", () => data.xp += 30],
        ["✨ +60 XP", () => data.xp += 60], ["💌 Rainbow sticker", () => unlockSticker("rainbow")]
    ];
    const p = prizes[Math.floor(Math.random() * prizes.length)];
    p[1]();
    awardBadge("wheel");
    $("wheelStatus").textContent = "You won: " + p[0] + " 🎉";
    say("You won " + p[0]);
    render();
}

function makeLink() {
    const base = location.href.split("?")[0].split("#")[0];
    const url = `${base}?d=${$("difficulty").value}&t=${$("cardTheme").value}&m=${$("mode").value}&by=${encodeURIComponent(data.name)}&s=${data.best || 0}`;
    $("challengeText").textContent = url;
    $("copyChallenge").disabled = false;
    $("copyChallenge").dataset.url = url;
}

function copyLink() {
    const url = $("copyChallenge").dataset.url;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => say("Link copied! 💌"));
    else { const t = document.createElement("textarea"); t.value = url; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); say("Link copied! 💌"); }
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
    setTimeout(() => {
        pair.forEach(c => { c.classList.remove("flipped"); c.textContent = "❔"; });
        locked = false;
    }, 1000);
}

/* ======================= INIT ======================= */
function init() {
    applyTheme();
    $("playerName").value = data.name;
    $("avatar").value = data.avatar;
    fillAcc();

    $("appTheme").onchange = e => { data.theme = e.target.value; applyTheme(); render(); };
    $("playerName").oninput = e => { data.name = e.target.value.trim() || "Player"; render(); };
    $("avatar").onchange = e => { data.avatar = e.target.value; render(); };
    $("accessory").onchange = e => { data.equipped = e.target.value; render(); };
    $("soundBtn").onclick = toggleSound;

    ["difficulty", "mode", "cardTheme"].forEach(id => $(id).onchange = startRound);
    $("newBtn").onclick = startRound;
    $("againBtn").onclick = startRound;
    $("hintBtn").onclick = hint;
    $("timeBtn").onclick = () => {
        if (boosts <= 0 || finished) return say("No time boosts left ⏰");
        boosts--; left += 15; $("boosts").textContent = boosts;
        $("timer").textContent = "⏳ " + format(left); say("+15 seconds ⏰");
    };
    $("pauseBtn").onclick = togglePause;
    $("resumeBtn").onclick = togglePause;

    $("feedPet").onclick = () => {
        if (data.coins < 5) return say("You need 5 coins 🪙");
        data.coins -= 5; data.pet.happiness = Math.min(100, data.pet.happiness + 15);
        if (data.pet.happiness >= 90) awardBadge("pet");
        say("Yum! 🍓"); render();
    };
    $("playPet").onclick = () => {
        data.pet.happiness = Math.min(100, data.pet.happiness + 10);
        if (data.pet.happiness >= 90) awardBadge("pet");
        say("Your pet loves playing! 🎾"); render();
    };
    $("spinWheel").onclick = spin;
    $("makeChallenge").onclick = makeLink;
    $("copyChallenge").onclick = copyLink;
    $("clearHistory").onclick = () => { data.history = []; render(); };

    document.querySelectorAll("[data-mini]").forEach(b => b.onclick = () => startMini(b.dataset.mini));

    const q = new URLSearchParams(location.search);
    if (q.get("d")) {
        $("difficulty").value = pairCount[q.get("d")] ? q.get("d") : "easy";
        $("cardTheme").value = sets[q.get("t")] ? q.get("t") : "animals";
        $("mode").value = ["solo", "duo", "treasure"].includes(q.get("m")) ? q.get("m") : "solo";
        startRound();
        say(`${q.get("by") || "A friend"} challenged you! Beat ${q.get("s") || 0} points 💌`);
    } else if (!(data.activeGame && restoreGame(data.activeGame))) {
        startRound();
    }
    render();
}

init();


/* =====================================================
   ✨ SPARKLE & INTERACTION EFFECTS (appended)
   Lightweight: max 36 live particles, throttled trail,
   pointer-events:none layer, auto-cleanup, reduced-motion aware.
   ===================================================== */
(function () {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const layer = document.createElement("div");
    layer.className = "fx-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);

    const colors = ["var(--spark1)", "var(--spark2)", "var(--spark3)"];
    const MAX = 36;
    const pick = a => a[Math.floor(Math.random() * a.length)];

    function spark(x, y, o = {}) {
        if (reduce.matches || layer.childElementCount >= MAX) return;
        const s = document.createElement("i");
        s.className = "fx-spark";
        const size = o.size || 6 + Math.random() * 7;
        const dx = o.dx ?? Math.random() * 30 - 15;
        const dy = o.dy ?? 10 + Math.random() * 22;
        s.style.cssText =
            `left:${x}px;top:${y}px;--s:${size}px;--c:${pick(colors)};` +
            `--dx:${dx}px;--dy:${dy}px;--r:${Math.random() * 180 - 90}deg;` +
            `--d:${o.d || 700 + Math.random() * 500}ms`;
        s.addEventListener("animationend", () => s.remove(), { once: true });
        layer.appendChild(s);
    }

    function burst(x, y) {
        if (reduce.matches) return;
        const r = document.createElement("b");
        r.className = "fx-ripple";
        r.style.cssText = `left:${x}px;top:${y}px;--c:${pick(colors)}`;
        r.addEventListener("animationend", () => r.remove(), { once: true });
        layer.appendChild(r);

        const n = 7;
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
            const d = 22 + Math.random() * 20;
            spark(x, y, { dx: Math.cos(a) * d, dy: Math.sin(a) * d, size: 5 + Math.random() * 6, d: 600 + Math.random() * 250 });
        }
    }

    /* 1. cursor / finger trail (throttled) */
    let last = 0;
    document.addEventListener("pointermove", e => {
        const now = performance.now();
        if (now - last < (e.pointerType === "touch" ? 90 : 55)) return;
        last = now;
        spark(e.clientX + (Math.random() * 10 - 5), e.clientY + (Math.random() * 10 - 5));
    }, { passive: true });

    /* 2. click / tap burst on interactive things */
    const CLICKABLE = "button, a, select, label, h1, h2, h3, .pill, .eyebrow, .dash-card, .game-card, " +
        ".shop-item, .memory-card, .badge-item, .sticker, .trophy-item, .pet-card, .mission-item, " +
        ".record-item, .stats article, .stats-grid article, .theme-control";
    document.addEventListener("pointerdown", e => {
        const el = e.target.closest && e.target.closest(CLICKABLE);
        if (!el || el.disabled) return;
        burst(e.clientX, e.clientY);
    }, { passive: true });

    /* 3. bounce pop on buttons and cards */
    document.addEventListener("click", e => {
        if (reduce.matches) return;
        const b = e.target.closest && e.target.closest("button:not(:disabled):not(.pad):not(.memory-card), .dash-card, .game-card");
        if (!b) return;
        b.classList.remove("fx-pop");
        void b.offsetWidth;
        b.classList.add("fx-pop");
        const done = ev => {
            if (ev.target !== b) return;
            b.classList.remove("fx-pop");
            b.removeEventListener("animationend", done);
        };
        b.addEventListener("animationend", done);
    });

    /* 4. sidebar selected state */
    const links = [...document.querySelectorAll(".sidebar nav a")];
    const setActive = h => links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === h));
    links.forEach(a => a.addEventListener("click", () => setActive(a.getAttribute("href"))));
    window.addEventListener("hashchange", () => setActive(location.hash));
    setActive(location.hash || "#dashboard");
})();
