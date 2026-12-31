const socket = io();
let currentRoomCode = null;
let myPlayerId = localStorage.getItem('tukstantis_pid');
if (!myPlayerId) {
    myPlayerId = 'pid_' + Math.random().toString(36).substring(2, 12) + '_' + Date.now();
    localStorage.setItem('tukstantis_pid', myPlayerId);
}

let lastState = null;
let choosingNineToHide = false;
let selectedAvatar = '👨';

// --- GARSŲ SISTEMA (Web Audio API) ---
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function playSound(type) {
if (localStorage.getItem('tuk_mute') === '1') return;
    try {
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        const now = audioCtx.currentTime;

        if (type === 'card') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(320, now);
            osc.frequency.exponentialRampToValueAtTime(90, now + 0.08);
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
            osc.start(now);
            osc.stop(now + 0.08);
        } else if (type === 'bid') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, now);
            osc.frequency.exponentialRampToValueAtTime(780, now + 0.12);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
            osc.start(now);
            osc.stop(now + 0.12);
        } else if (type === 'marriage') {
            [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
                const o = audioCtx.createOscillator();
                const g = audioCtx.createGain();
                o.connect(g);
                g.connect(audioCtx.destination);
                o.type = 'triangle';
                o.frequency.setValueAtTime(freq, now + i * 0.07);
                g.gain.setValueAtTime(0.15, now + i * 0.07);
                g.gain.exponentialRampToValueAtTime(0.01, now + i * 0.07 + 0.35);
                o.start(now + i * 0.07);
                o.stop(now + i * 0.07 + 0.35);
            });
        } else if (type === 'burn') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(150, now);
            osc.frequency.linearRampToValueAtTime(82, now + 0.35);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
            osc.start(now);
            osc.stop(now + 0.35);
        } else if (type === 'win') {
            [440, 554.37, 659.25, 880].forEach((freq, i) => {
                const o = audioCtx.createOscillator();
                const g = audioCtx.createGain();
                o.connect(g);
                g.connect(audioCtx.destination);
                o.type = 'sine';
                o.frequency.setValueAtTime(freq, now + i * 0.1);
                g.gain.setValueAtTime(0.16, now + i * 0.1);
                g.gain.exponentialRampToValueAtTime(0.01, now + i * 0.1 + 0.4);
                o.start(now + i * 0.1);
                o.stop(now + i * 0.1 + 0.4);
            });
        } else if (type === 'chat') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, now);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.09);
            osc.start(now);
            osc.stop(now + 0.09);
        }
    } catch (e) {}
}

// --- VIZUALINIAI EFEKTAI ---
const extraStyles = document.createElement('style');
extraStyles.innerHTML = '@keyframes burnFlash { 0%, 100% { box-shadow: inset 0 0 0 rgba(239,68,68,0); } 40% { box-shadow: inset 0 0 55px rgba(239,68,68,0.30); } } body.burn-effect { animation: burnFlash 0.9s ease-out; } .player-box.on-barrel, .player-seat.on-barrel { border-color: #ef4444 !important; box-shadow: 0 0 20px rgba(239,68,68,0.8) !important; } .poker-table.blind-aura { box-shadow: inset 0 0 80px rgba(168,85,247,0.65), 0 20px 50px rgba(0,0,0,0.9), 0 0 0 3px #a855f7 !important; } .poker-table.marriage-aura { box-shadow: inset 0 0 90px rgba(251,191,36,0.75), 0 20px 50px rgba(0,0,0,0.9), 0 0 0 4px #fbbf24 !important; } @keyframes confettiDrop { 0% { transform: translateY(-10vh) rotate(0deg); opacity: 1; } 100% { transform: translateY(105vh) rotate(720deg); opacity: 0; } } .confetti-piece { position: fixed; top: 0; width: 10px; height: 14px; z-index: 9999; pointer-events: none; animation: confettiDrop 3s linear forwards; }';
document.head.appendChild(extraStyles);

function triggerBurnAnimation() {
    document.body.classList.remove('burn-effect');
    void document.body.offsetWidth;
    document.body.classList.add('burn-effect');
    setTimeout(() => document.body.classList.remove('burn-effect'), 900);
    try { if (navigator.vibrate) navigator.vibrate(); } catch (e) {}
}

function triggerConfetti() {
    const colors = ['#fbbf24', '#10b981', '#3b82f6', '#ef4444', '#a855f7'];
    for (let i = 0; i < 65; i++) {
        const piece = document.createElement('div');
        piece.className = 'confetti-piece';
        piece.style.left = Math.random() * 100 + 'vw';
        piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        piece.style.animationDuration = (Math.random() * 2 + 2) + 's';
        piece.style.animationDelay = (Math.random() * 0.5) + 's';
        document.body.appendChild(piece);
        setTimeout(() => piece.remove(), 4500);
    }
}

function getSuitPointsLabel(suit) {
    if (suit === '♣') return '100 tšk.';
    if (suit === '♠') return '80 tšk.';
    if (suit === '♥') return '60 tšk.';
    if (suit === '♦') return '40 tšk.';
    return '';
}

function saveSession(roomCode, playerName, avatar) {
    localStorage.setItem('tukstantis_session', JSON.stringify({ roomCode, playerName, avatar }));
}

function clearSession() {
    localStorage.removeItem('tukstantis_session');
}

// --- PRISIJUNGIMAS IR AVATARAI ---
const maleBtn = document.getElementById('lobbyMale');
const femaleBtn = document.getElementById('lobbyFemale');
if (maleBtn && femaleBtn) {
    maleBtn.addEventListener('click', () => {
        selectedAvatar = '👨';
        maleBtn.classList.add('active-avatar');
        femaleBtn.classList.remove('active-avatar');
    });
    femaleBtn.addEventListener('click', () => {
        selectedAvatar = '👩';
        femaleBtn.classList.add('active-avatar');
        maleBtn.classList.remove('active-avatar');
    });
}

document.getElementById('createRoomBtn').addEventListener('click', () => {
    const name = document.getElementById('playerNameInput').value.trim() || 'Žaidėjas';
    socket.emit('createRoom', { playerName: name, avatar: selectedAvatar, playerToken: myPlayerId });
});

document.getElementById('joinRoomBtn').addEventListener('click', () => {
    const name = document.getElementById('playerNameInput').value.trim() || 'Žaidėjas';
    const code = document.getElementById('roomCodeInput').value.trim().toUpperCase();
    if (!code) {
        alert('Įvesk kambario kodą!');
        return;
    }
    socket.emit('joinRoom', { roomCode: code, playerName: name, avatar: selectedAvatar, playerToken: myPlayerId });
});

socket.on('errorMsg', (msg) => {
    alert(msg);
    if (msg.includes('nerastas')) clearSession();
});

socket.on('connect', () => {
    const saved = localStorage.getItem('tukstantis_session');
    if (saved) {
        try {
            const { roomCode } = JSON.parse(saved);
            if (roomCode) {
                socket.emit('rejoinRoom', { roomCode, playerToken: myPlayerId });
            }
        } catch (e) {}
    }
});

// --- POKALBIŲ LANGAS ---
function sendChatMessage(textToSend) {
    if (!currentRoomCode) return;
    const input = document.getElementById('chatInput');
    const msg = textToSend || input.value.trim();
    if (!msg) return;
    socket.emit('sendChat', { roomCode: currentRoomCode, message: msg });
    if (!textToSend) input.value = '';
}

document.getElementById('chatSendBtn').addEventListener('click', () => sendChatMessage());
document.getElementById('chatInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendChatMessage();
});
document.querySelectorAll('.emoji-btn').forEach(btn => {
    btn.addEventListener('click', () => sendChatMessage(btn.getAttribute('data-emoji')));
});

socket.on('chatMessage', ({ sender, avatar, text }) => {
    playSound('chat');
    const box = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = '<div class="chat-sender">' + avatar + ' ' + sender + ':</div><div>' + text + '</div>';
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
});

// --- SAUSO SUTRIUŠKINIMO EFEKTAS ---
const sweepStyle = document.createElement('style');
sweepStyle.innerHTML = '@keyframes sweepBannerPop { 0% { transform: translate(-50%, -50%) scale(0.3) rotate(-8deg); opacity: 0; } 20% { transform: translate(-50%, -50%) scale(1.12) rotate(2deg); opacity: 1; } 80% { transform: translate(-50%, -50%) scale(1) rotate(0deg); opacity: 1; } 100% { transform: translate(-50%, -50%) scale(1.25); opacity: 0; } } .sweep-banner { position: fixed; top: 42%; left: 50%; transform: translate(-50%, -50%); background: linear-gradient(135deg, #7f1d1d 0%, #dc2626 45%, #fbbf24 100%); color: #fff; padding: 18px 28px; border-radius: 16px; border: 3px solid #fef08a; box-shadow: 0 0 40px rgba(251, 191, 36, 0.9), 0 15px 35px rgba(0, 0, 0, 0.85); z-index: 9999; text-align: center; pointer-events: none; animation: sweepBannerPop 3.6s cubic-bezier(0.22, 1, 0.36, 1) forwards; }';
document.head.appendChild(sweepStyle);

function triggerCleanSweepAnimation(winnerName) {
    const old = document.querySelector('.sweep-banner');
    if (old) old.remove();
    const banner = document.createElement('div');
banner.className = 'sweep-banner';
banner.innerHTML = '⚔️ SAUSAS SUTRIUŠKINIMAS! ⚔️' +
'' + winnerName + ' sutriuškino priešininkus (7:0 kirčių)!';
document.body.appendChild(banner);
setTimeout(() => banner.remove(), 3700);
triggerConfetti();
playSound('win');
}
// --- PAGRINDINĖ BŪSENOS ATVAIZDAVIMO FUNKCIJA ---
socket.on('gameState', (state) => {
if (state.roomCode) {
currentRoomCode = state.roomCode;
const name = document.getElementById('playerNameInput').value.trim() || 'Žaidėjas';
saveSession(state.roomCode, name, selectedAvatar);
document.getElementById('lobbyScreen').style.display = 'none';
document.getElementById('gameScreen').style.display = 'flex';
document.getElementById('displayRoomCode').innerText = state.roomCode;
}
const prevPhase = lastState ? lastState.phase : null;
const prevTrickCount = lastState ? lastState.trickCards.length : 0;
if (state.trickCards.length > prevTrickCount) playSound('card');
if (state.statusText && (!lastState || lastState.statusText !== state.statusText)) {
if (state.statusText.includes('PORĄ')) playSound('marriage');
if (state.statusText.includes('SAUSAS SUTRIUŠKINIMAS')) {
const parts = state.statusText.split('SAUSAS SUTRIUŠKINIMAS! ');
const wName = parts ? parts.split(' sudorojo') : 'Žaidėjas';
triggerCleanSweepAnimation(wName);
}
if (state.statusText.includes('SUDEGĖ') && prevPhase !== 'ROUND_OVER' && prevPhase !== 'GAME_OVER') {
playSound('burn');
triggerBurnAnimation();
}
if (state.phase === 'GAME_OVER' && prevPhase !== 'GAME_OVER') {
playSound('win');
triggerConfetti();
}
}
document.getElementById('statusText').innerText = state.statusText;
const trumpBadge = document.getElementById('trumpBadge');
if (state.trumpSuit) {
const trumpNames = { '♣': 'Kryžiai', '♠': 'Vynai', '♥': 'Širdys', '♦': 'Būgnai' };
const trumpRed = (state.trumpSuit === '♥' || state.trumpSuit === '♦');
trumpBadge.style.display = 'inline-block';
trumpBadge.style.fontSize = '17px';
trumpBadge.style.fontWeight = '900';
trumpBadge.style.padding = '5px 14px';
trumpBadge.style.background = trumpRed ? 'rgba(127,29,29,0.92)' : 'rgba(15,23,42,0.95)';
trumpBadge.style.color = trumpRed ? '#fecaca' : '#fde68a';
trumpBadge.style.border = '2px solid ' + (trumpRed ? '#ef4444' : '#fbbf24');
trumpBadge.style.borderRadius = '999px';
trumpBadge.style.boxShadow = '0 0 14px ' + (trumpRed ? 'rgba(239,68,68,0.55)' : 'rgba(251,191,36,0.5)');
trumpBadge.innerText = '👑 Koziris: ' + state.trumpSuit + ' ' + (trumpNames[state.trumpSuit] || '');
} else {
trumpBadge.style.display = 'none';
}
const myIdx = state.mySeatIndex;
const leftIdx = (myIdx + 1) % 3;
const rightIdx = (myIdx + 2) % 3;
const me = state.seats[myIdx];
const left = state.seats[leftIdx];
const right = state.seats[rightIdx];
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el && el.innerText !== String(val)) el.innerText = val; };
    const goal = state.targetScore || 1000;
    const barrel = goal - 100;
    // Kairys priešininkas
    // leftAvatar NELIEČIAMAS: ten gyvena boto <img>, innerText jį ištrintų ir botas mirgėtų
    setTxt('leftName', left.name + (left.totalScore >= barrel ? ' 🛢️' : ''));
    setTxt('leftTotal', left.totalScore);
    setTxt('leftRound', left.roundScore);
    setTxt('leftCount', left.cardCount !== undefined ? left.cardCount : left.handCount);
    setTxt('leftBid', left.bidStatus);

    // Dešinys priešininkas
    // rightAvatar NELIEČIAMAS (žr. aukščiau)
    setTxt('rightName', right.name + (right.totalScore >= barrel ? ' 🛢️' : ''));
    setTxt('rightTotal', right.totalScore);
    setTxt('rightRound', right.roundScore);
    setTxt('rightCount', right.cardCount !== undefined ? right.cardCount : right.handCount);
    setTxt('rightBid', right.bidStatus);
// Mano duomenys
document.getElementById('meAvatar').innerText = me.avatar;
const blindTag = me.isBlind ? ' 🙈 [Aklai x2]' : '';
const barrelTag = me.totalScore >= 900 ? ' 🛢️' : '';
document.getElementById('meHeader').innerText = me.name + blindTag + barrelTag + ' | Bendri: ' + me.totalScore + ' / 1000 | Partijoje: ' + me.roundScore;
// Aktyvaus ėjimo ir statinės paryškinimas
const isPlayPhase = (state.phase !== 'LOBBY' && state.phase !== 'ROUND_OVER' && state.phase !== 'GAME_OVER');
const leftBox = document.getElementById('box-left');
const rightBox = document.getElementById('box-right');
const meBox = document.getElementById('box-me');
leftBox.classList.toggle('active-turn', state.currentTurnIndex === leftIdx && isPlayPhase);
rightBox.classList.toggle('active-turn', state.currentTurnIndex === rightIdx && isPlayPhase);
meBox.classList.toggle('active-turn', state.currentTurnIndex === myIdx && isPlayPhase);
leftBox.classList.toggle('on-barrel', left.totalScore >= 900);
rightBox.classList.toggle('on-barrel', right.totalScore >= 900);
meBox.classList.toggle('on-barrel', me.totalScore >= 900);
// 4D Stalo auros ir Krupjė
const table = document.querySelector('.poker-table');
if (table) {
const anyoneBlind = state.seats.some(s => s.isBlind) && state.phase !== 'LOBBY' && state.phase !== 'ROUND_OVER';
table.classList.toggle('blind-aura', anyoneBlind);
if (state.statusText && state.statusText.includes('PORĄ') && !table.classList.contains('marriage-aura')) {
table.classList.add('marriage-aura');
setTimeout(() => table.classList.remove('marriage-aura'), 2200);
}
}
const dealerEmoji = document.querySelector('.dealer-seat span');
const dealerSub = document.querySelector('.dealer-seat div span');
if (dealerEmoji && dealerSub && state.statusText) {
if (state.statusText.includes('SUDEGĖ')) { dealerEmoji.innerText = '😱'; dealerSub.innerText = 'Oho, sudegė!'; }
else if (state.statusText.includes('PORĄ')) { dealerEmoji.innerText = '🥳'; dealerSub.innerText = 'Karališka pora!'; }
else if (state.statusText.includes('AKLAI') || state.statusText.includes('Aklai') || state.seats.some(s => s.isBlind)) { dealerEmoji.innerText = '🙈'; dealerSub.innerText = 'Drąsus ėjimas!'; }
else if (state.phase === 'GAME_OVER') { dealerEmoji.innerText = '🏆'; dealerSub.innerText = 'Sveikinimai!'; }
else { dealerEmoji.innerText = '🤵'; dealerSub.innerText = 'Prižiūri stalą'; }
}
if (state.phase === 'BIDDING' || state.phase === 'LOBBY') {
document.body.classList.remove('burn-effect');
}
renderControls(state);
renderTableCenter(state);
renderMyCards(state);
renderDiscarded(state);
lastState = state;
});
const __renderSig = {};
function __sigChanged(key, sig) { if (__renderSig[key] === sig) return false; __renderSig[key] = sig; return true; }
function renderControls(state) {
const __sig = JSON.stringify([state.phase, state.currentTurnIndex, state.mySeatIndex, state.highestBidderIndex, state.currentBid, state.minBidAfterWin, state.myCardsRevealed, state.myUsedPlus, state.myUsedNineGuess, choosingNineToHide, state.nineGuess, state.seats.map(x=>x.isEmpty?1:0).join(''), (state.myHand||[]).filter(c=>c.name==='9').map(c=>c.suit).join('')]);
if (!__sigChanged('controls', __sig)) return;
const area = document.getElementById('controlsArea');
area.innerHTML = '';
if (state.phase === 'NINE_GUESS' && state.nineGuess) {
choosingNineToHide = false;
if (state.nineGuess.giverIndex === state.mySeatIndex) {
const info = document.createElement('div');
info.style.cssText = 'color:#fde68a; font-weight:bold; padding:8px;';
info.innerText = '🔮 Laukiame, kol kiti žaidėjai atspės tavo paslėptą devynakę...';
area.appendChild(info);
} else if (state.nineGuess.hasGuessed) {
const info = document.createElement('div');
info.style.cssText = 'color:#10b981; font-weight:bold; padding:8px;';
info.innerText = '✅ Tavo spėjimas užfiksuotas! Laukiame kito žaidėjo...';
area.appendChild(info);
} else {
(state.nineGuess.availableSuits || ['♣', '♠', '♥', '♦']).forEach(s => {
addButton('Spėju: 9' + s + ' (' + getSuitPointsLabel(s) + ')', '', () => {
playSound('bid');
socket.emit('submitNineGuess', { roomCode: currentRoomCode, suit: s });
});
});
}
return;
}
const isMyTurn = (state.currentTurnIndex === state.mySeatIndex);
const amIHighestBidder = (state.highestBidderIndex === state.mySeatIndex);
if (state.phase === 'LOBBY') {
const emptySeats = state.seats.filter(s => s.isEmpty).length;
if (emptySeats > 0) {
addButton('🤖 Pridėti botą', '', () => socket.emit('addBot', currentRoomCode));
}
if (state.mySeatIndex === 0) {
addButton('🚀 Pradėti žaidimą', 'success', () => socket.emit('startGame', currentRoomCode));
}
} else if (state.phase === 'BIDDING' && !state.myCardsRevealed && !isMyTurn) {
addButton('👀 Atversti kortas', '', () => { playSound('card'); socket.emit('revealCards', currentRoomCode); });
} else if (state.phase === 'BIDDING' && isMyTurn) {
if (!state.myCardsRevealed) {
addButton('👀 Atversti kortas', '', () => { playSound('card'); socket.emit('revealCards', currentRoomCode); });
addButton('🙈 Statyti AKLAI (' + (state.currentBid + 10) + ') [x2]', 'success', () => {
playSound('bid');
socket.emit('placeBid', { roomCode: currentRoomCode, blind: true });
});
} else {
addButton('Statyti ' + (state.currentBid + 10), 'success', () => {
playSound('bid');
socket.emit('placeBid', { roomCode: currentRoomCode, blind: false });
});
}
addButton('Pasuoti', 'danger', () => socket.emit('passBid', currentRoomCode));
} else if (state.phase === 'RAISE_BID' && amIHighestBidder) {
const stepper = document.createElement('div');
stepper.style.cssText = 'display:inline-flex; align-items:center; gap:8px; background:rgba(15,23,42,0.85); padding:6px 10px; border-radius:12px; border:1px solid #fbbf24;';
const minusBtn = document.createElement('button');
minusBtn.innerText = '➖ -10';
minusBtn.className = 'danger';
minusBtn.disabled = (state.currentBid - 10 < state.minBidAfterWin);
minusBtn.style.opacity = minusBtn.disabled ? '0.4' : '1';
minusBtn.addEventListener('click', () => {
playSound('bid');
socket.emit('adjustBidAfterTalon', { roomCode: currentRoomCode, delta: -10 });
});
const valLabel = document.createElement('span');
valLabel.innerText = state.currentBid;
valLabel.style.cssText = 'font-size:20px; font-weight:900; color:#fbbf24; min-width:48px; text-align:center;';
const plusBtn = document.createElement('button');
plusBtn.innerText = '➕ +10';
plusBtn.disabled = (state.currentBid + 10 > 400);
plusBtn.style.opacity = plusBtn.disabled ? '0.4' : '1';
plusBtn.addEventListener('click', () => {
playSound('bid');
socket.emit('adjustBidAfterTalon', { roomCode: currentRoomCode, delta: 10 });
});
stepper.appendChild(minusBtn);
stepper.appendChild(valLabel);
stepper.appendChild(plusBtn);
area.appendChild(stepper);
addButton('✅ Pradėti žaidimą su ' + state.currentBid, 'success', () => {
playSound('bid');
socket.emit('confirmBidAndPlay', currentRoomCode);
});
} else if (state.phase === 'ROUND_OVER') {
if (state.mySeatIndex === 0) {
addButton('Dalinti kitą partiją ➡️', 'success', () => socket.emit('nextRound', currentRoomCode));
}
} else if (state.phase === 'GAME_OVER') {
if (state.mySeatIndex === 0) {
addButton('Žaisti naują žaidimą 🔄', 'success', () => socket.emit('startGame', currentRoomCode));
}
}
const myNines = (state.myHand || []).filter(c => c.name === '9');
const canOfferNineGuess = state.myCardsRevealed && myNines.length === 3 && !state.myUsedNineGuess && (state.phase === 'BIDDING' || ((state.phase === 'DISCARD_3' || state.phase === 'RAISE_BID') && amIHighestBidder));
if (canOfferNineGuess) {
if (!choosingNineToHide) {
addButton('🔮 Duoti spėti 9-akę (turi 3 devynakes)', '', () => { choosingNineToHide = true; renderControls(lastState); });
} else {
myNines.forEach(c => {
addButton('Paslėpti: 9' + c.suit + ' (' + getSuitPointsLabel(c.suit) + ')', 'success', () => {
choosingNineToHide = false;
playSound('marriage');
socket.emit('startNineGuess', { roomCode: currentRoomCode, suit: c.suit });
});
});
addButton('Atšaukti', 'danger', () => { choosingNineToHide = false; renderControls(lastState); });
}
}
const canGivePlus = !state.myUsedPlus && (state.phase === 'BIDDING' || ((state.phase === 'DISCARD_3' || state.phase === 'RAISE_BID') && amIHighestBidder));
if (canGivePlus) {
addButton('➕ Duoti pliusą (kitiems po +60 tšk.)', 'danger', () => {
if (confirm('Ar tikrai nori panaudoti savo vienkartinę pagalbą „Duoti pliusą“? Likusiems žaidėjams bus pridėta po +60 taškų.')) {
playSound('bid');
socket.emit('givePlus', currentRoomCode);
}
});
}
addButton('🚪 Išeiti', 'danger', () => {
clearSession();
location.reload();
});
}
function renderTableCenter(state) {
const __sig = JSON.stringify([state.phase, state.talonCount, state.talon, state.trickCards, state.seats.map(x=>x.name+x.avatar)]);
if (!__sigChanged('center', __sig)) return;
const title = document.getElementById('centerTitle');
const container = document.getElementById('tableCards');
container.innerHTML = '';
if (state.phase === 'LOBBY') {
title.innerText = 'Laukia žaidėjų prisijungimo...';
return;
}
if (state.talonCount > 0) {
title.innerText = 'Bankas (3 kortos)';
if (state.talon && state.talon.length > 0) {
state.talon.forEach(c => {
const div = document.createElement('div');
div.className = 'card ' + (c.isRed ? 'red' : '');
div.innerHTML = '' + c.name + '' + c.suit + '';
container.appendChild(div);
});
} else {
for (let i = 0; i < state.talonCount; i++) {
const div = document.createElement('div');
div.className = 'card hidden';
container.appendChild(div);
}
}
} else if (state.trickCards.length > 0) {
title.innerText = 'Kirtis ant stalo';
state.trickCards.forEach(item => {
const seat = state.seats[item.seatIndex];
const wrapper = document.createElement('div');
wrapper.style.textAlign = 'center';
const cardDiv = document.createElement('div');
cardDiv.className = 'card ' + (item.card.isRed ? 'red' : '');
cardDiv.innerHTML = '' + item.card.name + '' + item.card.suit + '';
const nameLabel = document.createElement('div');
nameLabel.style.fontSize = '11px';
nameLabel.style.marginTop = '4px';
nameLabel.style.color = '#e2e8f0';
nameLabel.innerText = seat.avatar + ' ' + seat.name;
wrapper.appendChild(cardDiv);
wrapper.appendChild(nameLabel);
container.appendChild(wrapper);
});
} else {
title.innerText = 'Stalas';
}
}
function renderMyCards(state) {
const __sig = JSON.stringify([state.phase, state.currentTurnIndex, state.mySeatIndex, state.myCardsRevealed, state.myHand]);
if (!__sigChanged('mycards', __sig)) return;
const container = document.getElementById('playerCards');
const tableEl = document.querySelector('.poker-table');
container.innerHTML = '';
const oldTableHand = document.getElementById('myTableFaceDownHand');
if (oldTableHand) oldTableHand.remove();
if (!state.myCardsRevealed && state.myHand && state.myHand.length > 0 && state.phase !== 'LOBBY') {
const hint = document.createElement('div');
hint.style.cssText = 'color:#94a3b8; font-size:13px; padding:12px; font-style:italic;';
hint.innerText = '🂠 Tavo užverstos kortos guli ant stalo (paspausk ant jų arba „Atversti kortas“)...';
container.appendChild(hint);
if (tableEl) {
const tablePile = document.createElement('div');
tablePile.id = 'myTableFaceDownHand';
tablePile.title = 'Paspausk, kad paimtum kortas į rankas';
tablePile.style.cssText = 'position:absolute; bottom:134px; left:50%; transform:translateX(-50%); display:flex; justify-content:center; z-index:15; cursor:pointer;';
state.myHand.forEach((_, idx) => {
const div = document.createElement('div');
div.className = 'card small hidden';
const angle = (idx - 3) * 4;
div.style.cssText = 'margin-left:' + (idx === 0 ? '0' : '-18px') + '; transform:rotate(' + angle + 'deg); box-shadow:0 4px 10px rgba(0,0,0,0.7); transition:transform 0.2s;';
tablePile.appendChild(div);
});
tablePile.addEventListener('click', () => {
if (state.phase === 'BIDDING') {
playSound('card');
socket.emit('revealCards', currentRoomCode);
}
});
tableEl.appendChild(tablePile);
}
return;
}
const isMyTurn = (state.currentTurnIndex === state.mySeatIndex);
const canClick = (state.phase === 'DISCARD_3' && isMyTurn) || (state.phase === 'PLAYING' && isMyTurn);
let indexedHand = state.myHand.map((card, originalIndex) => ({ card, originalIndex }));
indexedHand.sort((a, b) => a.card.suit.localeCompare(b.card.suit) || b.card.power - a.card.power);
indexedHand.forEach(item => {
const div = document.createElement('div');
div.className = 'card ' + (item.card.isRed ? 'red' : '') + (canClick ? ' clickable' : '');
div.innerHTML = '' + item.card.name + '' + item.card.suit + '';
if (canClick) {
div.addEventListener('click', () => {
if (state.phase === 'DISCARD_3') {
playSound('card');
socket.emit('discardCard', { roomCode: currentRoomCode, cardIndex: item.originalIndex });
} else if (state.phase === 'PLAYING') {
socket.emit('playCard', { roomCode: currentRoomCode, cardIndex: item.originalIndex });
}
});
}
container.appendChild(div);
});
}
function renderDiscarded(state) {
const __sig = JSON.stringify([state.phase, state.discardedCount, state.discardedPile, state.discardedPoints, state.highestBidderIndex, state.mySeatIndex, state.seats.map(x=>x.name)]);
if (!__sigChanged('discarded', __sig)) return;
const info = document.getElementById('discardInfo');
const container = document.getElementById('discardedCards');
container.innerHTML = '';
if (state.discardedCount === 0) {
info.innerText = 'Kol kas nenusimesta';
return;
}
const bidderName = state.seats[state.highestBidderIndex].name;
const canUndo = (state.highestBidderIndex === state.mySeatIndex) && (state.phase === 'DISCARD_3' || state.phase === 'RAISE_BID');
if (state.discardedPile.length > 0) {
info.innerText = canUndo
? 'Tavo nusimestos (+' + state.discardedPoints + ' tšk.) – paspausk, jei nori susigrąžinti:'
: 'Tavo nusimestos (+' + state.discardedPoints + ' tšk.):';
state.discardedPile.forEach((c, idx) => {
const div = document.createElement('div');
div.className = 'card small ' + (c.isRed ? 'red' : '') + (canUndo ? ' clickable' : '');
div.innerHTML = '' + c.name + '' + c.suit + '';
if (canUndo) {
div.title = 'Paspausk, kad sugrąžintum į ranką';
div.addEventListener('click', () => {
playSound('card');
socket.emit('undiscardCard', { roomCode: currentRoomCode, discardIndex: idx });
});
}
container.appendChild(div);
});
} else {
info.innerText = bidderName + ' nusimetė (+' + state.discardedPoints + ' tšk.)';
for (let i = 0; i < state.discardedCount; i++) {
const div = document.createElement('div');
div.className = 'card small hidden';
container.appendChild(div);
}
}
}
function addButton(text, className, onClick) {
const btn = document.createElement('button');
btn.innerText = text;
if (className) btn.className = className;
btn.addEventListener('click', onClick);
document.getElementById('controlsArea').appendChild(btn);
}
// --- 4D STALO PERSPEKTYVA ---
(function init4DTable() {
let targetX = 0, targetY = 0, curX = 0, curY = 0;
document.addEventListener('mousemove', (e) => {
if (window.innerWidth < 768) return;
const nx = (e.clientX / window.innerWidth) - 0.5;
const ny = (e.clientY / window.innerHeight) - 0.5;
targetY = nx * 7;
targetX = 9 - (ny * 6);
});
let lastTilt = '';
function animateTable() {
const table = document.querySelector('.poker-table');
const gameScr = document.getElementById('gameScreen');
if (table && window.innerWidth >= 768 && !document.hidden && (!gameScr || gameScr.style.display !== 'none')) {
curX += (targetX - curX) * 0.08;
curY += (targetY - curY) * 0.08;
const tilt = 'rotateX(' + curX.toFixed(2) + 'deg) rotateY(' + curY.toFixed(2) + 'deg)';
if (tilt !== lastTilt) { lastTilt = tilt; table.style.transform = tilt; }
}
requestAnimationFrame(animateTable);
}
requestAnimationFrame(animateTable);
})();
// --- 5D IR 10D VIZUALIZACIJA ---
const style10D = document.createElement('style');
style10D.innerHTML = '@keyframes floatDust { 0% { transform: translateY(0) scale(0.8); opacity: 0; } 30% { opacity: 0.75; } 100% { transform: translateY(-160px) scale(1.2); opacity: 0; } } .gold-dust { position: absolute; width: 4px; height: 4px; background: radial-gradient(circle, #fde68a 0%, #f59e0b 100%); border-radius: 50%; pointer-events: none; box-shadow: 0 0 8px #fbbf24; z-index: 2; } @keyframes rippleWave { 0% { transform: translate(-50%, -50%) scale(0.2); opacity: 0.9; } 100% { transform: translate(-50%, -50%) scale(3.5); opacity: 0; } } .touch-ripple { position: fixed; width: 40px; height: 40px; border: 2px solid #fbbf24; border-radius: 50%; pointer-events: none; z-index: 9998; animation: rippleWave 0.65s ease-out forwards; } .card.spotlight-card { background-image: radial-gradient(circle at var(--mx, 50%) var(--my, 50%), rgba(255,255,255,0.65) 0%, transparent 60%), linear-gradient(145deg, #ffffff 0%, #fefce8 65%, #fef3c7 100%) !important; } @keyframes holoShift { 0% { filter: hue-rotate(0deg) brightness(1.05); } 50% { filter: hue-rotate(45deg) brightness(1.15); } 100% { filter: hue-rotate(0deg) brightness(1.05); } } .card.holo-card { border: 2px solid #f59e0b !important; box-shadow: 0 0 18px rgba(251, 191, 36, 0.75), inset 0 0 12px rgba(253, 224, 71, 0.5) !important; animation: holoShift 3s infinite ease-in-out; } @keyframes shockwave10D { 0% { transform: translate(-50%, -50%) scale(0.1); opacity: 1; border-width: 6px; } 100% { transform: translate(-50%, -50%) scale(4.5); opacity: 0; border-width: 1px; } } .table-shockwave { position: absolute; top: 50%; left: 50%; width: 120px; height: 120px; border: 6px solid #fbbf24; border-radius: 50%; pointer-events: none; z-index: 50; animation: shockwave10D 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards; } @keyframes coinFall10D { 0% { transform: translateY(-20px) rotateY(0deg) scale(0.8); opacity: 1; } 100% { transform: translateY(340px) rotateY(720deg) scale(1.1); opacity: 0; } } .gold-coin-10d { position: absolute; font-size: 20px; pointer-events: none; z-index: 60; text-shadow: 0 0 10px #fbbf24; }';
document.head.appendChild(style10D);
setInterval(() => {
const table = document.querySelector('.poker-table');
const gameScr = document.getElementById('gameScreen');
if (!table || !gameScr || gameScr.style.display === 'none' || document.hidden) return;
const dust = document.createElement('div');
dust.className = 'gold-dust';
dust.style.left = (Math.random() * 80 + 10) + '%';
dust.style.top = (Math.random() * 60 + 30) + '%';
const dur = Math.random() * 2500 + 2500;
dust.style.animation = 'floatDust ' + dur + 'ms ease-out forwards';
table.appendChild(dust);
setTimeout(() => dust.remove(), dur);
}, 900);
document.addEventListener('mousemove', (e) => {
const card = e.target.closest('.card:not(.hidden)');
if (!card) return;
const rect = card.getBoundingClientRect();
const x = ((e.clientX - rect.left) / rect.width) * 100;
const y = ((e.clientY - rect.top) / rect.height) * 100;
card.classList.add('spotlight-card');
card.style.setProperty('--mx', x + '%');
card.style.setProperty('--my', y + '%');
});
document.addEventListener('pointerdown', (e) => {
const ripple = document.createElement('div');
ripple.className = 'touch-ripple';
ripple.style.left = e.clientX + 'px';
ripple.style.top = e.clientY + 'px';
document.body.appendChild(ripple);
setTimeout(() => ripple.remove(), 650);
try {
if (navigator.vibrate) {
if (e.target.closest('.card.clickable')) navigator.vibrate(25);
else if (e.target.closest('button')) navigator.vibrate(15);
}
} catch (err) {}
});
function triggerTableShockwave(color) {
const table = document.querySelector('.poker-table');
if (!table) return;
const wave = document.createElement('div');
wave.className = 'table-shockwave';
if (color) wave.style.borderColor = color;
table.appendChild(wave);
setTimeout(() => wave.remove(), 850);
}
function triggerGoldRain10D() {
const table = document.querySelector('.poker-table');
if (!table) return;
const icons = ['👑', '✨', '🪙', '💎'];
for (let i = 0; i < 24; i++) {
const coin = document.createElement('div');
coin.className = 'gold-coin-10d';
coin.innerText = icons[Math.floor(Math.random() * icons.length)];
coin.style.left = (Math.random() * 84 + 8) + '%';
coin.style.top = '0px';
const dur = Math.random() * 1000 + 1200;
coin.style.animation = 'coinFall10D ' + dur + 'ms ease-in forwards';
table.appendChild(coin);
setTimeout(() => coin.remove(), dur);
}
}
setInterval(() => {
document.querySelectorAll('#playerCards .card:not(.hidden)').forEach(card => {
const txt = card.innerText || '';
if (txt.startsWith('A') || txt.startsWith('10')) {
card.classList.add('holo-card');
}
});
}, 500);
let lastStatus10D = '';
socket.on('gameState', (state) => {
if (state.statusText && state.statusText !== lastStatus10D) {
lastStatus10D = state.statusText;
if (state.statusText.includes('PORĄ')) {
triggerTableShockwave('#fbbf24');
triggerGoldRain10D();
try { if (navigator.vibrate) navigator.vibrate(); } catch (e) {}
} else if (state.statusText.includes('Kirtį paėmė')) {
const nums = state.statusText.match(/[0-9]+/g);
const pts = nums ? Number(nums[nums.length - 1]) : 0;
if (pts >= 20) {
triggerTableShockwave('#10b981');
try { if (navigator.vibrate) navigator.vibrate(50); } catch (e) {}
} else {
triggerTableShockwave('rgba(255,255,255,0.45)');
}
}
}
});
// --- AVATARO KŪRĖJAS IR KORTŲ VIRŠELIŲ PASIRINKIMAS ---
(function initCustomStudio() {
    const lobbyCard = document.getElementById('lobbyScreen');
    const createBtn = document.getElementById('createRoomBtn');
    if (!lobbyCard || !createBtn) return;

    // Paslepiame senus 2 mygtukus (Vyras / Moteris), nes dabar turėsime visą studiją
    const oldRow = document.querySelector('#lobbyScreen .avatar-row');
    if (oldRow) oldRow.style.display = 'none';

    const emojis = ['👨', '👩', '😎', '🤠', '🦊', '🦁', '👑', '🤖'];
    const bgColors = [
        { name: 'Auksinė', val: 'linear-gradient(135deg, #f59e0b, #b45309)' },
        { name: 'Smaragdinė', val: 'linear-gradient(135deg, #10b981, #065f46)' },
        { name: 'Rubino', val: 'linear-gradient(135deg, #ef4444, #991b1b)' },
        { name: 'Mėlyna', val: 'linear-gradient(135deg, #3b82f6, #1e3a8a)' },
        { name: 'Violetinė', val: 'linear-gradient(135deg, #a855f7, #581c87)' }
    ];
    const cardBacks = [
        { id: 'artisan-black', label: '⚫ Artisan juodas', img: 'back-artisan-black.jpg?v=1', border: '#fbbf24' },
        { id: 'artisan-white', label: '⚪ Artisan baltas', img: 'back-artisan-white.jpg?v=1', border: '#d4af37' },
        { id: 'bicycle', label: '🔴 Bicycle', img: 'back-bicycle.jpg?v=1', border: '#f8fafc' },
        { id: 'tukstantis', label: '👑 TŪKSTANTIS', img: 'back-tukstantis.jpg?v=1', border: '#34d399' }
    ];

    let savedEmoji = localStorage.getItem('tuk_emoji') || '😎';
    let savedBg = localStorage.getItem('tuk_bg') || bgColors[0].val;
    let savedBack = localStorage.getItem('tuk_back') || 'artisan-black';
    if (!cardBacks.some(x => x.id === savedBack)) savedBack = 'artisan-black';
    selectedAvatar = savedEmoji;

    const studio = document.createElement('div');
    studio.style.cssText = 'background:rgba(30,41,59,0.75); border:1px solid rgba(251,191,36,0.4); border-radius:14px; padding:12px; margin-bottom:14px; text-align:center;';

    // Avataro peržiūra
    const preview = document.createElement('div');
    preview.style.cssText = 'width:58px; height:58px; border-radius:50%; margin:0 auto 8px auto; display:flex; align-items:center; justify-content:center; font-size:32px; border:3px solid #fbbf24; box-shadow:0 4px 12px rgba(0,0,0,0.6); background:' + savedBg + ';';
    preview.innerText = savedEmoji;
    studio.appendChild(preview);

    // Personažų pasirinkimas
    const emojiTitle = document.createElement('div');
    emojiTitle.style.cssText = 'font-size:12px; color:#cbd5e1; margin-bottom:6px;';
    emojiTitle.innerText = '1. Pasirink personažą ir fono spalvą:';
    studio.appendChild(emojiTitle);

    const emojiWrap = document.createElement('div');
    emojiWrap.style.cssText = 'display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-bottom:8px;';
    emojis.forEach(em => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerText = em;
        b.style.cssText = 'padding:5px 8px; font-size:18px; background:#0f172a; border:2px solid ' + (em === savedEmoji ? '#fbbf24' : '#334155') + '; border-radius:8px; cursor:pointer;';
        b.addEventListener('click', () => {
            savedEmoji = em;
            selectedAvatar = em;
            localStorage.setItem('tuk_emoji', em);
            preview.innerText = em;
            emojiWrap.querySelectorAll('button').forEach(x => x.style.borderColor = '#334155');
            b.style.borderColor = '#fbbf24';
        });
        emojiWrap.appendChild(b);
    });
    studio.appendChild(emojiWrap);

    // Fono spalvos
    const bgWrap = document.createElement('div');
    bgWrap.style.cssText = 'display:flex; justify-content:center; gap:8px; margin-bottom:12px;';
    bgColors.forEach(col => {
        const dot = document.createElement('div');
        dot.title = col.name;
        dot.style.cssText = 'width:24px; height:24px; border-radius:50%; background:' + col.val + '; cursor:pointer; border:2px solid ' + (col.val === savedBg ? '#ffffff' : 'transparent') + '; box-shadow:0 2px 6px rgba(0,0,0,0.5);';
        dot.addEventListener('click', () => {
            savedBg = col.val;
            localStorage.setItem('tuk_bg', col.val);
            preview.style.background = col.val;
            bgWrap.querySelectorAll('div').forEach(x => x.style.borderColor = 'transparent');
            dot.style.borderColor = '#ffffff';
        });
        bgWrap.appendChild(dot);
    });
    studio.appendChild(bgWrap);

    // Kortų viršelių pasirinkimas
    const backTitle = document.createElement('div');
    backTitle.style.cssText = 'font-size:12px; color:#cbd5e1; margin-bottom:6px;';
    backTitle.innerText = '2. Pasirink kortų viršelį (nugarėlę):';
    studio.appendChild(backTitle);

    const backWrap = document.createElement('div');
    backWrap.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:6px;';

    function applyCardBackStyle(backId) {
        const found = cardBacks.find(x => x.id === backId) || cardBacks[0];
        let tag = document.getElementById('customCardBackStyle');
        if (!tag) {
            tag = document.createElement('style');
            tag.id = 'customCardBackStyle';
            document.head.appendChild(tag);
        }
        tag.innerHTML = '.card.hidden { background: url("' + found.img + '") center/cover no-repeat !important; border: 2px solid ' + found.border + ' !important; } .card.hidden::before, .card.hidden::after { content: none !important; display: none !important; } #meAvatar { background: ' + savedBg + ' !important; }';
    }

    cardBacks.forEach(cb => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.innerHTML = '<img src="' + cb.img + '" alt="" style="width:44px; height:62px; object-fit:cover; border-radius:5px; display:block; margin:0 auto 4px auto;">' + cb.label;
        btn.style.cssText = 'padding:6px 8px; font-size:12px; background:#0f172a; color:#f8fafc; border:2px solid ' + (cb.id === savedBack ? '#fbbf24' : '#334155') + '; border-radius:8px; cursor:pointer;';
        btn.addEventListener('click', () => {
            savedBack = cb.id;
            localStorage.setItem('tuk_back', cb.id);
            applyCardBackStyle(cb.id);
            backWrap.querySelectorAll('button').forEach(x => x.style.borderColor = '#334155');
            btn.style.borderColor = '#fbbf24';
        });
        backWrap.appendChild(btn);
    });
    studio.appendChild(backWrap);

    // Įterpiame studiją prieš „Sukurti naują kambarį“ mygtuką
    lobbyCard.insertBefore(studio, createBtn);
    applyCardBackStyle(savedBack);

    // Atnaujiname mano avataro foną ir prie stalo
    setInterval(() => {
        const meAv = document.getElementById('meAvatar');
        if (meAv) meAv.style.background = savedBg;
    }, 800);
})();
// --- 1. GARSO MYGTUKAS, 2. TAISYKLIŲ ATMINTINĖ IR 3. PARTIJŲ ISTORIJA BEI ČEMPIONAI ---
(function initClubExtras() {
    const roomBanner = document.querySelector('.room-banner');
    if (roomBanner) {
        const barWrap = document.createElement('div');
        barWrap.style.cssText = 'display:inline-flex; gap:8px; margin-left:12px; vertical-align:middle;';

        // 1. Garso mygtukas
        const soundBtn = document.createElement('button');
        soundBtn.type = 'button';
        let isMuted = (localStorage.getItem('tuk_mute') === '1');
        soundBtn.innerText = isMuted ? '🔇 Tylu' : '🔊 Garsas';
        soundBtn.style.cssText = 'padding:4px 10px; font-size:12px; border-radius:12px; background:#1e293b; color:#fde68a; border:1px solid #fbbf24;';
        soundBtn.addEventListener('click', () => {
            isMuted = !isMuted;
            localStorage.setItem('tuk_mute', isMuted ? '1' : '0');
            soundBtn.innerText = isMuted ? '🔇 Tylu' : '🔊 Garsas';
        });

        // 2. Taisyklių mygtukas
        const rulesBtn = document.createElement('button');
        rulesBtn.type = 'button';
        rulesBtn.innerText = '📖 Taisyklės';
        rulesBtn.style.cssText = 'padding:4px 10px; font-size:12px; border-radius:12px; background:#1e293b; color:#fde68a; border:1px solid #fbbf24;';
        rulesBtn.addEventListener('click', () => {
            modal.style.display = 'flex';
        });

        barWrap.appendChild(soundBtn);
        barWrap.appendChild(rulesBtn);
        roomBanner.appendChild(barWrap);
    }

    // Taisyklių langas (Modal)
    const modal = document.createElement('div');
    modal.style.cssText = 'display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.82); z-index:10000; align-items:center; justify-content:center; padding:16px;';
    modal.innerHTML = '<div style="background:#0f172a; border:2px solid #fbbf24; border-radius:18px; max-width:480px; width:100%; padding:20px; text-align:left; color:#f8fafc; box-shadow:0 20px 50px rgba(0,0,0,0.9);">' +
        '<h3 style="margin:0 0 12px 0; color:#fbbf24; text-align:center;">📖 Greita „Tūkstančio“ atmintinė</h3>' +
        '<ul style="padding-left:18px; line-height:1.6; font-size:14px; color:#e2e8f0; margin:0 0 16px 0;">' +
        '<li><strong>Tikslas:</strong> Pirmam surinkti <strong>1000 taškų</strong>.</li>' +
        '<li><strong>Poros (Q + K):</strong> ♣ 100 | ♠ 80 | ♥ 60 | ♦ 40 tšk. (skelbiamos einant pirmam kirtyje).</li>' +
        '<li><strong>Aklas žaidimas [x2]:</strong> Statant neatvertus kortų, taškai (ir bauda) dvigubinami.</li>' +
        '<li><strong>900 „Statinė“ 🛢️:</strong> Pasiekus 900 tšk., taškai nebekyla – būtina laimėti statymą ir pasiekti 1000.</li>' +
        '<li><strong>Pagalbos (1 kartą per žaidimą):</strong> <em>Duoti pliusą</em> (kitiems po +60) arba <em>3 devynakių spėjimas</em> (+120 / -120).</li>' +
        '</ul>' +
        '<button id="closeQuickRules" style="width:100%; background:#10b981; color:white; padding:10px; border-radius:10px;">Supratau, grįžti prie stalo</button>' +
        '</div>';
    document.body.appendChild(modal);
    modal.querySelector('#closeQuickRules').addEventListener('click', () => modal.style.display = 'none');

    // 3. Partijų istorija ir čempionų lentelė šoninėje kolonoje
    const sideCol = document.querySelector('.side-column');
    if (sideCol) {
        const statsPanel = document.createElement('div');
        statsPanel.className = 'side-panel';
        statsPanel.innerHTML = '<h4>🏆 Čempionai ir Istorija</h4>' +
            '<div id="champBoard" style="font-size:12px; color:#fde68a; margin-bottom:8px; text-align:left;">Kol kas pergalių nėra</div>' +
            '<div style="border-top:1px solid rgba(255,255,255,0.12); padding-top:6px; font-size:11px; color:#94a3b8; text-align:left;">Paskutinės partijos:</div>' +
            '<div id="roundHistoryList" style="max-height:110px; overflow-y:auto; font-size:12px; text-align:left; margin-top:4px; display:flex; flex-direction:column; gap:4px;"></div>';
        sideCol.appendChild(statsPanel);
    }

    function renderChampBoard() {
        const board = document.getElementById('champBoard');
        if (!board) return;
        const champs = JSON.parse(localStorage.getItem('tuk_champs') || '{}');
        const entries = Object.entries(champs).sort((a, b) => b - a);
        if (entries.length === 0) {
            board.innerText = 'Sužaisk žaidimą iki 1000 tšk., kad patektum į lentelę!';
            return;
        }
        board.innerHTML = entries.slice(0, 5).map(([name, wins], idx) => {
            const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : '🎖️'));
            return '<div>' + medal + ' <strong>' + name + '</strong>: ' + wins + ' perg.</div>';
        }).join('');
    }
    renderChampBoard();

    let lastRecordedPhase = null;
    socket.on('gameState', (state) => {
        if (state.phase === 'ROUND_OVER' && lastRecordedPhase !== 'ROUND_OVER') {
            const list = document.getElementById('roundHistoryList');
            if (list) {
                const row = document.createElement('div');
                row.style.cssText = 'background:rgba(30,41,59,0.8); padding:4px 6px; border-radius:6px;';
                const summary = state.seats.map(s => s.avatar + ' ' + s.name + ': ' + s.totalScore).join(' | ');
                row.innerText = summary;
                list.prepend(row);
            }
        }
        if (state.phase === 'GAME_OVER' && lastRecordedPhase !== 'GAME_OVER') {
            const winner = state.seats.reduce((best, cur) => cur.totalScore > best.totalScore ? cur : best, state.seats);
            if (winner && winner.totalScore >= 1000) {
                const champs = JSON.parse(localStorage.getItem('tuk_champs') || '{}');
                champs[winner.name] = (champs[winner.name] || 0) + 1;
                localStorage.setItem('tuk_champs', JSON.stringify(champs));
                renderChampBoard();
            }
        }
        lastRecordedPhase = state.phase;
    });
})();
// --- GREITOJO REŽIMO (500 TŠK.) IR KLASIKINIO (1000 TŠK.) PASIRINKIMAS ---
(function initGameModePicker() {
    const lobbyCard = document.getElementById('lobbyScreen');
    const oldCreateBtn = document.getElementById('createRoomBtn');
    if (!lobbyCard || !oldCreateBtn) return;

    // Pakeičiame mygtuką nauja kopija, kad garantuotai siųstų pasirinktą taškų ribą
    const createBtn = oldCreateBtn.cloneNode(true);
    oldCreateBtn.parentNode.replaceChild(createBtn, oldCreateBtn);

    let chosenGoal = 1000;

    createBtn.addEventListener('click', () => {
        const name = document.getElementById('playerNameInput').value.trim() || 'Žaidėjas';
        socket.emit('createRoom', {
            playerName: name,
            avatar: selectedAvatar,
            playerToken: myPlayerId,
            targetScore: chosenGoal
        });
    });

    const modeBox = document.createElement('div');
    modeBox.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;';

    const btn1000 = document.createElement('button');
    btn1000.type = 'button';
    btn1000.innerText = '🏆 Klasikinis (1000)';
    btn1000.style.cssText = 'padding:8px; font-size:13px; background:#10b981; color:#fff; border:2px solid #fef08a; border-radius:10px; cursor:pointer;';

    const btn500 = document.createElement('button');
    btn500.type = 'button';
    btn500.innerText = '⚡ Greitasis (500)';
    btn500.style.cssText = 'padding:8px; font-size:13px; background:#1e293b; color:#cbd5e1; border:2px solid #334155; border-radius:10px; cursor:pointer;';

    btn1000.addEventListener('click', () => {
        chosenGoal = 1000;
        btn1000.style.background = '#10b981';
        btn1000.style.color = '#fff';
        btn1000.style.borderColor = '#fef08a';
        btn500.style.background = '#1e293b';
        btn500.style.color = '#cbd5e1';
        btn500.style.borderColor = '#334155';
    });

    btn500.addEventListener('click', () => {
        chosenGoal = 500;
        btn500.style.background = '#f59e0b';
        btn500.style.color = '#111';
        btn500.style.borderColor = '#fef08a';
        btn1000.style.background = '#1e293b';
        btn1000.style.color = '#cbd5e1';
        btn1000.style.borderColor = '#334155';
    });

    modeBox.appendChild(btn1000);
    modeBox.appendChild(btn500);
    lobbyCard.insertBefore(modeBox, createBtn);

    // Pritaikome visus taškų rodymus ir stalo vandens ženklą pagal pasirinktą režimą
    socket.on('gameState', (state) => {
        const goal = state.targetScore || chosenGoal || 1000;
        const barrel = goal - 100;
        const myIdx = state.mySeatIndex;
        const leftIdx = (myIdx + 1) % 3;
        const rightIdx = (myIdx + 2) % 3;

        const me = state.seats[myIdx];
        const left = state.seats[leftIdx];
        const right = state.seats[rightIdx];

        const watermark = document.querySelector('.table-watermark div');
        if (watermark) watermark.innerText = goal;

        const meHeader = document.getElementById('meHeader');
        if (meHeader && me) {
            const blindTag = me.isBlind ? ' 🙈 [Aklai x2]' : '';
            const barrelTag = me.totalScore >= barrel ? ' 🛢️' : '';
            meHeader.innerText = me.name + blindTag + barrelTag + ' | Bendri: ' + me.totalScore + ' / ' + goal + ' | Partijoje: ' + me.roundScore;
        }

        const leftName = document.getElementById('leftName');
        if (leftName && left) {
            leftName.innerText = left.name + (left.totalScore >= barrel ? ' 🛢️' : '');
            if (leftName.nextElementSibling) leftName.nextElementSibling.innerHTML = 'Bendri: <strong>' + left.totalScore + '</strong> / ' + goal;
        }

        const rightName = document.getElementById('rightName');
        if (rightName && right) {
            rightName.innerText = right.name + (right.totalScore >= barrel ? ' 🛢️' : '');
            if (rightName.nextElementSibling) rightName.nextElementSibling.innerHTML = 'Bendri: <strong>' + right.totalScore + '</strong> / ' + goal;
        }

        const leftBox = document.getElementById('box-left');
        const rightBox = document.getElementById('box-right');
        const meBox = document.getElementById('box-me');
        if (leftBox && left) leftBox.classList.toggle('on-barrel', left.totalScore >= barrel);
        if (rightBox && right) rightBox.classList.toggle('on-barrel', right.totalScore >= barrel);
        if (meBox && me) meBox.classList.toggle('on-barrel', me.totalScore >= barrel);
    });
})();
// --- POMPASTIŠKAS ČEMPIONO ŠOU (GAME_OVER) ---
(function initChampionShow() {
    const style = document.createElement('style');
    style.innerHTML = '@keyframes champPop { 0% { transform: scale(0.3) rotate(-6deg); opacity: 0; } 60% { transform: scale(1.06) rotate(1deg); opacity: 1; } 100% { transform: scale(1) rotate(0deg); opacity: 1; } } @keyframes trophyFloat { 0%, 100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-10px) scale(1.12); } } @keyframes fireworkBurst { 0% { transform: translate(0, 0) scale(1); opacity: 1; } 100% { transform: translate(var(--dx), var(--dy)) scale(0.2); opacity: 0; } } .champ-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: radial-gradient(circle at center, rgba(251,191,36,0.28) 0%, rgba(2,6,23,0.92) 85%); z-index: 10005; display: flex; align-items: center; justify-content: center; padding: 16px; } .champ-card { background: linear-gradient(145deg, #1e1b4b 0%, #0f172a 55%, #451a03 100%); border: 4px solid #fbbf24; border-radius: 24px; max-width: 440px; width: 100%; padding: 26px 22px; text-align: center; color: #fff; box-shadow: 0 0 60px rgba(251,191,36,0.85), inset 0 0 30px rgba(251,191,36,0.25); animation: champPop 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards; position: relative; z-index: 10007; } .champ-trophy { font-size: 74px; display: inline-block; filter: drop-shadow(0 0 22px #fbbf24); animation: trophyFloat 1.8s infinite ease-in-out; } .fw-spark { position: fixed; width: 8px; height: 8px; border-radius: 50%; pointer-events: none; z-index: 10006; animation: fireworkBurst 1.1s ease-out forwards; }';
    document.head.appendChild(style);

    function playChampionFanfare() {
        if (localStorage.getItem('tuk_mute') === '1') return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const notes = [523.25, 659.25, 783.99, 1046.50, 783.99, 1046.50];
            const times = [0, 0.14, 0.28, 0.44, 0.68, 0.84];
            const durs = [0.13, 0.13, 0.15, 0.22, 0.14, 0.65];
            notes.forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + times[i]);
                gain.gain.setValueAtTime(0.22, ctx.currentTime + times[i]);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + times[i] + durs[i]);
                osc.start(ctx.currentTime + times[i]);
                osc.stop(ctx.currentTime + times[i] + durs[i]);
            });
        } catch (e) {}
    }

    function launchFireworks() {
        const colors = ['#fbbf24', '#ef4444', '#10b981', '#3b82f6', '#f472b6', '#ffffff'];
        for (let b = 0; b < 7; b++) {
            setTimeout(() => {
                const cx = Math.random() * 80 + 10;
                const cy = Math.random() * 55 + 15;
                const col = colors[Math.floor(Math.random() * colors.length)];
                for (let p = 0; p < 22; p++) {
                    const spark = document.createElement('div');
                    spark.className = 'fw-spark';
                    spark.style.left = cx + 'vw';
                    spark.style.top = cy + 'vh';
                    spark.style.backgroundColor = col;
                    spark.style.boxShadow = '0 0 10px ' + col;
                    const angle = (Math.PI * 2 * p) / 22;
                    const dist = Math.random() * 140 + 60;
                    spark.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
                    spark.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
                    document.body.appendChild(spark);
                    setTimeout(() => spark.remove(), 1150);
                }
            }, b * 420);
        }
    }

    function showChampionModal(state) {
        const old = document.querySelector('.champ-overlay');
        if (old) old.remove();

        const ranked = state.seats.slice().sort((a, b) => b.totalScore - a.totalScore);
        const champ = ranked.at(0);
        const goal = state.targetScore || 1000;

        playChampionFanfare();
        launchFireworks();
        if (typeof triggerConfetti === 'function') triggerConfetti();
        try { if (navigator.vibrate) navigator.vibrate([120, 60, 120, 60, 300]); } catch (e) {}

        const overlay = document.createElement('div');
        overlay.className = 'champ-overlay';

        const podiumHtml = ranked.map((s, idx) => {
            const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : '🥉');
            const rowBg = idx === 0 ? 'rgba(251,191,36,0.22)' : 'rgba(30,41,59,0.75)';
            const rowBorder = idx === 0 ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)';
            return '<div style="display:flex; justify-content:space-between; align-items:center; background:' + rowBg + '; border:' + rowBorder + '; padding:10px 14px; border-radius:12px; margin-bottom:8px;">' +
                '<div style="font-size:16px; font-weight:bold;">' + medal + ' ' + s.avatar + ' ' + s.name + '</div>' +
                '<div style="font-size:16px; font-weight:900; color:#fde68a;">' + s.totalScore + ' / ' + goal + '</div>' +
                '</div>';
        }).join('');

        overlay.innerHTML = '<div class="champ-card">' +
            '<div class="champ-trophy">🏆</div>' +
            '<div style="font-size:13px; letter-spacing:3px; color:#fde68a; font-weight:bold; margin-top:4px;">KLUBO ČEMPIONAS</div>' +
            '<h2 style="margin:6px 0 4px 0; font-size:28px; color:#fbbf24; text-shadow:0 2px 10px rgba(0,0,0,0.8);">' + champ.avatar + ' ' + champ.name + '</h2>' +
            '<div style="font-size:14px; color:#cbd5e1; margin-bottom:16px;">Surinko <strong>' + champ.totalScore + '</strong> taškų ir laimėjo partiją!</div>' +
            '<div style="margin-bottom:18px;">' + podiumHtml + '</div>' +
            '<button id="closeChampShowBtn" style="width:100%; padding:13px; font-size:16px; font-weight:900; background:linear-gradient(135deg, #f59e0b, #d97706); color:#111; border-radius:14px; border:2px solid #fef08a; cursor:pointer; box-shadow:0 6px 20px rgba(245,158,11,0.5);">🎉 Užbaigti šventę ir grįžti prie stalo</button>' +
            '</div>';

        document.body.appendChild(overlay);
        overlay.querySelector('#closeChampShowBtn').addEventListener('click', () => {
            overlay.remove();
        });
    }

    let lastShowPhase = null;
    socket.on('gameState', (state) => {
        if (state.phase === 'GAME_OVER' && lastShowPhase !== 'GAME_OVER') {
            showChampionModal(state);
        }
        lastShowPhase = state.phase;
    });
})();
// --- PRABANGŪS AUKSINIAI STALO ORNAMENTAI ---
(function initTableOrnaments() {
    const table = document.querySelector('.poker-table');
    if (!table) return;

    const style = document.createElement('style');
    style.innerHTML = `
        .table-ornament-corner {
            position: absolute;
            font-size: 24px;
            color: rgba(251, 191, 36, 0.35);
            text-shadow: 0 0 12px rgba(251, 191, 36, 0.45);
            pointer-events: none;
            z-index: 1;
            user-select: none;
        }
        .orn-tl { top: 24px; left: 48px; transform: rotate(-45deg); }
        .orn-tr { top: 24px; right: 48px; transform: rotate(45deg); }
        .orn-bl { bottom: 24px; left: 48px; transform: rotate(-135deg); }
        .orn-br { bottom: 24px; right: 48px; transform: rotate(135deg); }

        .table-ornament-arc {
            position: absolute;
            left: 50%;
            transform: translateX(-50%);
            font-size: 13px;
            letter-spacing: 12px;
            color: rgba(251, 191, 36, 0.32);
            text-shadow: 0 0 8px rgba(251, 191, 36, 0.4);
            pointer-events: none;
            z-index: 1;
            white-space: nowrap;
            user-select: none;
        }
        .arc-top { top: 44px; }
        .arc-bottom { bottom: 102px; }

        .table-inner-gold-ring {
            position: absolute;
            top: 16px; left: 16px; right: 16px; bottom: 16px;
            border: 1px solid rgba(251, 191, 36, 0.25);
            border-radius: 178px;
            pointer-events: none;
            z-index: 0;
        }
        @media (max-width: 768px) {
            .table-ornament-corner { font-size: 16px; }
            .orn-tl { top: 14px; left: 22px; }
            .orn-tr { top: 14px; right: 22px; }
            .orn-bl { bottom: 14px; left: 22px; }
            .orn-br { bottom: 14px; right: 22px; }
            .table-ornament-arc { font-size: 10px; letter-spacing: 7px; }
            .arc-top { top: 34px; }
            .arc-bottom { bottom: 88px; }
            .table-inner-gold-ring { border-radius: 30px; top: 10px; left: 10px; right: 10px; bottom: 10px; }
        }
    `;
    document.head.appendChild(style);

    const ring = document.createElement('div');
    ring.className = 'table-inner-gold-ring';
    table.appendChild(ring);

    ['orn-tl', 'orn-tr', 'orn-bl', 'orn-br'].forEach(pos => {
        const c = document.createElement('div');
        c.className = 'table-ornament-corner ' + pos;
        c.innerText = '⚜️';
        table.appendChild(c);
    });

    const arcTop = document.createElement('div');
    arcTop.className = 'table-ornament-arc arc-top';
    arcTop.innerText = '✦ ♠ ♥ ♦ ♣ ✦';
    table.appendChild(arcTop);

    const arcBot = document.createElement('div');
    arcBot.className = 'table-ornament-arc arc-bottom';
    arcBot.innerText = '✦ ♣ ♦ ♥ ♠ ✦';
    table.appendChild(arcBot);
})();
// --- TIKROVIŠKA SKELDĖJUSIOS ANGLIES IR ŽARIJŲ TEKSTŪRA ---
(function initLavaWoodTable() {
    const w = 800, h = 500;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // 1. Sugeneruojame ~110 atsitiktinių taškų (anglies luitų centrų)
    const cells = [];
    for (let i = 0; i < 115; i++) {
        cells.push({
            x: Math.random() * w,
            y: Math.random() * h,
            shade: Math.floor(Math.random() * 18) + 8 // tamsūs anglies atspalviai
        });
    }

    // 2. Piešiame kiekvieną pikselį pagal Voronoi atstumą (sukuria tikrus skeldėjusius plyšius)
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;

    for (let y = 0; y < h; y++) {
        // Švelnus medžio lentų raštas
        const plankEdge = (y % 62 < 2) ? 0.5 : 1;
        const woodGrain = Math.sin(y * 0.45) * 4;

        for (let x = 0; x < w; x++) {
            let d1 = 999999, d2 = 999999, bestShade = 12;
            for (let i = 0; i < cells.length; i++) {
                const dx = (x - cells[i].x) * 0.85; // šiek tiek ištęsti kaip medžio plaušai
                const dy = y - cells[i].y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < d1) {
                    d2 = d1;
                    d1 = dist;
                    bestShade = cells[i].shade;
                } else if (dist < d2) {
                    d2 = dist;
                }
            }

            // Atstumas nuo centro (kad vidurys būtų tamsesnis kortoms, o kraštai ryškesni)
            const nx = (x - w / 2) / (w / 2);
            const ny = (y - h / 2) / (h / 2);
            const centerDist = Math.sqrt(nx * nx + ny * ny);
            const heatBoost = Math.min(1.3, Math.max(0.35, centerDist * 1.15));

            const edgeDiff = (d2 - d1) + Math.sin((x + y) * 0.08) * 1.2;
            const idx = (y * w + x) * 4;

            if (edgeDiff < 2.2 * heatBoost) {
                // Karščiausia lavos šerdis (geltona / balta)
                data[idx] = 255;
                data[idx + 1] = Math.min(255, Math.floor(190 * heatBoost));
                data[idx + 2] = Math.floor(40 * heatBoost);
                data[idx + 3] = 255;
            } else if (edgeDiff < 5.5 * heatBoost) {
                // Raudonai oranžinis žarijų švytėjimas aplink plyšį
                const glow = 1 - (edgeDiff / (5.5 * heatBoost));
                data[idx] = Math.floor((220 * glow + bestShade) * plankEdge);
                data[idx + 1] = Math.floor((55 * glow + bestShade * 0.5) * plankEdge);
                data[idx + 2] = Math.floor(bestShade * 0.3);
                data[idx + 3] = 255;
            } else {
                // Apdegusios medžio anglies paviršius su grūdėtumu
                const grain = (Math.random() - 0.5) * 6 + woodGrain;
                const c = Math.max(5, Math.min(34, (bestShade + grain) * plankEdge));
                data[idx] = c + 6;
                data[idx + 1] = c * 0.65;
                data[idx + 2] = c * 0.45;
                data[idx + 3] = 255;
            }
        }
    }
    ctx.putImageData(imgData, 0, 0);

    const dataUrl = canvas.toDataURL('image/png');

    const lavaStyle = document.createElement('style');
    lavaStyle.id = 'lavaWoodOverride';
    lavaStyle.innerHTML = `
        .poker-table.lava-mode {
            background: radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0.12) 60%, rgba(0,0,0,0.65) 100%), url('${dataUrl}') center/cover no-repeat !important;
            border-color: #1c0802 !important;
            box-shadow: inset 0 0 85px rgba(0,0,0,0.92), 0 22px 55px rgba(0,0,0,0.95), 0 0 0 3px #ea580c, 0 0 0 8px #0a0300 !important;
        }
    `;
    document.head.appendChild(lavaStyle);

    const roomBanner = document.querySelector('.room-banner');
    if (roomBanner) {
        const lavaBtn = document.createElement('button');
        lavaBtn.type = 'button';
        let isLava = (localStorage.getItem('tuk_lava_mode') === '1');
        lavaBtn.innerText = isLava ? '🔥 Lava: ĮJUNGTA' : '🔥 Lavos stalas';
        lavaBtn.style.cssText = 'padding:4px 10px; font-size:12px; border-radius:12px; background:#431407; color:#fdba74; border:1px solid #f97316; margin-left:8px; vertical-align:middle; cursor:pointer;';

        function syncLava() {
            const tbl = document.querySelector('.poker-table');
            if (tbl) tbl.classList.toggle('lava-mode', isLava);
            lavaBtn.innerText = isLava ? '🔥 Lava: ĮJUNGTA' : '🔥 Lavos stalas';
        }

        lavaBtn.addEventListener('click', () => {
            isLava = !isLava;
            localStorage.setItem('tuk_lava_mode', isLava ? '1' : '0');
            syncLava();
        });

        roomBanner.appendChild(lavaBtn);
        setInterval(syncLava, 600);
    }
})();
// --- IDEALUS BANKO IR UŽVERSTŲ KORTŲ IŠDĖSTYMAS ---
(function fixTableSpacing() {
    const sp = document.createElement('style');
    sp.innerHTML = `
        .poker-table { min-height: 520px !important; }
        .center-table { margin-top: -12px !important; margin-bottom: 58px !important; }
        @media (max-width: 768px) {
            .poker-table { min-height: 445px !important; }
            .center-table { margin-top: -8px !important; margin-bottom: 62px !important; }
        }
    `;
    document.head.appendChild(sp);
})();
// --- VIZUALINIAI PATOBULINIMAI: VĖDUOKLĖ, EMOCIJŲ BURBULAI, KOZIRIS IR KARALIŠKOS KORTOS ---
(function initUltimateVisuals() {
    const style = document.createElement('style');
    style.innerHTML = `
        /* 1. Kortų vėduoklė rankoje */
        #playerCards {
            align-items: flex-end !important;
            padding-top: 16px !important;
        }
        #playerCards .card:not(.hidden) {
            transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease !important;
            transform-origin: bottom center !important;
        }
        #playerCards .card:not(.hidden):hover {
            transform: translateY(-18px) rotate(0deg) scale(1.1) !important;
            z-index: 30 !important;
            box-shadow: 0 12px 24px rgba(0, 0, 0, 0.85), 0 0 16px rgba(251, 191, 36, 0.8) !important;
        }

        /* 2. Kortų įskridimas į stalą iš žaidėjo pusės */
        @keyframes flyFromBottom {
            0% { transform: translateY(85px) scale(0.75) rotate(-8deg); opacity: 0; }
            100% { transform: translateY(0) scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes flyFromLeft {
            0% { transform: translate(-110px, -45px) scale(0.75) rotate(-14deg); opacity: 0; }
            100% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes flyFromRight {
            0% { transform: translate(110px, -45px) scale(0.75) rotate(14deg); opacity: 0; }
            100% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; }
        }
        .card-fly-me { animation: flyFromBottom 0.38s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .card-fly-left { animation: flyFromLeft 0.38s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .card-fly-right { animation: flyFromRight 0.38s cubic-bezier(0.22, 1, 0.36, 1) forwards; }

        /* 3. Karališkos K ir Q kortos su karūnomis */
        .card.royal-card {
            border: 2px solid #eab308 !important;
            background-image: linear-gradient(145deg, #ffffff 0%, #fef9c3 100%) !important;
        }
        .card.royal-card::after {
            content: '👑';
            position: absolute;
            top: 3px;
            right: 4px;
            font-size: 11px;
            filter: drop-shadow(0 1px 2px rgba(0,0,0,0.4));
        }

        /* 4. Emocijų burbulai virš avatarų */
        @keyframes emojiBubblePop {
            0% { transform: translate(-50%, 10px) scale(0.2); opacity: 0; }
            18% { transform: translate(-50%, -8px) scale(1.25); opacity: 1; }
            75% { transform: translate(-50%, -14px) scale(1); opacity: 1; }
            100% { transform: translate(-50%, -32px) scale(0.8); opacity: 0; }
        }
        .seat-emoji-bubble {
            position: absolute;
            top: -18px;
            left: 50%;
            transform: translateX(-50%);
            font-size: 36px;
            background: rgba(15, 23, 42, 0.9);
            border: 2px solid #fbbf24;
            border-radius: 50%;
            width: 54px;
            height: 54px;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 8px 20px rgba(0, 0, 0, 0.8), 0 0 15px rgba(251, 191, 36, 0.7);
            z-index: 90;
            pointer-events: none;
            animation: emojiBubblePop 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        /* 5. Pulsuojantis koziris stalo centre */
        @keyframes trumpBgPulse {
            0%, 100% { transform: translate(-50%, -50%) scale(1); opacity: 0.14; }
            50% { transform: translate(-50%, -50%) scale(1.08); opacity: 0.24; }
        }
        .table-trump-bg {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            font-size: 175px;
            pointer-events: none;
            z-index: 0;
            user-select: none;
            animation: trumpBgPulse 3s infinite ease-in-out;
        }
    `;
    document.head.appendChild(style);

    // Sukuriame kozirio fono simbolį ant stalo
    const table = document.querySelector('.poker-table');
    let trumpBgEl = null;
    if (table) {
        trumpBgEl = document.createElement('div');
        trumpBgEl.className = 'table-trump-bg';
        trumpBgEl.style.display = 'none';
        table.appendChild(trumpBgEl);
    }

    // Periodiškai pritaikome vėduoklės lanką ir karūnas ant K bei Q kortų
    setInterval(() => {
        const myCards = Array.from(document.querySelectorAll('#playerCards .card:not(.hidden)'));
        const total = myCards.length;
        myCards.forEach((card, i) => {
            const txt = card.innerText || '';
            if (txt.startsWith('K') || txt.startsWith('Q')) {
                card.classList.add('royal-card');
            }
            if (total > 1 && !card.matches(':hover')) {
                const mid = (total - 1) / 2;
                const offset = i - mid;
                const angle = offset * 2.6;
                const lift = Math.abs(offset) * 1.8;
                card.style.transform = `translateY(${lift}px) rotate(${angle}deg)`;
            }
        });

        document.querySelectorAll('#tableCards .card:not(.hidden)').forEach(card => {
            const txt = card.innerText || '';
            if (txt.startsWith('K') || txt.startsWith('Q')) {
                card.classList.add('royal-card');
            }
        });
    }, 250);

    // Stebime naujas kortas ant stalo ir kozirį
    let prevTrickLen = 0;
    socket.on('gameState', (state) => {
        if (trumpBgEl) {
            if (state.trumpSuit) {
                trumpBgEl.style.display = 'block';
                trumpBgEl.innerText = state.trumpSuit;
                const isRed = (state.trumpSuit === '♥' || state.trumpSuit === '♦');
                trumpBgEl.style.color = isRed ? '#ef4444' : '#fbbf24';
            } else {
                trumpBgEl.style.display = 'none';
            }
        }

        const curLen = (state.trickCards || []).length;
        if (curLen > prevTrickLen && curLen > 0) {
            const lastMove = state.trickCards[curLen - 1];
            const myIdx = state.mySeatIndex;
            const leftIdx = (myIdx + 1) % 3;
            let animClass = 'card-fly-me';
            if (lastMove.seatIndex === leftIdx) animClass = 'card-fly-left';
            else if (lastMove.seatIndex !== myIdx) animClass = 'card-fly-right';

            const wrappers = document.querySelectorAll('#tableCards > div');
            const lastWrapper = wrappers[wrappers.length - 1];
            if (lastWrapper) {
                lastWrapper.classList.add(animClass);
            }
        }
        prevTrickLen = curLen;
    });

    // Emocijų burbulai virš siuntėjo avataro prie stalo
    socket.on('chatMessage', ({ sender, text }) => {
        const clean = (text || '').trim();
        if (clean.length > 4 || !lastState || !lastState.seats) return;

        const myIdx = lastState.mySeatIndex;
        const leftIdx = (myIdx + 1) % 3;
        const rightIdx = (myIdx + 2) % 3;

        let targetBoxId = null;
        if (lastState.seats[myIdx] && lastState.seats[myIdx].name === sender) targetBoxId = 'box-me';
        else if (lastState.seats[leftIdx] && lastState.seats[leftIdx].name === sender) targetBoxId = 'box-left';
        else if (lastState.seats[rightIdx] && lastState.seats[rightIdx].name === sender) targetBoxId = 'box-right';

        const box = targetBoxId ? document.getElementById(targetBoxId) : null;
        if (box) {
            const oldBubble = box.querySelector('.seat-emoji-bubble');
            if (oldBubble) oldBubble.remove();

            const bubble = document.createElement('div');
            bubble.className = 'seat-emoji-bubble';
            bubble.innerText = clean;
            box.style.position = 'relative';
            box.appendChild(bubble);
            setTimeout(() => bubble.remove(), 2450);
        }
    });
})();
// --- RYŠKUS KORTŲ SKRYDIS, TAŠKŲ BURBULAI IR STATYMO ŽETONAS ---
(function initEnhancedAnimations() {
    const style = document.createElement('style');
    style.innerHTML = `
        /* Ryškus ir lėtesnis kortos įskridimas su atšokimu */
        @keyframes superFlyBottom {
            0% { transform: translateY(150px) scale(0.55) rotate(-18deg); opacity: 0; filter: drop-shadow(0 0 18px #fbbf24); }
            70% { transform: translateY(-8px) scale(1.08) rotate(3deg); opacity: 1; filter: drop-shadow(0 0 12px #fbbf24); }
            100% { transform: translateY(0) scale(1) rotate(0deg); opacity: 1; filter: none; }
        }
        @keyframes superFlyLeft {
            0% { transform: translate(-190px, -85px) scale(0.55) rotate(-25deg); opacity: 0; filter: drop-shadow(0 0 18px #fbbf24); }
            70% { transform: translate(8px, 4px) scale(1.08) rotate(4deg); opacity: 1; filter: drop-shadow(0 0 12px #fbbf24); }
            100% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; filter: none; }
        }
        @keyframes superFlyRight {
            0% { transform: translate(190px, -85px) scale(0.55) rotate(25deg); opacity: 0; filter: drop-shadow(0 0 18px #fbbf24); }
            70% { transform: translate(-8px, 4px) scale(1.08) rotate(-4deg); opacity: 1; filter: drop-shadow(0 0 12px #fbbf24); }
            100% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; filter: none; }
        }
        .card-fly-me { animation: superFlyBottom 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards !important; }
        .card-fly-left { animation: superFlyLeft 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards !important; }
        .card-fly-right { animation: superFlyRight 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards !important; }

        /* Skrendantis taškų burbulas laimėtojui */
        @keyframes ptsFlyToWinner {
            0% { transform: translate(-50%, -50%) scale(0.5); opacity: 0; }
            25% { transform: translate(-50%, -50%) scale(1.25); opacity: 1; }
            100% { transform: translate(var(--tx), var(--ty)) scale(0.7); opacity: 0; }
        }
        .floating-pts-orb {
            position: absolute;
            top: 50%;
            left: 50%;
            background: linear-gradient(135deg, #10b981, #047857);
            color: #fef08a;
            border: 2px solid #fbbf24;
            padding: 6px 14px;
            border-radius: 20px;
            font-weight: 900;
            font-size: 16px;
            box-shadow: 0 0 22px rgba(16, 185, 129, 0.9);
            pointer-events: none;
            z-index: 95;
            white-space: nowrap;
            animation: ptsFlyToWinner 1.25s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        /* Statymo žetonas ant stalo */
        .active-bid-chip {
            position: absolute;
            top: 14px;
            right: 24px;
            background: radial-gradient(circle at 30% 30%, #fbbf24, #b45309);
            color: #111;
            border: 3px dashed #fef08a;
            border-radius: 50px;
            padding: 6px 14px;
            font-weight: 900;
            font-size: 13px;
            box-shadow: 0 6px 16px rgba(0, 0, 0, 0.8), 0 0 15px rgba(251, 191, 36, 0.6);
            z-index: 25;
            pointer-events: none;
        }
        @media (max-width: 768px) {
            .active-bid-chip { top: 8px; right: 12px; padding: 4px 10px; font-size: 11px; }
        }
    `;
    document.head.appendChild(style);

    const table = document.querySelector('.poker-table');
    let bidChip = null;
    if (table) {
        bidChip = document.createElement('div');
        bidChip.className = 'active-bid-chip';
        bidChip.style.display = 'none';
        table.appendChild(bidChip);
    }

    let lastStatusOrb = '';
    socket.on('gameState', (state) => {
        // 1. Statymo žetonas žaidimo metu
        if (bidChip) {
            if (state.phase === 'PLAYING' && state.seats[state.highestBidderIndex]) {
                const bSeat = state.seats[state.highestBidderIndex];
                bidChip.style.display = 'block';
                bidChip.innerText = (bSeat.isBlind ? '🙈 ' : '🎯 ') + bSeat.name + ': ' + state.currentBid + (bSeat.isBlind ? ' [x2]' : '');
            } else {
                bidChip.style.display = 'none';
            }
        }

        // 2. Skrendantis taškų burbulas paėmus kirtį
        if (table && state.statusText && state.statusText !== lastStatusOrb) {
            lastStatusOrb = state.statusText;
            if (state.statusText.includes('Kirtį paėmė')) {
                const nums = state.statusText.match(/[0-9]+/g);
                const pts = nums ? nums[nums.length - 1] : '0';
                const myIdx = state.mySeatIndex;
                const leftIdx = (myIdx + 1) % 3;
                const rightIdx = (myIdx + 2) % 3;

                let tx = '-50%', ty = '130px'; // į mane (apačią)
                if (state.seats[leftIdx] && state.statusText.includes(state.seats[leftIdx].name)) {
                    tx = '-210px'; ty = '-110px'; // į kairįjį
                } else if (state.seats[rightIdx] && state.statusText.includes(state.seats[rightIdx].name)) {
                    tx = '110px'; ty = '-110px'; // į dešinįjį
                }

                const orb = document.createElement('div');
                orb.className = 'floating-pts-orb';
                orb.innerText = '+' + pts + ' tšk. ✨';
                orb.style.setProperty('--tx', tx);
                orb.style.setProperty('--ty', ty);
                table.appendChild(orb);
                setTimeout(() => orb.remove(), 1300);
            }
        }
    });
})();
// --- TIKRAS SUDEGIMAS: veikėjas užsidega liepsnose (vietoje trypiančio demono) ---
(function initBurnFlamesEffect() {
    const style = document.createElement('style');
    style.innerHTML = `
        .burn-flames {
            position: fixed;
            z-index: 10020;
            pointer-events: none;
            transform: translate(-50%, -50%);
            transition: opacity 0.7s ease;
        }
        .burn-flames.burn-fade-out { opacity: 0; }
        .burn-glow {
            position: absolute;
            inset: -8% -6%;
            background: radial-gradient(ellipse at 50% 80%,
                rgba(255, 190, 60, 0.28) 0%,
                rgba(249, 115, 22, 0.18) 40%,
                rgba(220, 38, 38, 0.08) 64%,
                transparent 78%);
            filter: blur(10px);
            animation: burnGlowPulse 0.9s infinite alternate ease-in-out;
        }
        @keyframes burnGlowPulse {
            from { opacity: 0.55; transform: scale(1); }
            to { opacity: 0.8; transform: scale(1.03); }
        }
        .burn-flame {
            position: absolute;
            bottom: 2%;
            width: 26%;
            border-radius: 50% 50% 50% 50% / 68% 68% 32% 32%;
            background: radial-gradient(ellipse at 50% 88%,
                rgba(255, 251, 230, 0.82) 0%, rgba(253, 224, 71, 0.62) 28%,
                rgba(251, 146, 60, 0.48) 54%, rgba(234, 88, 12, 0.30) 76%,
                rgba(185, 28, 28, 0) 100%);
            filter: blur(2.5px);
            mix-blend-mode: screen;
            transform-origin: 50% 100%;
            animation: burnFlicker 0.55s infinite alternate ease-in-out;
        }
        @keyframes burnFlicker {
            from { transform: rotate(calc(var(--lean, 0deg) - 1.5deg)) scale(0.97, 0.95); opacity: 0.55; }
            to { transform: rotate(calc(var(--lean, 0deg) + 1.5deg)) scale(1.02, 1.05); opacity: 0.78; }
        }
        .burn-ember {
            position: absolute;
            bottom: 14%;
            width: 3px;
            height: 3px;
            border-radius: 50%;
            background: rgba(253, 230, 138, 0.85);
            box-shadow: 0 0 5px 1px rgba(249, 115, 22, 0.45);
            animation: burnEmberRise 1.6s infinite ease-out;
        }
        @keyframes burnEmberRise {
            0% { transform: translate(0, 0) scale(1); opacity: 0.7; }
            100% { transform: translate(var(--drift, 8px), -92px) scale(0.3); opacity: 0; }
        }
        .burn-smoke {
            position: absolute;
            top: -2%;
            width: 36%;
            height: 26%;
            border-radius: 50%;
            background: radial-gradient(ellipse at center,
                rgba(55, 55, 60, 0.28) 0%, rgba(55, 55, 60, 0) 70%);
            filter: blur(10px);
            animation: burnSmokeRise 2.2s forwards ease-out;
        }
        @keyframes burnSmokeRise {
            0% { transform: translateY(10px) scale(0.7); opacity: 0; }
            30% { opacity: 0.45; }
            100% { transform: translateY(-54px) scale(1.25); opacity: 0; }
        }
        .burn-label {
            position: absolute;
            top: -28px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(69, 10, 10, 0.88);
            color: #fde68a;
            font-weight: 700;
            font-size: 15px;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            padding: 5px 12px;
            border-radius: 6px;
            border: 2px solid rgba(249, 115, 22, 0.85);
            white-space: nowrap;
            box-shadow: 0 4px 12px rgba(0,0,0,0.55), 0 0 14px rgba(249, 115, 22, 0.45);
            opacity: 0;
            animation: burnLabelPop 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.55s forwards;
        }
        @keyframes burnLabelPop {
            0% { transform: translateX(-50%) translateY(-14px) rotate(-8deg) scale(1.7); opacity: 0; }
            60% { transform: translateX(-50%) translateY(2px) rotate(-4deg) scale(0.94); opacity: 1; }
            100% { transform: translateX(-50%) translateY(0) rotate(-4deg) scale(1); opacity: 1; }
        }
        /* Veikėjas liepsnose purtosi ir apanglėja, po to atsistato.
           Transform išlaiko sėdynės pasvirimą ir veidrodinimą (--tilt/--flip);
           savo veikėjui iš nugaros kintamųjų nėra – numatytosios reikšmės tinka. */
        @keyframes burnChar {
            0% {
                transform: translateY(0) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 1);
                filter: brightness(1.28) contrast(1.05) saturate(1.22)
                        drop-shadow(0 0 12px rgba(249, 115, 22, 0.45));
            }
            18%, 42%, 64% {
                transform: translateY(-1px) rotate(calc(var(--tilt, 0deg) + 0.7deg)) scale(calc(var(--flip, 1) * 1.005), 0.998);
                filter: brightness(1.14) contrast(1.08) sepia(0.22) saturate(1.12)
                        drop-shadow(0 0 14px rgba(234, 88, 12, 0.45));
            }
            30%, 53%, 74% {
                transform: translateY(0) rotate(calc(var(--tilt, 0deg) - 0.7deg)) scale(calc(var(--flip, 1) * 0.998), 1.003);
                filter: brightness(1.04) contrast(1.1) sepia(0.32) saturate(0.95)
                        drop-shadow(0 0 11px rgba(220, 38, 38, 0.4));
            }
            86% {
                transform: translateY(1px) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 0.998);
                filter: brightness(0.82) contrast(1.12) sepia(0.38) saturate(0.72)
                        drop-shadow(0 0 8px rgba(234, 88, 12, 0.35));
            }
            100% {
                transform: translateY(0) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 1);
                filter: brightness(1.9) contrast(1.1) saturate(1.25)
                        drop-shadow(0 10px 16px rgba(0,0,0,0.85))
                        drop-shadow(0 0 10px rgba(251,191,36,0.18));
            }
        }
        .burning-char { animation: burnChar 2.6s ease-in-out !important; }
    `;
    document.head.appendChild(style);

    function playFireCrackle() {
        if (localStorage.getItem('tuk_mute') === '1') return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const dur = 2.2;
            const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) {
                // Triukšmas su atsitiktiniais spragsėjimais – ugnies traškėjimas
                const crackle = Math.random() < 0.001 ? (Math.random() * 0.8 - 0.4) : 0;
                data[i] = (Math.random() * 2 - 1) * 0.16 + crackle;
            }
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(1000, ctx.currentTime);
            filter.frequency.exponentialRampToValueAtTime(350, ctx.currentTime + dur);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.0001, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.10, ctx.currentTime + 0.25);
            gain.gain.setValueAtTime(0.10, ctx.currentTime + dur - 0.7);
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
            src.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            src.start();
            src.stop(ctx.currentTime + dur);
            src.onended = () => { try { ctx.close(); } catch (e) {} };
        } catch (e) {}
    }

    let lastBurnStatus = '';
    let lastBurnAt = 0;
    socket.on('gameState', (state) => {
        if (!state.statusText || state.statusText === lastBurnStatus) return;
        lastBurnStatus = state.statusText;
        if (!state.statusText.includes('SUDEGĖ') || !state.seats) return;
        const now = Date.now();
        if (now - lastBurnAt < 5000) return; // vienas sudegimas – vienas efektas
        lastBurnAt = now;

        const myIdx = state.mySeatIndex;
        const leftIdx = (myIdx + 1) % 3;
        const rightIdx = (myIdx + 2) % 3;

        let victimId = 'myBackHeroVisual';
        if (state.seats[leftIdx] && state.statusText.includes(state.seats[leftIdx].name)) {
            victimId = 'leftAvatar';
        } else if (state.seats[rightIdx] && state.statusText.includes(state.seats[rightIdx].name)) {
            victimId = 'rightAvatar';
        }

        const avatarEl = document.getElementById(victimId);
        if (!avatarEl) return;
        const charImg = avatarEl.querySelector('img');
        const targetEl = charImg || avatarEl;

        document.querySelectorAll('.burn-flames').forEach(el => el.remove());
        document.querySelectorAll('.burning-char').forEach(el => el.classList.remove('burning-char'));

        // Liepsnų perdanga tiksliai ant veikėjo (seka paskui, jei puslapis slenka)
        const flames = document.createElement('div');
        flames.className = 'burn-flames';
        const tongueSetup = [
            { left: '18%', height: '62%', lean: '-3deg', delay: '0s' },
            { left: '38%', height: '78%', lean: '0deg',  delay: '0.12s' },
            { left: '58%', height: '66%', lean: '3deg',  delay: '0.06s' }
        ];
        let html = '<div class="burn-glow"></div>';
        tongueSetup.forEach(t => {
            html += '<div class="burn-flame" style="left:' + t.left +
                ';height:' + t.height + ';--lean:' + t.lean +
                ';animation-delay:' + t.delay + '"></div>';
        });
        for (let i = 0; i < 4; i++) {
            const left = 22 + Math.round(Math.random() * 56);
            const drift = Math.round(Math.random() * 24 - 12);
            const delay = (Math.random() * 1.1).toFixed(2);
            html += '<div class="burn-ember" style="left:' + left +
                '%;--drift:' + drift + 'px;animation-delay:' + delay + 's"></div>';
        }
        html += '<div class="burn-smoke" style="left:32%"></div>' +
                '<div class="burn-label">🔥 Sudegė</div>';
        flames.innerHTML = html;
        document.body.appendChild(flames);

        function placeFlames() {
            const rect = targetEl.getBoundingClientRect();
            if (!rect.width) return;
            flames.style.left = (rect.left + rect.width / 2) + 'px';
            flames.style.top = (rect.top + rect.height / 2) + 'px';
            flames.style.width = Math.max(80, rect.width * 0.92) + 'px';
            flames.style.height = Math.max(80, rect.height * 0.94) + 'px';
        }
        placeFlames();
        const followTimer = setInterval(placeFlames, 60);

        targetEl.classList.add('burning-char');
        playFireCrackle();
        try { if (navigator.vibrate) navigator.vibrate([60, 40, 80]); } catch (e) {}

        // Po ~2,5 s liepsnos elegantiškai užgęsta, veikėjas atsistato
        setTimeout(() => flames.classList.add('burn-fade-out'), 2250);
        setTimeout(() => {
            clearInterval(followTimer);
            flames.remove();
            targetEl.classList.remove('burning-char');
        }, 2800);
    });
})();

// --- 3D VEIKĖJŲ PORTRETAI IR TIKROVIŠKI VEIKĖJAI IŠ NUGAROS ---
(function init3DCharactersAndDemon() {
    const heroList = [
        { id: '🐶', name: 'Vego', file: 'char-vego', facing: 'right' },
        { id: '👹', name: 'Ogis', file: 'char-ogis', facing: 'right' },
        { id: '🐺', name: 'Vilkas', file: 'char-wolf', facing: 'right' },
        { id: '🛡️', name: 'Riteris', file: 'char-knight', facing: 'right' },
        { id: '🦊', name: 'Lapė', file: 'char-fox', facing: 'right' },
        { id: '🐻', name: 'Lokys', file: 'char-bear', facing: 'right' },
        { id: '🐍', name: 'Gyvatė', file: 'char-snake', facing: 'right' },
        { id: '🦍', name: 'Gorila', file: 'char-gorilla', facing: 'right' },
        { id: '🐂', name: 'Minotauras', file: 'char-minotaur2', facing: 'right' },
        { id: '😈', name: 'Velnias', file: 'char-devil2', facing: 'right' }
    ];

    const heroMap = {};
    heroList.forEach(h => { heroMap[h.id] = h; });
    const processedCache = {};

    // Iš anksto paruošiam visus veikėjus (po vieną, kad neapkrautų), kad žaidimo metu paveikslėliai nemirgėtų
    setTimeout(() => {
        heroList.forEach((h, i) => {
            setTimeout(() => { loadCutoutImage(h.file, () => {}, false); loadCutoutImage(h.file + '-back', () => {}, 0.80); }, i * 150);
        });
    }, 400);

    // Iškerpa mėlyną foną (ir, jei nurodyta cropBottom, nukerpa apatinį stalo/kėdės kraštą)
    function loadCutoutImage(baseName, callback, cropBottomRatio) {
        const cacheKey = baseName + (cropBottomRatio ? '_back' : '');
        if (processedCache[cacheKey]) {
            callback(processedCache[cacheKey]);
            return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        let triedPng = false;
        img.onload = () => {
            try {
                const cvs = document.createElement('canvas');
                const maxW = 420;
                const scale = Math.min(1, maxW / img.width);
                const fullW = Math.floor(img.width * scale);
                const fullH = Math.floor(img.height * scale);
                const cutH = cropBottomRatio ? Math.floor(fullH * cropBottomRatio) : fullH;

                cvs.width = fullW;
                cvs.height = cutH;
                const ctx = cvs.getContext('2d');
                ctx.drawImage(img, 0, 0, fullW, fullH);

                const imgData = ctx.getImageData(0, 0, fullW, cutH);
                const d = imgData.data;
                const bgR = d[0], bgG = d[1], bgB = d[2];

                for (let y = 0; y < cutH; y++) {
                    // Švelnus apačios išblukinimas nugaros nuotraukoms, kad gražiai susilietų su stalu
                    const bottomFade = cropBottomRatio && y > cutH * 0.84
                        ? Math.max(0, 1 - (y - cutH * 0.84) / (cutH * 0.16))
                        : 1;

                    for (let x = 0; x < fullW; x++) {
                        const i = (y * fullW + x) * 4;
                        const r = d[i], g = d[i + 1], b = d[i + 2];
                        const diff = Math.sqrt((r - bgR) * (r - bgR) + (g - bgG) * (g - bgG) + (b - bgB) * (b - bgB));
                        let alpha = 255;
                        if (diff < 48) {
                            alpha = 0;
                        } else if (diff < 72) {
                            alpha = Math.floor(((diff - 48) / 24) * 255);
                        }
                        // Minotauro/Velnio paveikslėliuose po kėdėmis lieka
                        // mėlynos grindys – jas iškerpame pagal spalvą.
                        if ((baseName.includes('minotaur2') || baseName.includes('devil2')) &&
                            b > 55 && b > r + 30 && g > r + 18) {
                            alpha = 0;
                        }
                        d[i + 3] = Math.floor(alpha * bottomFade);
                    }
                }
                ctx.putImageData(imgData, 0, 0);
                const url = cvs.toDataURL('image/png');
                processedCache[cacheKey] = url;
                callback(url);
            } catch (e) {
                callback('/' + baseName + '.jpg?v=4');
            }
        };
        img.onerror = () => {
            if (!triedPng) {
                triedPng = true;
                img.src = '/' + baseName + '.png?v=4';
            } else if (baseName.endsWith('-back')) {
                // Jei dar nėra nugaros failo, paima priekinį
                loadCutoutImage(baseName.replace('-back', ''), callback, false);
            }
        };
        img.decoding = 'async';
        img.src = '/' + baseName + '.jpg?v=4';
    }

    const style = document.createElement('style');
    style.innerHTML = `
        #box-left, #box-right, #box-me, .player-box, .player-seat {
            background: transparent !important;
            border: none !important;
            box-shadow: none !important;
            backdrop-filter: none !important;
        }
        #box-left p, #box-right p, #leftName, #rightName, #meHeader {
            text-shadow: 0 2px 6px #000, 0 0 10px #000 !important;
            background: rgba(2, 6, 23, 0.65) !important;
            padding: 2px 10px !important;
            border-radius: 10px !important;
            display: inline-block !important;
            margin: 2px auto !important;
        }
        #box-left, #box-right {
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            min-width: 145px !important;
        }

        @keyframes heroBreathe {
            0%, 100% { transform: translateY(0px) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 1); }
            50% { transform: translateY(-6px) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1.02), 1.02); }
        }
        #leftAvatar, #rightAvatar {
            width: auto !important; height: auto !important;
            background: transparent !important; border: none !important; border-radius: 0 !important;
        }
        .seat-3d-character.seat-left { --tilt: 3deg; }
        .seat-3d-character.seat-right { --tilt: -3deg; }
        /* Visi veikėjai paveikslėliuose sėdi kėdėse pasisukę į dešinę,
           todėl kairėje sėdynėje žiūri į stalo centrą, o dešinėje
           veidrodinami per --flip (jį naudoja visos kvėpavimo/reakcijų
           animacijos) ir taip pat žiūri į centrą. */
        .seat-3d-character { --flip: 1; }
        .seat-3d-character.seat-flip { --flip: -1; }
        .player-seat { position: relative; z-index: 2 !important; }
        .center-table { position: relative; z-index: 1 !important; }
        /* Bankas aukščiau – tarp botų; mano kortos dar aukščiau, kad visa
           avataro galva (ausys+galva+kaklas) matytųsi po kortomis ir kortų
           apatinis kraštas būtų virš ausų (avataras dar nuleistas/sumažintas
           žemiau). Kortų apačia ~119px virš stalo apačios, avataro viršus
           ~110px – galva neuždengta, vardas su banku nesusiliečia. */
        .center-table { top: -71px; }
        .player-seat { top: -87px; }
        #myTableFaceDownHand { bottom: 221px !important; }
        .seat-3d-character {
            width: 145px;
            height: 155px;
            object-fit: contain;
            display: block;
            margin: -35px auto -8px auto;
            /* Botai ir kėdės ryškesni tamsiame stale (saikingai, kad
               Vego baltas kailis neperdegtų) + šiltas švytėjimas atskyrimui */
            filter: brightness(1.9) contrast(1.1) saturate(1.25)
                    drop-shadow(0 10px 16px rgba(0,0,0,0.85))
                    drop-shadow(0 0 10px rgba(251,191,36,0.18));
            animation: heroBreathe 3.2s infinite ease-in-out;
            pointer-events: none;
        }

        /* Tavo realistiškas veikėjas iš nugaros apačioje (žiūrintis į kortas):
           didelis, centre, pirmame plane už kortų – kaip vilkas makete.
           Animacija atskira, kad išlaikytų translateX(-50%) centravimą
           (heroBreathe transform jį perrašydavo ir veikėjas pasislinkdavo dešinėn). */
        @keyframes heroBreatheCenter {
            0%, 100% { transform: translateX(-50%) translateY(0px) scale(1); }
            50% { transform: translateX(-50%) translateY(-6px) scale(1.015); }
        }
        .poker-table { margin-bottom: 196px; }
        .me-back-hero-wrap {
            position: absolute;
            bottom: -190px;
            left: 50%;
            transform: translateX(-50%);
            width: min(372px, 52vw);
            height: min(300px, 42vw);
            pointer-events: none;
            z-index: 0;
            display: flex;
            align-items: flex-end;
            justify-content: center;
            animation: heroBreatheCenter 3.8s infinite ease-in-out;
        }
        .me-back-hero-wrap img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            object-position: center bottom;
            filter: drop-shadow(0 12px 24px rgba(0,0,0,0.95));
        }
        #meAvatar { display: none !important; }
        .poker-table { will-change: transform; backface-visibility: hidden; }
        .seat-3d-character, .me-back-hero-wrap img { backface-visibility: hidden; }

        @media (max-width: 768px) {
            .seat-3d-character { width: 105px; height: 112px; margin: -22px auto -4px auto; }
            .center-table { top: -48px; }
            .player-seat { top: -65px; }
            #myTableFaceDownHand { bottom: 199px !important; }
            .poker-table { margin-bottom: 138px; }
            .me-back-hero-wrap {
                width: min(230px, 64vw);
                height: min(188px, 52vw);
                bottom: -132px;
            }
        }

    `;
    document.head.appendChild(style);

    let picker = document.getElementById('avatarPicker') || document.querySelector('.avatar-options, .avatar-grid, .avatar-selector');
    if (!picker) {
        const lobby = document.getElementById('lobbyScreen');
        if (lobby) {
            const oldBtn = Array.from(lobby.querySelectorAll('button')).find(el => ['👨', '👩', '🧔', '🦊', '🦁', '👹', '🐺'].includes((el.innerText || el.textContent || '').trim()));
            if (oldBtn && oldBtn.parentElement) picker = oldBtn.parentElement;
        }
    }

    if (picker) {
        picker.innerHTML = '';
        picker.style.cssText = 'display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin-bottom:14px;';
        heroList.forEach((item, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.style.cssText = 'background:linear-gradient(145deg, #0f172a, #020617); border:2px solid ' + (item.id === (localStorage.getItem('tuk_hero') || '🐶') ? '#fbbf24' : '#334155') + '; border-radius:12px; padding:6px 2px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:3px; color:#f8fafc;';
            const imgEl = document.createElement('img');
            imgEl.style.cssText = 'width:58px; height:64px; object-fit:contain; filter:drop-shadow(0 4px 8px rgba(0,0,0,0.8));';
            loadCutoutImage(item.file, (url) => { imgEl.src = url; }, false);

            const lbl = document.createElement('span');
            lbl.style.cssText = 'font-size:10px; font-weight:bold; color:#fde68a;';
            lbl.innerText = item.name;
            btn.appendChild(imgEl);
            btn.appendChild(lbl);

            btn.addEventListener('click', () => {
                if (typeof selectedAvatar !== 'undefined') selectedAvatar = item.id;
                window.selectedAvatar = item.id;
                localStorage.setItem('tuk_hero', item.id);
picker.querySelectorAll('button').forEach(b => b.style.borderColor = '#334155');
btn.style.borderColor = '#fbbf24';
});
picker.appendChild(btn);
});
const savedHero = heroList.find(h => h.id === localStorage.getItem('tuk_hero')) || heroList.at(0);
if (typeof selectedAvatar !== 'undefined') selectedAvatar = savedHero.id;
window.selectedAvatar = savedHero.id;
}
// --- BOTŲ PASIRINKIMAS: kurie 2 veikėjai sėdės prie stalo ---
let selectedBots = ['🐂', '😈'];
// Botai visada tie patys: Minotauras ir Velnias
window.selectedBots = selectedBots;
if (picker && picker.parentElement) {
    const botBox = document.createElement('div');
    botBox.style.cssText = 'margin: 4px 0 10px 0; text-align:center;';
    const botTitle = document.createElement('div');
    botTitle.style.cssText = 'font-size:12px; color:#cbd5e1; margin-bottom:6px;';
    botTitle.innerText = '🤖 Botai prie stalo: Minotauras ir Velnias'; botBox.style.display = 'none';
    botBox.appendChild(botTitle);
    const botGrid = document.createElement('div');
    botGrid.style.cssText = 'display:grid; grid-template-columns:repeat(4, 1fr); gap:8px;';
    function paintBotButtons() {
        botGrid.querySelectorAll('button').forEach(b => {
            const pos = selectedBots.indexOf(b.dataset.heroId);
            b.style.borderColor = pos >= 0 ? '#10b981' : '#334155';
            b.style.boxShadow = pos >= 0 ? '0 0 10px rgba(16,185,129,0.7)' : 'none';
            const badge = b.querySelector('.bot-badge');
            if (badge) badge.innerText = pos >= 0 ? String(pos + 1) : '';
        });
    }
    heroList.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.heroId = item.id;
        btn.style.cssText = 'position:relative; background:linear-gradient(145deg, #0f172a, #020617); border:2px solid #334155; border-radius:12px; padding:6px 2px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:3px; color:#f8fafc;';
        const badge = document.createElement('span');
        badge.className = 'bot-badge';
        badge.style.cssText = 'position:absolute; top:3px; right:5px; font-size:11px; font-weight:900; color:#34d399;';
        btn.appendChild(badge);
        const imgEl = document.createElement('img');
        imgEl.style.cssText = 'width:58px; height:64px; object-fit:contain; filter:drop-shadow(0 4px 8px rgba(0,0,0,0.8));';
        loadCutoutImage(item.file, (url) => { imgEl.src = url; }, false);
        btn.appendChild(imgEl);
        const lbl = document.createElement('span');
        lbl.style.cssText = 'font-size:10px; font-weight:bold; color:#fde68a;';
        lbl.innerText = item.name;
        btn.appendChild(lbl);
        btn.addEventListener('click', () => {
            const pos = selectedBots.indexOf(item.id);
            if (pos >= 0) {
                if (selectedBots.length > 1) selectedBots.splice(pos, 1);
            } else if (selectedBots.length < 2) {
                selectedBots.push(item.id);
            } else {
                selectedBots.shift(); // trečias pasirinkimas pakeičia seniausią
                selectedBots.push(item.id);
            }
            window.selectedBots = selectedBots;
            localStorage.setItem('tuk_bots', JSON.stringify(selectedBots));
            paintBotButtons();
        });
        botGrid.appendChild(btn);
    });
    botBox.appendChild(botGrid);
    picker.parentElement.insertBefore(botBox, picker.nextSibling);
    paintBotButtons();
    // --- BOTŲ SUNKUMAS: Lengvas / Vidutinis / Sunkus ---
    let selectedBotDifficulty = localStorage.getItem('tuk_bot_difficulty');
    if (!['lengvas', 'vidutinis', 'sunkus'].includes(selectedBotDifficulty)) selectedBotDifficulty = 'vidutinis';
    window.selectedBotDifficulty = selectedBotDifficulty;
    const diffBox = document.createElement('div');
    diffBox.style.cssText = 'margin: 4px 0 10px 0; text-align:center;';
    const diffTitle = document.createElement('div');
    diffTitle.style.cssText = 'font-size:12px; color:#cbd5e1; margin-bottom:6px;';
    diffTitle.innerText = '🎚️ Botų sunkumas:';
    diffBox.appendChild(diffTitle);
    const diffRow = document.createElement('div');
    diffRow.style.cssText = 'display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;';
    const diffOptions = [
        { id: 'lengvas', label: '😊 Lengvas', desc: 'botai klysta' },
        { id: 'vidutinis', label: '🙂 Vidutinis', desc: 'įprastas žaidimas' },
        { id: 'sunkus', label: '🔥 Sunkus', desc: 'skaičiuoja kortas!' }
    ];
    function paintDiffButtons() {
        diffRow.querySelectorAll('button').forEach(b => {
            const active = b.dataset.diffId === selectedBotDifficulty;
            b.style.borderColor = active ? '#f59e0b' : '#334155';
            b.style.boxShadow = active ? '0 0 10px rgba(245,158,11,0.7)' : 'none';
        });
    }
    diffOptions.forEach(opt => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.diffId = opt.id;
        btn.style.cssText = 'background:linear-gradient(145deg, #0f172a, #020617); border:2px solid #334155; border-radius:12px; padding:8px 2px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:2px; color:#f8fafc;';
        const lbl = document.createElement('span');
        lbl.style.cssText = 'font-size:12px; font-weight:bold; color:#fde68a;';
        lbl.innerText = opt.label;
        const desc = document.createElement('span');
        desc.style.cssText = 'font-size:9px; color:#94a3b8;';
        desc.innerText = opt.desc;
        btn.appendChild(lbl);
        btn.appendChild(desc);
        btn.addEventListener('click', () => {
            selectedBotDifficulty = opt.id;
            window.selectedBotDifficulty = opt.id;
            localStorage.setItem('tuk_bot_difficulty', opt.id);
            paintDiffButtons();
        });
        diffRow.appendChild(btn);
    });
    diffBox.appendChild(diffRow);
    picker.parentElement.insertBefore(diffBox, botBox.nextSibling);
    paintDiffButtons();
}
const origEmit = socket.emit.bind(socket);
socket.emit = function(event, payload, ...rest) {
if ((event === 'createRoom' || event === 'joinRoom') && payload && typeof payload === 'object') {
payload.avatar = window.selectedAvatar || selectedAvatar || '🐶';
if (event === 'createRoom') {
payload.botAvatars = (window.selectedBots || selectedBots).slice(0, 2);
payload.botDifficulty = window.selectedBotDifficulty || 'vidutinis';
}
}
return origEmit(event, payload, ...rest);
};
function renderSeatHero(elId, rawCode, fallbackIdx) {
const el = document.getElementById(elId);
if (!el) return;
const heroObj = heroMap[rawCode] || heroList[fallbackIdx % heroList.length];
const existingImg = el.querySelector('img.seat-3d-character');
if (!existingImg || el.dataset.heroFile !== heroObj.file) {
el.dataset.heroFile = heroObj.file;
const img = document.createElement('img');
img.decoding = 'async';
const seatSide = elId === 'leftAvatar' ? 'left' : 'right';
const needsFlip = (heroObj.facing === 'right' && seatSide === 'right') || (heroObj.facing === 'left' && seatSide === 'left');
img.className = 'seat-3d-character seat-' + seatSide + (needsFlip ? ' seat-flip' : '');
loadCutoutImage(heroObj.file, (url) => { img.src = url; }, false);
el.innerHTML = '';
el.appendChild(img);
}
}
// Atvaizduoja tavo tikrovišką veikėją iš nugaros stalo apačioje (nukirpdamas apatinę kėdę)
let myBackEl = null;
function renderMyBackHero(rawCode) {
const tbl = document.querySelector('.poker-table');
if (!tbl) return;
if (!myBackEl) {
myBackEl = document.createElement('div');
myBackEl.className = 'me-back-hero-wrap';
myBackEl.id = 'myBackHeroVisual';
const img = document.createElement('img');
myBackEl.appendChild(img);
tbl.appendChild(myBackEl);
}
const heroObj = heroMap[rawCode] || heroList.at(0);
if (myBackEl.dataset.heroId !== heroObj.id) {
myBackEl.dataset.heroId = heroObj.id;
const img = myBackEl.querySelector('img');
loadCutoutImage(heroObj.file + '-back', (url) => { img.src = url; }, 0.80);
}
}
function syncAllHeroes() {
if (typeof lastState === 'undefined' || !lastState || !lastState.seats) return;
const myIdx = lastState.mySeatIndex;
const leftIdx = (myIdx + 1) % 3;
const rightIdx = (myIdx + 2) % 3;
if (lastState.seats[myIdx]) renderMyBackHero(lastState.seats[myIdx].avatar);
if (lastState.seats[leftIdx]) renderSeatHero('leftAvatar', lastState.seats[leftIdx].avatar, 2);
if (lastState.seats[rightIdx]) renderSeatHero('rightAvatar', lastState.seats[rightIdx].avatar, 4);
}
setInterval(syncAllHeroes, 150);
socket.on('gameState', (state) => {
setTimeout(syncAllHeroes, 15);
});
})();
// --- 3D STALO PERSPEKTYVA, KARALIŠKOS POROS, STATINĖS UGNIS IR KORTŲ DALINIMAS PO VIENĄ ---
(function initRoyal3DAndDeal() {
    const style = document.createElement('style');
    style.innerHTML = `
        /* 1. 3D stalo perspektyva */
        .table-3d-wrap {
            perspective: 1150px !important;
        }
        .poker-table.mode-3d {
            transform: rotateX(15deg) scale(0.97) !important;
            transform-style: preserve-3d !important;
            box-shadow: 0 34px 65px rgba(0, 0, 0, 0.95), 0 14px 0 #1c0a00, 0 0 0 3px #d97706 !important;
            transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1) !important;
        }
        .poker-table.mode-3d .player-box,
        .poker-table.mode-3d .player-seat {
            transform: translateZ(18px) rotateX(-10deg) !important;
        }
        @media (max-width: 768px) {
            .poker-table.mode-3d {
                transform: rotateX(11deg) scale(0.98) !important;
            }
        }

        /* 2. Karališkos poros (Q+K) efektas */
        @keyframes royalMarriageBurst {
            0% { transform: translate(-50%, -50%) scale(0.3) rotate(-10deg); opacity: 0; }
            22% { transform: translate(-50%, -50%) scale(1.12) rotate(2deg); opacity: 1; }
            80% { transform: translate(-50%, -52%) scale(1) rotate(0deg); opacity: 1; }
            100% { transform: translate(-50%, -68%) scale(0.85); opacity: 0; }
        }
        .royal-marriage-banner {
            position: fixed;
            top: 44%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: radial-gradient(circle at center, #78350f 0%, #1c1917 90%);
            border: 3px solid #fbbf24;
            border-radius: 22px;
            padding: 16px 28px;
            text-align: center;
            color: #fef08a;
            z-index: 10020;
            pointer-events: none;
            box-shadow: 0 0 55px rgba(251, 191, 36, 0.95), inset 0 0 20px rgba(251, 191, 36, 0.4);
            animation: royalMarriageBurst 2.6s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        /* 3. Statinės ugnies ir grandinių aura */
        @keyframes barrelFirePulse {
            0%, 100% { box-shadow: 0 0 18px #f97316, inset 0 0 12px rgba(239, 68, 68, 0.5); border-color: #fbbf24; }
            50% { box-shadow: 0 0 34px #ef4444, 0 0 14px #fde047, inset 0 0 20px rgba(249, 115, 22, 0.75); border-color: #ef4444; }
        }
        .on-barrel {
            animation: barrelFirePulse 1.4s infinite ease-in-out !important;
            border-width: 2.5px !important;
            border-style: dashed !important;
        }

        /* 4. Skrendanti dalinama korta (po vieną) */
        @keyframes dealFlyCard {
            0% { transform: translate(-50%, -50%) scale(0.4) rotate(0deg); opacity: 1; }
            100% { transform: translate(var(--dx), var(--dy)) scale(0.75) rotate(var(--rot)); opacity: 0; }
        }
        .dealing-fly-card {
            position: absolute;
            top: 14%;
            left: 50%;
            width: 38px;
            height: 54px;
            border-radius: 6px;
            background: linear-gradient(135deg, #1e293b 0%, #7f1d1d 50%, #0f172a 100%);
            border: 2px solid #fbbf24;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.85);
            pointer-events: none;
            z-index: 85;
            animation: dealFlyCard 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
    `;
    document.head.appendChild(style);

    // 1. 3D vaizdo įjungimas ir mygtukas
    let is3D = (localStorage.getItem('tuk_3d_mode') !== '0'); // pagal nutylėjimą 3D įjungtas
    function sync3DTable() {
        const tbl = document.querySelector('.poker-table');
        if (tbl) {
            if (tbl.parentElement) tbl.parentElement.classList.add('table-3d-wrap');
            tbl.classList.toggle('mode-3d', is3D);
        }
    }
    sync3DTable();
    setInterval(sync3DTable, 800);

    const roomBanner = document.querySelector('.room-banner');
    if (roomBanner) {
        const btn3D = document.createElement('button');
        btn3D.type = 'button';
        btn3D.innerText = is3D ? '📐 3D: ĮJUNGTA' : '📐 3D Vaizdas';
        btn3D.style.cssText = 'padding:4px 10px; font-size:12px; border-radius:12px; background:#1e293b; color:#fde68a; border:1px solid #fbbf24; margin-left:8px; vertical-align:middle; cursor:pointer;';
        btn3D.addEventListener('click', () => {
            is3D = !is3D;
            localStorage.setItem('tuk_3d_mode', is3D ? '1' : '0');
            sync3DTable();
            btn3D.innerText = is3D ? '📐 3D: ĮJUNGTA' : '📐 3D Vaizdas';
        });
        roomBanner.appendChild(btn3D);
    }

    // Garsas: kortos šnarėjimas dalinant
    function playCardSwishSound() {
        if (localStorage.getItem('tuk_mute') === '1') return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(420, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.09, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + 0.085);
            osc.start();
            osc.stop(ctx.currentTime + 0.09);
        } catch (e) {}
    }

    // 4. Tikroviškas 24 kortų išdalinimas po vieną
    function animateCardDealing() {
        const tbl = document.querySelector('.poker-table');
        if (!tbl) return;

        // Kryptys: kairys žaidėjas, dešinys žaidėjas, aš (apačia), bankas (centras)
        const targets = [
            { dx: '-220px', dy: '30px', rot: '-25deg' },
            { dx: '220px', dy: '30px', rot: '25deg' },
            { dx: '0px', dy: '210px', rot: '8deg' },
            { dx: '0px', dy: '95px', rot: '-12deg' }
        ];

        for (let i = 0; i < 16; i++) {
            setTimeout(() => {
                const t = targets[i % 4];
                const c = document.createElement('div');
                c.className = 'dealing-fly-card';
                c.style.setProperty('--dx', t.dx);
                c.style.setProperty('--dy', t.dy);
                c.style.setProperty('--rot', t.rot);
                tbl.appendChild(c);
                if (i % 2 === 0) playCardSwishSound();
                setTimeout(() => c.remove(), 450);
            }, i * 65);
        }
    }

    let lastDealtPhase = '';
    let lastMarriageText = '';

    socket.on('gameState', (state) => {
        if (!state) return;

        // Paleidžiame kortų dalinimą po vieną naujos partijos pradžioje
        if (state.phase === 'BIDDING' && lastDealtPhase !== 'BIDDING' && state.currentBid === 100) {
            animateCardDealing();
        }
        lastDealtPhase = state.phase;

        // 2. Karališkos poros (Q+K) žaibas ir karūna
        if (state.statusText && state.statusText !== lastMarriageText) {
            lastMarriageText = state.statusText;
            if (state.statusText.includes('porą') || state.statusText.includes('PORA') || state.statusText.includes('koziriu')) {
                const nums = state.statusText.match(/\+(40|60|80|100)/);
                if (nums) {
                    const oldM = document.querySelector('.royal-marriage-banner');
                    if (oldM) oldM.remove();

                    const banner = document.createElement('div');
                    banner.className = 'royal-marriage-banner';
                    const suit = state.trumpSuit || '';
                    const suitNames = { '♣': 'KRYŽIAI', '♠': 'VYNAI', '♥': 'ŠIRDYS', '♦': 'BŪGNAI' };
                    const suitRed = (suit === '♥' || suit === '♦');
                    const suitColor = suitRed ? '#f87171' : '#fbbf24';
                    banner.innerHTML = '<div style="font-size:64px; line-height:1; color:' + suitColor + '; filter:drop-shadow(0 0 14px ' + suitColor + ');">' + suit + '</div>' +
                        '<div style="font-size:15px; letter-spacing:3px; font-weight:bold; color:#fde68a; margin-top:4px;">👑 KARALIŠKA PORA!</div>' +
                        '<div style="font-size:34px; font-weight:900; color:' + suitColor + '; margin-top:2px; letter-spacing:1px;">KOZIRIS: ' + (suitNames[suit] || suit) + '</div>' +
                        '<div style="font-size:22px; font-weight:900; color:#fef08a; margin-top:2px;">+' + nums[1] + ' TŠK.</div>';
                    document.body.appendChild(banner);
                    setTimeout(() => banner.remove(), 2650);
                }
            }
        }
    });
})();
// PABAIGA










// --- BOTŲ FRAZĖS IR REAKCIJOS ---
(function initBotSpeech() {
    const PHRASES = {
        '🐶': { // Vego
            greet: ['Au au! Labas, lošiam!', 'Uodega vizga – pradėkim!', 'Au! Kortos kvepia pergale!', 'Labas labas! Aš pasiruošęs!'],
            bid: ['Au, keliu!', 'Dar truputį! Au!', 'Užkvėpiau geras kortas!', 'Keliu – uodega sako taip!'],
            high: ['Au au au! Dideli statymai!', 'Oho, čia jau rimta!', 'Uodega vizga iš jaudulio!', 'Au! Einu iki galo!'],
            pass: ['Au... pasuoju.', 'Šįkart pauostysiu iš šono.', 'Ne, ne, per rizikinga. Au.', 'Pasas – taupau jėgas.'],
            bank: ['Au! Bankas mano!', 'Užkvėpiau lobį!', 'Nešu banką kaip kaulą!', 'Au au, kas čia paslėpta?'],
            pair: ['Pora! Au au!', 'Karalius ir karalienė!', 'Uodega vizga – pora!', 'Koziris mano!'],
            trick: ['Au! Kirtis mano!', 'Pagavau!', 'Nešu taškus namo!', 'Au au, skanu!'],
            win: ['Laimėjau partiją! Au au!', 'Uodega vizga iš laimės!', 'Geras lošimas!', 'Pergalė kvepia skaniai!'],
            lose: ['Au... sudegiau.', 'Uodega nuleista...', 'Kitą kartą pagausiu!', 'Oi, per daug norėjau.'],
            rival: ['Au, gerai loši!', 'Šįkart tavo, bet aš grįšiu!', 'Užkvėpiau revanšą!', 'Sveikinu... au.'],
            tease: ['Au au, sudegė!', 'Kas čia dūmai?', 'Uodega vizga – juokinga!', 'Oi oi, karšta!'],
            plus: ['Ačiū! Au au!', '+60 – skanu!', 'Tu geras draugas!', 'Uodega vizga – ačiū!']
        },
        '👹': { // Ogis
            greet: ['He he... sėsk, mirtingasis.', 'Ragais sveikinu prie stalo.', 'Žaidimas prasideda... mano žaidimas.', 'He he, pasiruošk pralaimėti.'],
            bid: ['He he, keliu.', 'Dar dešimt į ugnį!', 'Bijai? Keliu!', 'Mano ragai sako: daugiau!'],
            high: ['Ugnis kyla! Dideli statymai!', 'He he he! Čia mano teritorija!', 'Kas drįs prieš mane?', 'Statymas kaip iš pragaro!'],
            pass: ['Hmm... pasas. Šįkart.', 'Gerai, gyvenk dar truputį.', 'Pasuoju, bet stebiu tave.', 'Mano ugnis palauks.'],
            bank: ['Bankas mano, he he!', 'Lobis keliauja pas velnią!', 'Pažiūrėkim, ką paslėpė likimas...', 'He he, bankas dega mano rankose!'],
            pair: ['Pora! Koziris mano!', 'Karališkoji pora pragare!', 'He he, dabar aš valdau!', 'Pora – ir ugnis kyla!'],
            trick: ['Kirtis mano, he he!', 'Taškai dega mano kišenėje!', 'Dar vienas žingsnis į pergalę!', 'He he, per lengva!'],
            win: ['Pergalė! Kaip ir žadėjau.', 'He he he! Stalas mano!', 'Ragais į dangų – laimėjau!', 'Niekas neprilygsta Ogiui!'],
            lose: ['Ką?! Sudegiau?!', 'Mano ugnis... užgeso.', 'Tai buvo tik apšilimas!', 'He... kitą kartą atkeršysiu.'],
            rival: ['Hmm, šįkart tavo.', 'Džiaukis, kol gali...', 'Revanšas bus karštas!', 'Gerai lošei. Per gerai.'],
            tease: ['Sudegei! He he he!', 'Dūmai, dūmai! Gražu!', 'Kas čia kepa? Tu!', 'He he, ugnis tave pagavo!'],
            plus: ['+60? He he, ačiū...', 'Dovana velniui? Priimu!', 'Geras ėjimas, drauge.', 'Taškai patys ateina pas mane!']
        },
        '🐺': { // Vilkas
            greet: ['Sveikas. Medžioklė prasideda.', 'Tyliai sėdu prie stalo.', 'Geras vakaras. Lošiam.', 'Akys atviros, kortos rankose.'],
            bid: ['Keliu. Ramiai.', 'Dar dešimt.', 'Pėdsakai veda aukštyn.', 'Statymas kyla kaip mėnulis.'],
            high: ['Didelis statymas. Esu pasiruošęs.', 'Dabar medžioklė rimta.', 'Kaukiu į mėnulį – keliu!', 'Rizika verta grobio.'],
            pass: ['Pasas. Laukiu geresnės progos.', 'Vilkas moka laukti.', 'Šįkart atsitraukiu.', 'Tyla irgi strategija.'],
            bank: ['Bankas mano.', 'Grobis pagautas.', 'Pažiūrėsiu, kas viduje.', 'Tyliai pasiimu banką.'],
            pair: ['Pora. Koziris mano.', 'Karalius ir karalienė su manim.', 'Dabar stalas mano teritorija.', 'Pora paskelbta.'],
            trick: ['Kirtis mano.', 'Grobis paimtas.', 'Tiksliai.', 'Taškai keliauja pas vilką.'],
            win: ['Partija mano.', 'Medžioklė sėkminga.', 'Ramiai, bet užtikrintai.', 'Pergalė vilkui.'],
            lose: ['Sudegiau. Klaida mano.', 'Miškas šįkart tylus...', 'Kitą kartą būsiu atsargesnis.', 'Pralaimėjau, bet nepasiduodu.'],
            rival: ['Gerai lošei. Pripažįstu.', 'Šįkart grobis tavo.', 'Revanšas bus.', 'Pagarba varžovui.'],
            tease: ['Sudegė. Medžiotojas suklydo.', 'Dūmai miške...', 'Per aukštai šoko.', 'Tyla po klaidos.'],
            plus: ['Ačiū. +60 priimu.', 'Geras gestas.', 'Taškai pravers medžioklei.', 'Pagarba už pliusą.']
        },
        '🛡️': { // Riteris
            greet: ['Sveikinu, garbusis varžove!', 'Tegul laimi kilniausias!', 'Riteris pasiruošęs mūšiui!', 'Su skydu ir kortomis – pirmyn!'],
            bid: ['Keliu statymą, garbingai!', 'Dar dešimt už karalystę!', 'Mano kardas sako: keliu!', 'Į priekį, be baimės!'],
            high: ['Didelis statymas – kaip mūšis!', 'Už garbę ir pergalę!', 'Kas drįs stoti prieš riterį?', 'Šaukimas vertas legendos!'],
            pass: ['Pasuoju, bet garbė išlieka.', 'Atsitraukiu taktiškai.', 'Šį mūšį praleidžiu.', 'Riteris moka laukti.'],
            bank: ['Bankas užkariautas!', 'Lobis priklauso riteriui!', 'Atverčiu banką su garbe!', 'Pergalės grobis mano!'],
            pair: ['Karališkoji pora!', 'Karalius ir karalienė su manim!', 'Koziris – mano vėliava!', 'Pora paskelbta garbingai!'],
            trick: ['Kirtis mano, garbingai!', 'Kardas kirto tiksliai!', 'Taškai už karalystę!', 'Dar vienas žingsnis į šlovę!'],
            win: ['Pergalė! Šlovė riteriui!', 'Mūšis laimėtas garbingai!', 'Karalystė didžiuojasi!', 'Ačiū už gerą kovą!'],
            lose: ['Sudegiau... bet garbė liko.', 'Kritau mūšyje, kelsiuos vėl.', 'Per drąsiai ėjau.', 'Kitą kartą – atsargiau.'],
            rival: ['Sveikinu, garbusis nugalėtojau!', 'Gerai kovojai. Pagarba!', 'Šįkart vėliava tavo.', 'Revanšas bus garbingas!'],
            tease: ['Sudegė! Net riteriui juokinga.', 'Ugnis pagavo varžovą!', 'Per aukštai pakėlė kardą!', 'Dūmai virš mūšio lauko!'],
            plus: ['Dėkoju už +60!', 'Kilnus gestas, drauge!', 'Taškai priimti su garbe.', 'Karalystė tau dėkinga!']
        },
        '🦊': { // Lapė
            greet: ['Labas, gudručiai...', 'Hmm, kas čia silpniausias?', 'Lapė jau planuoja.', 'Sveiki! Bus įdomu.'],
            bid: ['Keliu... gal blefuoju?', 'Dar dešimt, jei drąsu.', 'Hmm, keliu su šypsena.', 'Spėk, ką turiu rankoje.'],
            high: ['Oho, dideli statymai! Man patinka.', 'Rizika – mano draugė.', 'Kas ką apgaus?', 'Keliu aukštai, gudriai.'],
            pass: ['Pasas. Lapė moka laukti.', 'Šįkart žiūriu iš šono.', 'Ne, ačiū. Per akivaizdu.', 'Taupau gudrybes vėliau.'],
            bank: ['Bankas mano, he he.', 'Lobis atiteko gudriausiai.', 'Pažiūrėkim, kas viduje...', 'Viskas pagal planą.'],
            pair: ['Pora! Ar tikėjotės?', 'Karalienė ir karalius – mano!', 'Koziris lapės rankose!', 'Gudrybė pavyko!'],
            trick: ['Kirtis mano. Žinoma.', 'Taškai patys atėjo.', 'Ar pastebėjot, kaip tai padariau?', 'Lapė vėl gudresnė.'],
            win: ['Pergalė! Gudrumas laimi.', 'Viskas buvo suplanuota.', 'Ačiū už žaidimą, mielieji.', 'Lapė vėl viršuje!'],
            lose: ['Oi... sudegiau.', 'Planas nepavyko. Šįkart.', 'Gudrybė atsisuko prieš mane.', 'Kitą kartą būsiu gudresnė.'],
            rival: ['Gerai, šįkart tavo.', 'Hmm, nustebinai mane.', 'Revanše būsiu gudresnė.', 'Sveikinu... kol kas.'],
            tease: ['Sudegė! Kaip miela.', 'Kas čia dūmai? He he.', 'Per gudrus norėjo būti.', 'Lapė juokiasi tyliai.'],
            plus: ['+60? Kaip malonu!', 'Ačiū, brangusis.', 'Taškai lapės kišenėje.', 'Geras gestas, įvertinau.']
        },
        '🐻': { // Lokys
            greet: ['Hmm. Sėdu. Lošiam.', 'Lokys atėjo. Saugokitės.', 'Gerai, pradėkim. Greitai.', 'Ką, vėl kortos? Gerai.'],
            bid: ['Keliu. Ir viskas.', 'Dar dešimt. Nebijau.', 'Hmm, keliu.', 'Statymas aukštyn, kaip aš.'],
            high: ['Dideli statymai? Gerai, man patinka!', 'Kas prieš lokį? Niekas!', 'Keliu aukštai ir garsiai!', 'Jėga čia sprendžia!'],
            pass: ['Pasas. Tingiu ginčytis.', 'Hmm, ne. Palauksiu.', 'Šįkart miegu.', 'Pasuoju, bet nemiegok tu.'],
            bank: ['Bankas mano!', 'Duokit čia tą lobį!', 'Hmm, kas viduje?', 'Lokys pasiima banką.'],
            pair: ['Pora! Koziris mano!', 'Karalius su karaliene pas lokį!', 'Dabar aš čia šeimininkas!', 'Pora! Girdėjot?'],
            trick: ['Kirtis mano!', 'Taškai pas lokį!', 'Hmm, lengva.', 'Dar vienas kirtis į urvą!'],
            win: ['Laimėjau! Lokys stipriausias!', 'Partija mano, ir taškas.', 'Gerai palošėm. Aš geriau.', 'Pergalė į urvą!'],
            lose: ['Sudegiau?! Hmm...', 'Lokys piktas. Labai.', 'Per daug norėjau.', 'Kitą kartą – atsargiau. Gal.'],
            rival: ['Hmm, laimėjai. Gerai.', 'Šįkart tavo, bet grįšiu.', 'Lokys nepamiršta.', 'Sveikinu. Trumpai.'],
            tease: ['Sudegė! Ha!', 'Dūmai! Lokys juokiasi!', 'Kas čia kepa? Tu!', 'Per aukštai lipo.'],
            plus: ['+60? Gerai, ačiū.', 'Taškai lokiui pravers.', 'Hmm, malonu.', 'Priimu. Nesiginčiju.']
        },
        '🐍': { // Gyvatė
            greet: ['Sssveikas... lošiam?', 'Gyvatė jau čia, sss.', 'Tyliai sėdu prie stalo...', 'Ar pasiruošęs, sss?'],
            bid: ['Keliu, sss...', 'Dar dešimt, tyliai.', 'Sss... statymas kyla.', 'Spėk, ką slepia gyvatė.'],
            high: ['Dideli sssstatymai!', 'Rizika šildo kraują, sss.', 'Kas drįs prieš gyvatę?', 'Keliu aukštai, sss!'],
            pass: ['Passsas. Laukiu.', 'Gyvatė moka laukti, sss.', 'Šįkart tyliai atsitraukiu.', 'Ne dabar, sss.'],
            bank: ['Bankasss mano!', 'Lobis gyvatės lizde.', 'Pažiūrėkim, kas viduje, sss...', 'Tyliai pasiimu banką.'],
            pair: ['Pora, sss! Koziris mano!', 'Karalius ir karalienė su gyvate!', 'Dabar aš valdau stalą, sss.', 'Pora paskelbta!'],
            trick: ['Kirtisss mano!', 'Taškai slenka pas mane.', 'Tikslus kirtis, sss.', 'Dar vienas grobis!'],
            win: ['Pergalė, sss!', 'Gyvatė laimėjo partiją!', 'Tyliai, bet užtikrintai.', 'Sss... kaip saldu!'],
            lose: ['Sudegiau, sss...', 'Ugnis gyvatei nepatinka.', 'Kitą kartą būsiu atsargesnė.', 'Oi, per aukštai šliaužiau.'],
            rival: ['Šįkart tavo, sss.', 'Gerai lošei... pripažįstu.', 'Revanšas bus tylus.', 'Sveikinu, bet stebiu tave.'],
            tease: ['Sudegė, sss he he!', 'Dūmai, dūmai...', 'Kas čia kepa? Sss!', 'Per aukštai lipo.'],
            plus: ['Ačiū, sss! +60!', 'Taškai gyvatei pravers.', 'Malonus gestas, sss.', 'Priimu su šypsena.']
        },
        '🦍': { // Gorila
            greet: ['Labas! Gorila čia!', 'Sėdu. Lošiam. Smagu!', 'Kas nori pralaimėti? Ha!', 'Gorila pasiruošusi!'],
            bid: ['Keliu! Stipriai!', 'Dar dešimt! Lengva!', 'Gorila stato!', 'Aukštyn, aukštyn!'],
            high: ['Dideli statymai! Gorila džiaugiasi!', 'Kas prieš gorilą? Niekas!', 'Keliu aukštai! Ūūū!', 'Jėga! Statymas!'],
            pass: ['Pasas. Gorila laukia.', 'Hmm, ne. Palauksiu.', 'Šįkart ilsisiuosi.', 'Pasuoju, bet žiūriu.'],
            bank: ['Bankas mano! Ūūū!', 'Lobis gorilai!', 'Kas viduje? Pažiūrim!', 'Didelės rankos, didelis bankas!'],
            pair: ['Pora! Koziris mano!', 'Karalius ir karalienė pas gorilą!', 'Dabar aš šeimininkas!', 'Pora! Girdėjot visi?'],
            trick: ['Kirtis mano! Ha!', 'Taškai gorilai!', 'Stipri korta, stiprus kirtis!', 'Dar vienas!'],
            win: ['Laimėjau! Gorila čempionė!', 'Partija mano! Ūūū!', 'Pergalė! Krūtinę mušu!', 'Geras žaidimas, aš geriausias!'],
            lose: ['Sudegiau... oi.', 'Gorila liūdna.', 'Per daug norėjau.', 'Kitą kartą atsargiau. Pažadu.'],
            rival: ['Laimėjai. Gerai lošei.', 'Šįkart tavo. Revanšas bus!', 'Gorila sveikina. Trumpai.', 'Hmm, stiprus varžovas.'],
            tease: ['Sudegė! Ha ha ha!', 'Dūmai! Gorila juokiasi!', 'Kas kepa? Tu!', 'Per aukštai lipo, ha!'],
            plus: ['+60! Ačiū, drauge!', 'Taškai gorilai! Smagu!', 'Geras gestas!', 'Priimu ir šypsausi!']
        }
    };
    const MOODS = {
        greet: 'happy', bid: 'think', high: 'laugh', pass: 'sad',
        bank: 'happy', pair: 'laugh', trick: 'happy', win: 'laugh',
        lose: 'angry', rival: 'angry', tease: 'laugh', plus: 'happy'
    };

    const speechStyle = document.createElement('style');
    speechStyle.innerHTML = `
        #box-left, #box-right { position: relative !important; }
        .bot-speech-bubble {
            position: absolute;
            bottom: calc(100% - 30px);
            left: 50%;
            transform: translateX(-50%);
            width: max-content;
            max-width: 196px;
            background: linear-gradient(160deg, rgba(30,41,59,0.97), rgba(2,6,23,0.97));
            color: #fef3c7;
            border: 2px solid #fbbf24;
            border-radius: 14px;
            padding: 7px 11px;
            font-size: 13px;
            font-weight: 700;
            line-height: 1.25;
            text-align: center;
            z-index: 60;
            pointer-events: none;
            box-shadow: 0 10px 24px rgba(0,0,0,0.85), 0 0 14px rgba(251,191,36,0.35);
            animation: botBubblePop 0.28s cubic-bezier(0.22,1,0.36,1) forwards;
            transition: opacity 0.3s ease;
        }
        #box-left .bot-speech-bubble { left: 30%; }
        #box-right .bot-speech-bubble { left: 70%; }
        .bot-speech-bubble::after {
            content: "";
            position: absolute;
            bottom: -9px;
            left: 50%;
            transform: translateX(-50%);
            border-left: 8px solid transparent;
            border-right: 8px solid transparent;
            border-top: 9px solid #fbbf24;
        }
        .bot-speech-bubble.bot-bubble-hide { opacity: 0; }
        @keyframes botBubblePop {
            0% { transform: translateX(-50%) translateY(8px) scale(0.7); opacity: 0; }
            70% { transform: translateX(-50%) translateY(-2px) scale(1.06); opacity: 1; }
            100% { transform: translateX(-50%) translateY(0) scale(1); opacity: 1; }
        }
        @keyframes botReactHappy {
            0%, 100% { transform: translateY(0) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 1); }
            35% { transform: translateY(-15px) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1.07), 1.07); }
            65% { transform: translateY(-4px) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1.03), 1.03); }
        }
        @keyframes botReactLaugh {
            0%, 100% { transform: translateY(0) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 1); }
            20% { transform: translateY(-7px) rotate(calc(var(--tilt, 0deg) - 5deg)) scale(calc(var(--flip, 1) * 1.05), 1.05); }
            45% { transform: translateY(-2px) rotate(calc(var(--tilt, 0deg) + 5deg)) scale(calc(var(--flip, 1) * 1.05), 1.05); }
            70% { transform: translateY(-8px) rotate(calc(var(--tilt, 0deg) - 4deg)) scale(calc(var(--flip, 1) * 1.04), 1.04); }
        }
        @keyframes botReactAngry {
            0%, 100% { transform: translateX(0) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 1); }
            20% { transform: translateX(-6px) rotate(calc(var(--tilt, 0deg) - 3deg)) scale(calc(var(--flip, 1) * 1.03), 1.03); }
            45% { transform: translateX(6px) rotate(calc(var(--tilt, 0deg) + 3deg)) scale(calc(var(--flip, 1) * 1.03), 1.03); }
            70% { transform: translateX(-4px) rotate(calc(var(--tilt, 0deg) - 2deg)) scale(calc(var(--flip, 1) * 1.02), 1.02); }
        }
        @keyframes botReactThink {
            0%, 100% { transform: translateY(0) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 1); }
            50% { transform: translateY(-3px) rotate(calc(var(--tilt, 0deg) + 7deg)) scale(calc(var(--flip, 1) * 1.02), 1.02); }
        }
        @keyframes botReactSad {
            0%, 100% { transform: translateY(0) rotate(var(--tilt, 0deg)) scale(calc(var(--flip, 1) * 1), 1); }
            50% { transform: translateY(7px) rotate(calc(var(--tilt, 0deg) - 4deg)) scale(calc(var(--flip, 1) * 0.96), 0.96); }
        }
        .seat-3d-character.bot-react-happy { animation: botReactHappy 0.85s ease-in-out 2 !important; }
        .seat-3d-character.bot-react-laugh { animation: botReactLaugh 0.6s ease-in-out 2 !important; }
        .seat-3d-character.bot-react-angry { animation: botReactAngry 0.45s ease-in-out 2 !important; }
        .seat-3d-character.bot-react-think { animation: botReactThink 0.9s ease-in-out 2 !important; }
        .seat-3d-character.bot-react-sad { animation: botReactSad 1.1s ease-in-out 1 !important; }
        @media (max-width: 768px) {
            .bot-speech-bubble {
                max-width: 112px;
                font-size: 11.5px;
                padding: 6px 8px;
                bottom: calc(100% - 18px);
            }
        }
    `;
    document.head.appendChild(speechStyle);

    const COOLDOWN_MS = 7000;      // įprastoms frazėms – ne dažniau kaip kas ~7 s vienam botui
    const BIG_MIN_GAP_MS = 2600;   // dideli įvykiai gali pertraukti, bet ne dažniau kaip kas ~2,6 s
    PHRASES['🐂'] = PHRASES['🦍']; // Minotauras kalba kaip Gorila
    PHRASES['😈'] = PHRASES['👹']; // Velnias kalba kaip Ogis
    const BUBBLE_MS = 3200;
    const lastSpeakAt = {};        // seatIndex -> timestamp
    const lastPhrase = {};         // seatIndex|category -> phrase
    const hideTimers = {};

    function pickPhrase(avatar, category, seatIdx) {
        const byChar = PHRASES[avatar];
        if (!byChar || !byChar[category] || !byChar[category].length) return null;
        const list = byChar[category];
        let phrase = list[Math.floor(Math.random() * list.length)];
        const key = seatIdx + '|' + category;
        if (list.length > 1 && phrase === lastPhrase[key]) {
            phrase = list[(list.indexOf(phrase) + 1) % list.length];
        }
        lastPhrase[key] = phrase;
        return phrase;
    }

    function sideOf(state, seatIdx) {
        const myIdx = state.mySeatIndex;
        if (seatIdx === (myIdx + 1) % 3) return 'left';
        if (seatIdx === (myIdx + 2) % 3) return 'right';
        return null;
    }

    function showBubble(state, seatIdx, category) {
        const seat = state.seats[seatIdx];
        const side = sideOf(state, seatIdx);
        if (!seat || !side) return;
        const box = document.getElementById(side === 'left' ? 'box-left' : 'box-right');
        if (!box) return;
        const phrase = pickPhrase(seat.avatar, category, seatIdx);
        if (!phrase) return;
        lastSpeakAt[seatIdx] = Date.now();
        const old = box.querySelector('.bot-speech-bubble');
        if (old) old.remove();
        const bubble = document.createElement('div');
        bubble.className = 'bot-speech-bubble';
        bubble.textContent = phrase;
        box.appendChild(bubble);
        clearTimeout(hideTimers[seatIdx]);
        hideTimers[seatIdx] = setTimeout(() => {
            bubble.classList.add('bot-bubble-hide');
            setTimeout(() => bubble.remove(), 320);
        }, BUBBLE_MS);
        // Reakcijos animacija ant veikėjo paveikslėlio
        const avatarEl = document.getElementById(side === 'left' ? 'leftAvatar' : 'rightAvatar');
        const img = avatarEl ? avatarEl.querySelector('img.seat-3d-character') : null;
        if (img) {
            const mood = MOODS[category] || 'happy';
            const cls = 'bot-react-' + mood;
            img.classList.remove('bot-react-happy', 'bot-react-laugh', 'bot-react-angry', 'bot-react-think', 'bot-react-sad');
            void img.offsetWidth;
            img.classList.add(cls);
            setTimeout(() => img.classList.remove(cls), 1900);
        }
    }

    // opts: { chance: 0..1, big: bool, delay: ms }
    function botSay(state, seatIdx, category, opts) {
        opts = opts || {};
        const seat = state && state.seats ? state.seats[seatIdx] : null;
        if (!seat || !seat.isBot || !PHRASES[seat.avatar]) return;
        if (opts.chance !== undefined && Math.random() > opts.chance) return;
        const now = Date.now();
        const since = now - (lastSpeakAt[seatIdx] || 0);
        const delay = opts.delay || 0;
        if (!opts.big && since < COOLDOWN_MS) return;
        if (opts.big && since < BIG_MIN_GAP_MS && !delay) {
            // Didelią frazę parodome šiek tiek vėliau, kad neužklotų ankstesnės
            setTimeout(() => botSay(state, seatIdx, category, { big: true }), BIG_MIN_GAP_MS - since + 150);
            return;
        }
        if (delay) {
            // Rezervuojame laiką, kad kitos frazės šiam botui tuo metu nelįstų
            lastSpeakAt[seatIdx] = now + delay;
            setTimeout(() => showBubble(state, seatIdx, category), delay);
        } else {
            showBubble(state, seatIdx, category);
        }
    }

    function botsOf(state) {
        const out = [];
        (state.seats || []).forEach((s, i) => { if (s.isBot) out.push(i); });
        return out;
    }
    function botByNameInStatus(state, status) {
        return botsOf(state).find(i => status.includes(state.seats[i].name));
    }

    let prev = null;
    let greetedRoom = null;

    socket.on('gameState', (state) => {
        if (!state || !state.seats) return;
        const status = state.statusText || '';
        const statusChanged = !prev || prev.statusText !== status;
        const bots = botsOf(state);

        if (prev) {
            // 1) Žaidimo pradžia – abu botai pasisveikina paeiliui
            if (prev.phase === 'LOBBY' && state.phase === 'BIDDING' && greetedRoom !== state.roomCode) {
                greetedRoom = state.roomCode;
                bots.forEach((idx, n) => botSay(state, idx, 'greet', { big: true, delay: 700 + n * 2100 }));
            }
            // Nauja partija – vienas botas kartais ką nors pasako
            else if (prev.phase === 'ROUND_OVER' && state.phase === 'BIDDING' && bots.length) {
                botSay(state, bots[Math.floor(Math.random() * bots.length)], 'greet', { chance: 0.55, delay: 900 });
            }

            // 2) Botas kelia statymą (didelis arba aklai – visada, įprastas – kartais)
            if (state.phase === 'BIDDING' && state.currentBid > (prev.currentBid || 100)) {
                const idx = state.highestBidderIndex;
                const seat = state.seats[idx];
                if (seat && seat.isBot) {
                    if (state.currentBid >= 140 || seat.isBlind) botSay(state, idx, 'high', { big: true });
                    else botSay(state, idx, 'bid', { chance: 0.55 });
                }
            }

            // 3) Botas pasuoja
            bots.forEach(idx => {
                const was = prev.seats[idx] ? prev.seats[idx].bidStatus : null;
                if (state.seats[idx].bidStatus === 'Pasas' && was !== 'Pasas' && state.phase === 'BIDDING') {
                    botSay(state, idx, 'pass', { chance: 0.75 });
                }
            });

            if (statusChanged) {
                // 4) Botas paima banką
                if (status.includes('paėmė banką')) {
                    const idx = botByNameInStatus(state, status);
                    if (idx !== undefined) botSay(state, idx, 'bank', { big: true });
                }
                // 5) Botas skelbia porą
                else if (status.includes('skelbia PORĄ')) {
                    const idx = botByNameInStatus(state, status);
                    if (idx !== undefined) botSay(state, idx, 'pair', { big: true });
                }
                // 6) Kirtis: botas laimi (didelis – visada, mažas – kartais);
                //    žmogus laimi didelį kirtį – vienas botas kartais sureaguoja
                else if (status.includes('Kirtį paėmė')) {
                    const idx = botByNameInStatus(state, status);
                    const ptsMatch = status.match(/\(\+(\d+) tšk\.\)/);
                    const pts = ptsMatch ? parseInt(ptsMatch[1], 10) : 0;
                    if (idx !== undefined) {
                        if (pts >= 20) botSay(state, idx, 'trick', { big: true });
                        else botSay(state, idx, 'trick', { chance: 0.35 });
                    } else if (pts >= 21 && bots.length) {
                        botSay(state, bots[Math.floor(Math.random() * bots.length)], 'rival', { chance: 0.3 });
                    }
                }
                // 7) Devynakių spėjimas – botas atspėjo / gavo taškus
                else if ((status.includes('Atspėjo') || status.includes('Neatspėjo')) && status.includes('gauna +')) {
                    const idx = botByNameInStatus(state, status);
                    if (idx !== undefined) botSay(state, idx, 'trick', { chance: 0.8 });
                }
            }

            // 8) Žmogus davė pliusą – botai padėkoja paeiliui
            const plusGiven = state.seats.some((s, i) => !s.isBot && s.usedPlus && !(prev.seats[i] && prev.seats[i].usedPlus));
            if (plusGiven) {
                bots.forEach((idx, n) => botSay(state, idx, 'plus', { big: true, delay: 500 + n * 2000 }));
            }
            // 9) Partijos / žaidimo pabaiga
            else if ((state.phase === 'ROUND_OVER' || state.phase === 'GAME_OVER') &&
                     prev.phase !== 'ROUND_OVER' && prev.phase !== 'GAME_OVER') {
                const bidderIdx = state.highestBidderIndex;
                const bidder = state.seats[bidderIdx];
                const burned = status.includes('SUDEGĖ');
                const sweep = status.includes('SAUSAS SUTRIUŠKINIMAS');
                if (sweep) {
                    const idx = botByNameInStatus(state, status);
                    if (idx !== undefined) botSay(state, idx, 'win', { big: true, delay: 600 });
                    else bots.forEach((b, n) => botSay(state, b, 'rival', { chance: 0.8, big: true, delay: 600 + n * 2000 }));
                } else if (bidder && bidder.isBot) {
                    if (burned) {
                        botSay(state, bidderIdx, 'lose', { big: true, delay: 700 });
                        bots.filter(b => b !== bidderIdx).forEach(b => botSay(state, b, 'tease', { chance: 0.75, big: true, delay: 2600 }));
                    } else {
                        botSay(state, bidderIdx, 'win', { big: true, delay: 700 });
                    }
                } else if (bidder) {
                    // Žmogus buvo šaukėjas
                    if (burned) {
                        bots.forEach((b, n) => botSay(state, b, 'tease', { chance: 0.85, big: true, delay: 900 + n * 2100 }));
                    } else {
                        bots.forEach((b, n) => botSay(state, b, 'rival', { chance: 0.85, big: true, delay: 700 + n * 2100 }));
                    }
                }
                if (state.phase === 'GAME_OVER') {
                    const winnerIdx = bots.find(i => status.includes(state.seats[i].name) &&
                        (status.includes('LAIMĖJO ŽAIDIMĄ') || status.includes('Laimėjo ' + state.seats[i].name)));
                    if (winnerIdx !== undefined) botSay(state, winnerIdx, 'win', { big: true, delay: 3200 });
                }
            }
        }

        prev = {
            phase: state.phase,
            statusText: status,
            currentBid: state.currentBid,
            seats: state.seats.map(s => ({ bidStatus: s.bidStatus, usedPlus: !!s.usedPlus }))
        };
    });

    // Testavimui / derinimui
    window.BotSpeech = { phrases: PHRASES, moods: MOODS, pickPhrase: pickPhrase };
})();

// --- GYVA ŽAIDĖJŲ TAŠKŲ LENTELĖ ---
// Kompaktiškas skydelis laisvoje vietoje kairėje stalo pusėje (plačiuose
// ekranuose), siauresniuose – horizontali juosta virš stalo. Eilutės kuriamos
// vieną kartą ir tik atnaujinamos/reikiama tvarka perstatomos; jei būsenos
// parašas nepasikeitė, DOM visai neliečiamas (kad nebūtų mirgėjimo).
(function initLiveScoreboard() {
    const style = document.createElement('style');
    style.innerHTML = `
        .game-layout { position: relative; }
        .live-scoreboard {
            background: rgba(15, 23, 42, 0.92);
            border: 2px solid rgba(251, 191, 36, 0.55);
            border-radius: 16px;
            padding: 10px 12px;
            box-shadow: 0 6px 16px rgba(0,0,0,0.55);
            color: #f1f5f9;
            text-align: left;
            pointer-events: none;
        }
        .live-scoreboard h4 {
            margin: 0 0 7px 0;
            color: #fbbf24;
            font-size: 14px;
            border-bottom: 1px solid rgba(255,255,255,0.15);
            padding-bottom: 5px;
            white-space: nowrap;
        }
        .live-scoreboard .sb-rows { display: flex; flex-direction: column; gap: 5px; }
        .live-scoreboard .sb-row {
            display: grid;
            grid-template-columns: 20px 26px minmax(0, 1fr) auto;
            align-items: center;
            gap: 5px;
            padding: 5px 7px;
            border-radius: 10px;
            border: 1px solid rgba(255,255,255,0.08);
            background: rgba(30, 41, 59, 0.65);
        }
        .live-scoreboard .sb-row.sb-me {
            background: rgba(16, 185, 129, 0.18);
            border-color: rgba(16, 185, 129, 0.55);
        }
        .live-scoreboard .sb-row.sb-turn {
            border-color: #fbbf24;
            box-shadow: 0 0 12px rgba(251, 191, 36, 0.65);
            background: rgba(251, 191, 36, 0.16);
        }
        .live-scoreboard .sb-crown { font-size: 14px; text-align: center; }
        .live-scoreboard .sb-avatar { font-size: 19px; text-align: center; line-height: 1; }
        .live-scoreboard .sb-name {
            font-size: 13px; font-weight: bold; color: #fde68a;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .live-scoreboard .sb-sub {
            font-size: 11px; color: #cbd5e1;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .live-scoreboard .sb-total {
            font-size: 17px; font-weight: 900; color: #ffffff; text-align: right;
        }
        /* Platus ekranas: kompaktiška lentelė kairėje, po kairiu botu, dalinai
           už stalo krašto. Stalas 840px + šoninė kolona 250px + tarpas 18px =
           1108px, turinys centruotas, todėl stalo kairys kraštas yra ties
           50% - 554px, o 7 kortų ranka (484px) prasideda ~178px nuo stalo
           kairio krašto. Lentelė 200px pločio nuo 50% - 590px baigiasi ties
           50% - 390px, t. y. ~164px nuo stalo krašto – kairiau už kairiausią
           kortą, todėl kortų neužstoja net joms pakilus užvedus pelę.
           Siauriausiuose šio intervalo ekranuose (1150–1179px) left riboja
           max(2px, ...), kad lentelė neišeitų už ekrano; ten ją nuo kortų
           saugo pakeltas viršus (top 266px) ir sumažintas aukštis (~146px):
           apačia ~412px, o kortų viršus ~417px nuo išdėstymo viršaus.
           Viršus 266px yra žemiau kairio boto vardo/taškų teksto (~258px). */
        @media (min-width: 1150px) {
            .live-scoreboard {
                position: absolute;
                left: max(2px, calc(50% - 590px));
                top: 266px;
                width: 200px;
                z-index: 6;
                padding: 7px 9px;
            }
            .live-scoreboard h4 {
                font-size: 12px;
                margin-bottom: 4px;
                padding-bottom: 3px;
            }
            .live-scoreboard .sb-rows { gap: 4px; }
            .live-scoreboard .sb-row {
                grid-template-columns: 18px 24px minmax(0, 1fr) auto;
                gap: 4px;
                padding: 3px 6px;
            }
            .live-scoreboard .sb-crown { font-size: 12px; }
            .live-scoreboard .sb-avatar { font-size: 16px; }
            .live-scoreboard .sb-name { font-size: 12px; line-height: 1.15; }
            .live-scoreboard .sb-sub { font-size: 10px; line-height: 1.15; }
            .live-scoreboard .sb-total { font-size: 15px; }
        }
        /* Siauresnis ekranas / mobilus: kompaktiška juosta virš stalo,
           trys žaidėjai trimis stulpeliais – nieko neuždengia. */
        @media (max-width: 1149px) {
            .live-scoreboard {
                order: -1;
                flex: 1 1 100%;
                max-width: 840px;
                padding: 8px 10px;
            }
            .live-scoreboard h4 { margin-bottom: 5px; padding-bottom: 3px; }
            .live-scoreboard .sb-rows {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 6px;
            }
            .live-scoreboard .sb-row {
                grid-template-columns: 16px 22px minmax(0, 1fr) auto;
                gap: 3px;
                padding: 4px 5px;
            }
            .live-scoreboard .sb-crown { font-size: 12px; }
            .live-scoreboard .sb-avatar { font-size: 16px; }
            .live-scoreboard .sb-name { font-size: 12px; }
            .live-scoreboard .sb-sub { font-size: 10px; }
            .live-scoreboard .sb-total { font-size: 15px; }
        }
    `;
    document.head.appendChild(style);

    let panel = null;
    let titleEl = null;
    let rowsEl = null;
    const rowBySeat = {};   // seatIndex -> {row, crown, avatar, name, sub, total}
    let lastSig = null;

    function ensurePanel() {
        if (panel) return panel;
        const layout = document.querySelector('.game-layout');
        if (!layout) return null;
        panel = document.createElement('div');
        panel.className = 'live-scoreboard';
        panel.id = 'liveScoreboard';
        titleEl = document.createElement('h4');
        titleEl.textContent = '🏆 Taškai';
        rowsEl = document.createElement('div');
        rowsEl.className = 'sb-rows';
        panel.appendChild(titleEl);
        panel.appendChild(rowsEl);
        const table = layout.querySelector('.poker-table');
        layout.insertBefore(panel, table);
        return panel;
    }

    function ensureRow(seatIdx) {
        if (rowBySeat[seatIdx]) return rowBySeat[seatIdx];
        const row = document.createElement('div');
        row.className = 'sb-row';
        const crown = document.createElement('span'); crown.className = 'sb-crown';
        const avatar = document.createElement('span'); avatar.className = 'sb-avatar';
        const main = document.createElement('div');
        const name = document.createElement('div'); name.className = 'sb-name';
        const sub = document.createElement('div'); sub.className = 'sb-sub';
        main.appendChild(name);
        main.appendChild(sub);
        const total = document.createElement('div'); total.className = 'sb-total';
        row.appendChild(crown);
        row.appendChild(avatar);
        row.appendChild(main);
        row.appendChild(total);
        rowBySeat[seatIdx] = { row, crown, avatar, name, sub, total };
        return rowBySeat[seatIdx];
    }

    function setText(el, val) {
        const s = String(val);
        if (el.textContent !== s) el.textContent = s;
    }

    // Rikiavimas: bendri taškai mažėjančiai, lygiosios – pagal sėdynės tvarką
    function sortedSeatIndexes(state) {
        return state.seats
            .map((s, i) => i)
            .sort((a, b) => (state.seats[b].totalScore - state.seats[a].totalScore) || (a - b));
    }

    function signature(state) {
        return JSON.stringify([
            state.phase, state.currentTurnIndex, state.mySeatIndex, state.targetScore,
            state.seats.map(s => [s.name, s.avatar, s.totalScore, s.roundScore, s.bidStatus, s.isBot ? 1 : 0])
        ]);
    }

    function render(state) {
        if (!state || !state.seats || state.seats.length !== 3) return;
        const sig = signature(state);
        if (sig === lastSig) return;   // niekas nepasikeitė – DOM neliečiam
        if (!ensurePanel()) return;
        lastSig = sig;

        const goal = state.targetScore || 1000;
        setText(titleEl, '🏆 Taškai (iki ' + goal + ')');
        const maxTotal = Math.max.apply(null, state.seats.map(s => s.totalScore));
        const isPlayPhase = (state.phase !== 'LOBBY' && state.phase !== 'ROUND_OVER' && state.phase !== 'GAME_OVER');

        sortedSeatIndexes(state).forEach(seatIdx => {
            const seat = state.seats[seatIdx];
            const r = ensureRow(seatIdx);
            setText(r.crown, (maxTotal > 0 && seat.totalScore === maxTotal) ? '👑' : '');
            setText(r.avatar, seat.avatar || '👤');
            setText(r.name, seat.name || 'Žaidėjas');
            let sub = 'Partijoje: ' + seat.roundScore;
            if (seat.bidStatus && seat.bidStatus !== '-') sub += ' • ' + seat.bidStatus;
            if (seat.totalScore >= goal - 100 && seat.totalScore > 0) sub += ' • 🛢️';
            if (seatIdx === state.mySeatIndex) sub += ' • Tu';
            setText(r.sub, sub);
            setText(r.total, seat.totalScore);
            r.row.classList.toggle('sb-me', seatIdx === state.mySeatIndex);
            r.row.classList.toggle('sb-turn', isPlayPhase && seatIdx === state.currentTurnIndex);
            rowsEl.appendChild(r.row);   // perstato esamą eilutę, nekuria naujos
        });
    }

    socket.on('gameState', render);

    // Testavimui / derinimui
    window.LiveScoreboard = { sortedSeatIndexes, signature, render };
})();

// --- KOMPAKTIŠKAS MOBILUS IŠDĖSTYMAS (telefonas, ≤768px) ---
// Telefone botai atrodė stovintys visu ūgiu, o stalas buvo labai ilgas:
// min-height 445px + dideli tarpai + dvi kortų eilės + 138px tarpas po
// stalu savo veikėjui. Šis modulis (paskutinis, todėl laimi CSS kaskadą)
// tik mobiliajame: botų paveikslėliai apkerpami iki viršutinės kūno dalies
// (galva/liemuo/rankos – sėdi už stalo krašto kaip kompiuteryje), stalas
// sutrumpinamas, kortos telpa į vieną eilę, savo veikėjas mažesnis ir
// matomas. Kompiuterio išdėstymas neliečiamas.
(function initCompactMobileLayout() {
    const style = document.createElement('style');
    style.id = 'compactMobileLayout';
    style.innerHTML = `
        @media (max-width: 768px) {
            body { padding: 4px !important; }
            h1 { font-size: 15px !important; margin: 0 0 4px 0 !important; }
            .trump-badge { font-size: 15px !important; padding: 4px 11px !important; }
            .room-banner {
                padding: 3px 8px !important;
                margin-bottom: 4px !important;
                font-size: 11px !important;
                max-width: 100%;
            }
            .room-banner button {
                padding: 2px 6px !important;
                font-size: 10px !important;
                margin-left: 4px !important;
            }
            .status-bar {
                padding: 5px 8px !important;
                margin-bottom: 5px !important;
                font-size: 12px !important;
                border-radius: 12px !important;
            }
            .controls { margin: 4px 0 !important; gap: 5px !important; }
            .controls button {
                padding: 7px 8px !important;
                font-size: 12px !important;
                min-height: 36px;
                flex: 1 1 auto;
            }
            .game-layout { gap: 8px !important; }

            /* Taškų lentelės juosta – žemesnė */
            .live-scoreboard { width: min(96vw, calc(100vw - 20px)) !important; margin-left: auto !important; margin-right: auto !important; padding: 5px 6px !important; border-radius: 12px !important; }
            .live-scoreboard h4 {
                font-size: 11px !important;
                margin-bottom: 3px !important;
                padding-bottom: 2px !important;
            }
            .live-scoreboard .sb-rows { gap: 4px !important; }
            .live-scoreboard .sb-row {
                grid-template-columns: 12px 16px minmax(0, 1fr) auto !important;
                gap: 3px !important;
                padding: 3px 4px !important;
            }
            .live-scoreboard .sb-crown { font-size: 11px !important; }
            .live-scoreboard .sb-avatar { font-size: 13px !important; }
            .live-scoreboard .sb-name { font-size: 10.5px !important; line-height: 1.1 !important; }
            .live-scoreboard .sb-sub { font-size: 9px !important; line-height: 1.1 !important; }
            .live-scoreboard .sb-total { font-size: 13px !important; }

            /* Trumpesnis stalas: jokio priverstinio min-height */
            .poker-table {
                width: min(96vw, calc(100vw - 20px)) !important;
                max-width: 96vw !important;
                margin-left: auto !important;
                margin-right: auto !important;
                min-height: 0 !important;
                padding: 5px 4px 7px 4px !important;
                border-width: 5px !important;
                border-radius: 34px !important;
                margin-bottom: 54px !important;
                justify-content: flex-start !important;
            }
            .poker-table::before { top: 6px !important; left: 6px !important; right: 6px !important; bottom: 6px !important; border-radius: 27px !important; }
            .poker-table.mode-3d { transform: rotateX(7deg) scale(0.995) !important; }
            .poker-table.mode-3d .player-box,
            .poker-table.mode-3d .player-seat {
                transform: translateZ(8px) rotateX(-5deg) !important;
            }
            .table-watermark { width: 96px !important; height: 96px !important; font-size: 30px !important; }
            .table-decor-left { left: 10% !important; top: 8px !important; transform: scale(0.55) !important; }
            .table-decor-right { right: 10% !important; top: 8px !important; transform: scale(0.55) !important; }
            .dealer-seat {
                margin: -16px auto 0 auto !important;
                padding: 2px 8px !important;
                gap: 5px !important;
            }
            .dealer-seat > span { font-size: 16px !important; }
            .dealer-seat div { font-size: 10px !important; line-height: 1.15 !important; }

            /* Botai sėdi: tik viršutinė kūno dalis, apačia išblukinama į
               vardo lentelę. --tilt/--flip ir reakcijų animacijos išlieka. */
            .table-top-row { gap: 2px !important; margin-top: -2px !important; }
            #box-left, #box-right {
                min-width: 0 !important;
                width: 49.5% !important;
                padding: 0 !important;
                font-size: 10px !important;
                line-height: 1.15 !important;
            }
            .seat-3d-character.seat-left { --tilt: 4deg; }
            .seat-3d-character.seat-right { --tilt: -4deg; }
            .seat-3d-character {
                width: min(104px, 28vw) !important;
                height: 74px !important;
                object-fit: cover !important;
                object-position: center 8% !important;
                margin: -8px auto -10px auto !important;
                /* Tas pats ryškinimas kaip kompiuteryje (maskė apačioje išlieka) */
                filter: brightness(1.9) contrast(1.1) saturate(1.25)
                        drop-shadow(0 8px 12px rgba(0,0,0,0.85))
                        drop-shadow(0 0 8px rgba(251,191,36,0.18)) !important;
                -webkit-mask-image: linear-gradient(to bottom, #000 82%, transparent 100%);
                mask-image: linear-gradient(to bottom, #000 82%, transparent 100%);
            }
            #box-left h3, #box-right h3 { font-size: 11px !important; margin: 0 !important; }
            #box-left p, #box-right p {
                font-size: 10px !important;
                margin: 0 auto !important;
                padding: 1px 6px !important;
            }
            /* „Bendri“ eilutė dubliuoja taškų lentelę virš stalo */
            #box-left p:nth-of-type(1), #box-right p:nth-of-type(1) { display: none !important; }
            .bot-speech-bubble {
                max-width: 118px !important;
                font-size: 11px !important;
                padding: 5px 7px !important;
                bottom: calc(100% - 6px) !important;
            }
            #box-left .bot-speech-bubble { left: 58% !important; }
            #box-right .bot-speech-bubble { left: 42% !important; }

            /* Bankas / kirtis centre – kompaktiškai, be santykinių poslinkių,
               kurie tik vizualiai stumdė, bet aukščio nemažino */
            .center-table {
                top: 0 !important;
                min-height: 0 !important;
                margin: -10px 0 -4px 0 !important;
            }
            #centerTitle {
                font-size: 10px !important;
                padding: 2px 8px !important;
                margin-bottom: 3px !important;
            }
            .center-table .cards-container { min-height: 0 !important; gap: 3px !important; }
            .center-table .card { width: 40px !important; height: 57px !important; font-size: 13px !important; }

            /* Mano kortos: viena eilė; 8–10 kortų šiek tiek persidengia,
               kad nereikėtų antros eilės */
            .player-seat {
                top: 0 !important;
                margin-top: 2px !important;
                padding: 2px 0 4px 0 !important;
                border-radius: 14px !important;
            }
            .player-header { margin-bottom: 2px !important; }
            .player-seat h3 { font-size: 11px !important; }
            #playerCards {
                padding-top: 4px !important;
                gap: 2px !important;
                min-height: 0 !important;
                flex-wrap: nowrap !important;
            }
            #playerCards .card {
                width: 42px !important;
                height: 60px !important;
                font-size: 14px !important;
                flex: 0 0 auto !important;
            }
            #playerCards:has(> .card:nth-child(8)) .card {
                width: min(42px, calc((100vw - 4px) / 10)) !important;
                margin-left: -8px !important;
            }
            #playerCards:has(> .card:nth-child(8)) .card:first-child { margin-left: 0 !important; }
            #playerCards .card.clickable:hover,
            #playerCards .card.clickable:active {
                transform: translateY(-8px) scale(1.05) rotate(0deg) !important;
            }
            .card:not(.hidden) div:first-child { font-size: 15px !important; }
            .card:not(.hidden) div:last-child { font-size: 17px !important; }
            #myTableFaceDownHand { bottom: 58px !important; }
            #myTableFaceDownHand .card.small { width: 38px !important; height: 56px !important; }

            /* Savo veikėjas iš nugaros: mažesnis, galva/pečiai matosi po
               kortomis, bet nebestumia puslapio žemyn */
            .me-back-hero-wrap {
                width: min(158px, 43vw) !important;
                height: min(104px, 28vw) !important;
                bottom: -60px !important;
            }
            .me-back-hero-wrap img {
                object-fit: cover !important;
                object-position: center 15% !important;
                -webkit-mask-image: linear-gradient(to bottom, #000 84%, transparent 100%);
                mask-image: linear-gradient(to bottom, #000 84%, transparent 100%);
            }

            .side-column { gap: 8px !important; }
        }
    `;
    document.head.appendChild(style);
})();

// --- APSAUGA NUO PAKIBIMO PASKUTINIAME KIRTYJE ---
// Jei visų rankos tuščios, o partija vis dar PLAYING, kas 3 sek. prašome
// serverio užbaigti partiją ir paskelbti laimėtoją.
let emptyHandsSeenAt = 0;
setInterval(() => {
    try {
        if (!lastState || !currentRoomCode || lastState.phase !== 'PLAYING') { emptyHandsSeenAt = 0; return; }
        const counts = (lastState.seats || []).map(s => s.cardCount);
        if (counts.length === 3 && counts.every(c => c === 0)) {
            if (!emptyHandsSeenAt) emptyHandsSeenAt = Date.now();
            else if (Date.now() - emptyHandsSeenAt > 4000) socket.emit('checkRoundEnd', currentRoomCode);
        } else emptyHandsSeenAt = 0;
    } catch (e) {}
}, 1000);

// --- KIRČIO LAIMĖTOJO PARODYMAS ---
// Kortos sulėtintai nučiuožia pas laimėtoją, pasirodo užrašas,
// laimėtojas pašviečia, prie jo matosi paimtų kirčių krūvelė.
(function initTrickWinnerShow() {
    const style = document.createElement('style');
    style.innerHTML = `
        @keyframes trickBannerPop {
            0% { transform: translate(-50%,-50%) scale(0.6); opacity: 0; }
            18% { transform: translate(-50%,-50%) scale(1.05); opacity: 1; }
            82% { transform: translate(-50%,-50%) scale(1); opacity: 1; }
            100% { transform: translate(-50%,-62%) scale(0.95); opacity: 0; }
        }
        .trick-winner-banner {
            position: fixed; top: 24%; left: 50%; z-index: 10015; pointer-events: none;
            transform: translate(-50%,-50%);
            background: rgba(15,23,42,0.92); border: 2px solid #fbbf24; border-radius: 16px;
            padding: 10px 22px; color: #fef08a; font-size: 22px; font-weight: 900;
            box-shadow: 0 0 30px rgba(251,191,36,0.55); white-space: nowrap;
            animation: trickBannerPop 2.3s ease-out forwards;
        }
        @media (max-width: 768px) { .trick-winner-banner { font-size: 16px; padding: 8px 14px; } }
        .trick-winner-glow { filter: drop-shadow(0 0 22px rgba(251,191,36,0.95)) brightness(1.25) !important; transition: filter 0.4s; }
        .trick-pile-badge {
            position: absolute; z-index: 60; pointer-events: none;
            background: rgba(15,23,42,0.92); border: 1.5px solid #fbbf24; border-radius: 999px;
            color: #fef08a; font-size: 12px; font-weight: 800; padding: 2px 9px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.6); white-space: nowrap;
        }
    `;
    document.head.appendChild(style);

    let lastTrickText = '';
    socket.on('gameState', (state) => {
        if (!state || !state.statusText) return;
        if (state.phase === 'BIDDING') document.querySelectorAll('.trick-pile-badge').forEach(x => x.remove());
        const m = state.statusText.match(/^Kirtį paėmė (.+) \(\+(\d+) tšk\.\)!$/);
        if (!m || state.statusText === lastTrickText) return;
        lastTrickText = state.statusText;
        const winnerName = m[1], pts = m[2];
        const winnerIdx = (state.seats || []).findIndex(s => s.name === winnerName);
        if (winnerIdx === -1) return;
        const myIdx = state.mySeatIndex;
        const side = winnerIdx === myIdx ? 'me' : (winnerIdx === (myIdx + 1) % 3 ? 'left' : 'right');


        // 2. Kortos sulėtintai nučiuožia pas laimėtoją
        const dir = side === 'left' ? { x: -260, y: -90 } : side === 'right' ? { x: 260, y: -90 } : { x: 0, y: 190 };
        setTimeout(() => {
            document.querySelectorAll('#tableCards > div').forEach((wrap, i) => {
                wrap.classList.remove('card-fly-me', 'card-fly-left', 'card-fly-right');
                wrap.style.animation = 'none';
                const inner = wrap.querySelector('.card');
                if (inner) inner.style.animation = 'none';
                wrap.style.transition = 'transform 1.6s cubic-bezier(0.22,1,0.36,1), opacity 1.6s ease-in';
                wrap.style.position = 'relative';
                wrap.style.zIndex = '70';
                void wrap.offsetWidth;
                wrap.style.transform = 'translate(' + dir.x + 'px,' + dir.y + 'px) scale(0.55) rotate(' + (i * 10 - 10) + 'deg)';
                wrap.style.opacity = '0.1';
            });
        }, 650);

        // 3. Laimėtojas pašviečia + kirčių krūvelė
        const target = side === 'me' ? document.querySelector('.me-back-hero-wrap')
            : document.getElementById(side === 'left' ? 'leftAvatar' : 'rightAvatar');
        if (target) {
            target.classList.add('trick-winner-glow');
            setTimeout(() => target.classList.remove('trick-winner-glow'), 2200);
            const seat = state.seats[winnerIdx];
            if (seat && seat.tricksWon) {
                const host = target.parentElement || document.body;
                if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
                host.querySelectorAll('.trick-pile-badge').forEach(x => x.remove());
                const badge = document.createElement('div');
                badge.className = 'trick-pile-badge';
                badge.innerText = '🃏×' + seat.tricksWon;
                badge.style.top = '-8px';
                if (side === 'left') { badge.style.left = '-6px'; }
                else if (side === 'right') { badge.style.right = '-6px'; }
                else { badge.style.left = '50%'; badge.style.transform = 'translateX(-50%)'; badge.style.top = '-14px'; }
                host.appendChild(badge);
            }
        }
    });
})();


// Kas 4 sek. prašome serverio naujausios būsenos, kad laimėtojo
// paskelbimas nepasimestų dėl ryšio trikdžių telefone.
setInterval(() => {
    try { if (currentRoomCode) socket.emit('syncState', currentRoomCode); } catch (e) {}
}, 4000);

// --- SAUSO SUTRIUŠKINIMO VAIZDELIS ---
// Kai žaidėjas išeina be kirčio (kitas paima visus 7), parodomas vaizdelis:
// laimėtojas su pistoletu sušaudo kortų kaladę.
(function initSweepVideo() {
    let lastSweepText = '';
    let lastSweepAt = 0;
    const preload = document.createElement('video'); preload.src = 'sweep.mp4?v=1'; preload.preload = 'auto';
    socket.on('gameState', (state) => {
        if (!state || !state.statusText) return;
        const sweepSeat = (state.seats || []).find(x => x.tricksWon === 7);
        const allEmpty = (state.seats || []).length === 3 && state.seats.every(x => (x.cardCount || 0) === 0);
        const isSweep = state.statusText.includes('SAUSAS SUTRIUŠKINIMAS') ||
            (((state.phase === 'ROUND_OVER' || state.phase === 'GAME_OVER') || (state.phase === 'PLAYING' && allEmpty)) && sweepSeat);
        if (!isSweep) return;
        const sweepKey = state.statusText + '|' + (state.seats || []).map(x => x.totalScore).join(',');
        if (sweepKey === lastSweepText) return;
        // Tas pats sutriuškinimas ateina du kartus: po paskutinio kirčio
        // ir partijos pabaigoje su pasikeitusiais taškais. Rodome tik kartą.
        if (Date.now() - lastSweepAt < 15000) return;
        lastSweepText = sweepKey;
        lastSweepAt = Date.now();
        document.querySelectorAll('.sweep-video-overlay').forEach(x => x.remove());
        const overlay = document.createElement('div');
        overlay.className = 'sweep-video-overlay';
        overlay.style.cssText = 'position:fixed; inset:0; z-index:10030; background:#000; display:flex; align-items:center; justify-content:center; cursor:pointer; overflow:hidden;';
        const video = document.createElement('video');
        video.src = 'sweep.mp4?v=1';
        video.autoplay = true;
        video.playsInline = true;
        video.muted = (localStorage.getItem('tuk_mute') === '1');
        video.style.cssText = 'width:100vw; height:100vh; object-fit:cover; border:none; border-radius:0; box-shadow:none; display:block;';
        const caption = document.createElement('div');
        caption.innerText = '⚔️ SAUSAS SUTRIUŠKINIMAS!';
        caption.style.cssText = 'position:absolute; top:8%; left:50%; transform:translateX(-50%); color:#fbbf24; font-size:clamp(20px,5vw,40px); font-weight:900; text-shadow:0 2px 12px #000; white-space:nowrap;';
        overlay.appendChild(caption);
        overlay.appendChild(video);
        document.body.appendChild(overlay);
        const close = () => overlay.remove();
        overlay.addEventListener('click', close);
        video.addEventListener('ended', () => setTimeout(close, 400));
        const p = video.play();
        if (p && p.catch) p.catch(() => { video.muted = true; video.play().catch(() => {}); });
        setTimeout(close, 9000);
    });
})();

// --- ATSARGINĖ LAIMĖTOJO SKELBIMO JUOSTA ---
// Jei serverio paskelbimas vėluoja, po 5 sek. tuščiomis rankomis parodome rezultatą patys.
(function initWinnerFallback() {
    let emptySince = null;
    let shownKey = '';
    let latestState = null;
    socket.on('gameState', (state) => {
        if (!state || !state.seats) return;
        latestState = state;
        const allEmpty = state.seats.length === 3 && state.seats.every(x => (x.cardCount || 0) === 0);
        if (state.phase !== 'PLAYING' || !allEmpty) { emptySince = null; return; }
        if (!emptySince) emptySince = Date.now();
        const bidder = state.seats[state.highestBidderIndex];
        if (!bidder) return;
        const key = state.roomCode + '|' + state.seats.map(x => x.totalScore).join(',') + '|' + state.currentBid;
        setTimeout(() => {
            if (shownKey === key) return;
            if (!emptySince || Date.now() - emptySince < 5000) return;
            shownKey = key;
            const fresh = latestState || state;
            const freshBidder = fresh.seats[fresh.highestBidderIndex] || bidder;
            const bidWon = freshBidder.roundScore >= fresh.currentBid;
            const mult = freshBidder.isBlind ? 2 : 1;
            const newTotal = freshBidder.totalScore + (bidWon ? fresh.currentBid * mult : -fresh.currentBid * mult);
            let text;
            if (bidWon && newTotal >= fresh.targetScore) text = '🏆 ' + freshBidder.name + ' LAIMĖJO ŽAIDIMĄ pasiekęs ' + newTotal + ' taškų!';
            else if (!bidWon) text = '🔥 ' + freshBidder.name + ' SUDEGĖ (' + freshBidder.roundScore + '/' + fresh.currentBid + ')! Bendri: ' + newTotal + ' tšk.';
            else text = '🏆 ' + freshBidder.name + ' įvykdė šaukimą (' + fresh.currentBid + ')! Bendri: ' + newTotal + ' tšk.';
            const bar = document.createElement('div');
            bar.innerText = text;
            bar.style.cssText = 'position:fixed; top:18%; left:50%; transform:translateX(-50%); z-index:10040; background:linear-gradient(145deg,#78350f,#451a03); color:#fde68a; border:2px solid #fbbf24; border-radius:16px; padding:16px 22px; font-size:clamp(16px,4vw,26px); font-weight:900; text-align:center; box-shadow:0 0 40px rgba(251,191,36,0.7); max-width:92vw; cursor:pointer;';
            bar.addEventListener('click', () => bar.remove());
            document.body.appendChild(bar);
            setTimeout(() => bar.remove(), 12000);
        }, 5200);
    });
})();
