const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const zlib = require('zlib');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    pingTimeout: 60000,
    pingInterval: 25000
});

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (/\.(jpg|jpeg|png|svg|ico)$/i.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=86400');
    else res.setHeader('Cache-Control', 'no-cache');
  }
}));

function createSolidPng(size) {
    const rawData = Buffer.alloc((size * 4 + 1) * size);
    for (let y = 0; y < size; y++) {
        const rowStart = y * (size * 4 + 1);
        rawData[rowStart] = 0;
        for (let x = 0; x < size; x++) {
            const px = rowStart + 1 + x * 4;
            const isBorder = x < 28 || x >= size - 28 || y < 28 || y >= size - 28;
            const isInnerGold = (x >= 28 && x < 44) || (x >= size - 44 && x < size - 28) || (y >= 28 && y < 44) || (y >= size - 44 && y < size - 28);
            const isCenterDiamond = Math.abs(x - size / 2) + Math.abs(y - size / 2) < size * 0.24;

            if (isBorder) {
                rawData.writeUInt8(15, px); rawData.writeUInt8(23, px + 1); rawData.writeUInt8(42, px + 2); rawData.writeUInt8(255, px + 3);
            } else if (isInnerGold || isCenterDiamond) {
                rawData.writeUInt8(251, px); rawData.writeUInt8(191, px + 1); rawData.writeUInt8(36, px + 2); rawData.writeUInt8(255, px + 3);
            } else {
                rawData.writeUInt8(6, px); rawData.writeUInt8(78, px + 1); rawData.writeUInt8(59, px + 2); rawData.writeUInt8(255, px + 3);
            }
        }
    }

    const compressed = zlib.deflateSync(rawData);
    function crc32(buf) {
        let crc = -1;
        for (let i = 0; i < buf.length; i++) {
            crc ^= buf[i];
            for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
        return (crc ^ -1) >>> 0;
    }
    function makeChunk(type, data) {
        const typeBuf = Buffer.from(type, 'ascii');
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeUInt32BE(data.length, 0);
        const crcBuf = Buffer.alloc(4);
        crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
        return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
    }

    const sig = Buffer.from('89504e470d0a1a0a', 'hex');
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr.writeUInt8(8, 8);
    ihdr.writeUInt8(6, 9);
    return Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', compressed), makeChunk('IEND', Buffer.alloc(0))]);
}

const cachedIcon192 = createSolidPng(192);
const cachedIcon512 = createSolidPng(512);

app.get('/icon-192.png', (req, res) => {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': cachedIcon192.length });
    res.end(cachedIcon192);
});
app.get('/icon-512.png', (req, res) => {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': cachedIcon512.length });
    res.end(cachedIcon512);
});
const suits = ['♥', '♦', '♣', '♠'];
const ranks = [
    { name: '9', value: 0, power: 1 },
    { name: 'J', value: 2, power: 2 },
    { name: 'Q', value: 3, power: 3 },
    { name: 'K', value: 4, power: 4 },
    { name: '10', value: 10, power: 5 },
    { name: 'A', value: 11, power: 6 }
];

const rooms = {};

// Sargas: kas 2 sek. patikrina, ar kuris kambarys nepakibo paskutiniame
// kirtyje (visų rankos tuščios, bet partija neužbaigta). Jei taip –
// užbaigia partiją ir paskelbia laimėtoją.
setInterval(() => {
    try {
        Object.keys(rooms).forEach(code => {
            const r = rooms[code];
            if (r && r.phase === 'PLAYING' && r.seats && r.seats.length === 3 &&
                r.seats.every(s => !s.hand || s.hand.length === 0)) {
                if (!r.emptyHandsSince) r.emptyHandsSince = Date.now();
                else if (Date.now() - r.emptyHandsSince > 4000) {
                    r.trickCards = [];
                    finishRound(code);
                }
            } else if (r) {
                r.emptyHandsSince = null;
            }
        });
    } catch (e) {}
}, 2000);

function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

function getMarriageBonus(suit) {
    if (suit === '♣') return 100;
    if (suit === '♠') return 80;
    if (suit === '♥') return 60;
    return 40;
}

function addBonusWithBarrelRule(seat, bonus, targetScore) {
    const barrel = (targetScore || 1000) - 100;
    if (seat.totalScore >= barrel) {
        return seat.name + ' sėdi ant statinės (' + barrel + '). ';
    } else if (seat.totalScore + bonus >= barrel) {
        seat.totalScore = barrel;
        return seat.name + ' pasiekė statinę (' + barrel + ')! ';
    } else {
        seat.totalScore += bonus;
        return seat.name + ' gauna +' + bonus + ' tšk.! ';
    }
}

function createDeck() {
    let rawDeck = [];
    for (let s of suits) {
        for (let r of ranks) {
            rawDeck.push({
                suit: s, name: r.name, value: r.value, power: r.power,
                isRed: (s === '♥' || s === '♦')
            });
        }
    }
    let deck = [];
    while (rawDeck.length > 0) {
        let idx = Math.floor(Math.random() * rawDeck.length);
        deck.push(rawDeck.splice(idx, 1).at(0));
    }
    return deck;
}

// --- BOTŲ SUNKUMO LYGIAI ---
// Vidutinis = ankstesnis AI elgesys. Lengvas daro klaidų, sunkus skaičiuoja tiksliau.
const BOT_DIFFICULTIES = {
    lengvas:   { mistakeChance: 0.35, discardMistakeChance: 0.55, marriageFactor: 0.45, bidNoise: 28, overbidChance: 0.22, earlyPassChance: 0.16, trumpSpendThreshold: 0 },
    vidutinis: { mistakeChance: 0,    discardMistakeChance: 0,    marriageFactor: 0.8,  bidNoise: 0,  overbidChance: 0,    earlyPassChance: 0,    trumpSpendThreshold: 10 },
    sunkus:    { mistakeChance: 0.03, discardMistakeChance: 0,    marriageFactor: 0.95, bidNoise: 0,  overbidChance: 0,    earlyPassChance: 0,    trumpSpendThreshold: 6 }
};
function normalizeDifficulty(value) {
    return BOT_DIFFICULTIES[value] ? value : 'vidutinis';
}
function difficultyOf(room) {
    return BOT_DIFFICULTIES[normalizeDifficulty(room && room.botDifficulty)];
}
function hasMarriage(hand, suit) {
    return hand.some(c => c.suit === suit && c.name === 'K') && hand.some(c => c.suit === suit && c.name === 'Q');
}

function evaluateBotHand(hand, totalScore, targetScore, difficulty) {
    const level = normalizeDifficulty(difficulty);
    const cfg = BOT_DIFFICULTIES[level];
    let pts = hand.reduce((sum, c) => sum + c.value, 0);
    for (let s of suits) {
        if (hasMarriage(hand, s)) {
            // Sunkus botas porą vertina pagal tai, ar turi kuo ją paskelbti (rūšies ilgis)
            const suitLen = hand.filter(c => c.suit === s).length;
            const factor = level === 'sunkus' ? (suitLen >= 3 ? 0.95 : 0.75) : cfg.marriageFactor;
            pts += getMarriageBonus(s) * factor;
        }
    }
    let maxBid = 100;
    if (level === 'sunkus') {
        // Papildomas stiprumas: ilga rūšis, tūzai, tuščios rūšys (galima kirsti koziriu)
        const lens = suits.map(s => hand.filter(c => c.suit === s).length);
        pts += Math.max(0, Math.max(...lens) - 2) * 6;
        pts += hand.filter(c => c.name === 'A').length * 3;
        pts += lens.filter(l => l === 0).length * 4;
        if (pts > 153) maxBid = 180;
        else if (pts > 137) maxBid = 170;
        else if (pts > 123) maxBid = 160;
        else if (pts > 108) maxBid = 150;
        else if (pts > 95) maxBid = 140;
        else if (pts > 83) maxBid = 130;
        else if (pts > 69) maxBid = 120;
        else if (pts > 57) maxBid = 110;
    } else {
        if (level === 'lengvas') {
            // Lengvas botas ranką įvertina netiksliai: kartais pervertina, kartais nuvertina
            pts += Math.round((Math.random() * 2 - 1) * cfg.bidNoise);
        }
        if (pts > 130) maxBid = 170;
        else if (pts > 110) maxBid = 150;
        else if (pts > 95) maxBid = 140;
        else if (pts > 75) maxBid = 120;
        else if (pts > 55) maxBid = 110;
        if (level === 'lengvas' && Math.random() < cfg.overbidChance) maxBid += 20;
    }
    if (totalScore >= ((targetScore || 1000) - 100) && maxBid < 110) maxBid = 110;
    return maxBid;
}

// Renka 3 kortas nusimetimui po banko paėmimo (rankoje 10 kortų)
function chooseBotDiscard(hand, difficulty) {
    const level = normalizeDifficulty(difficulty);
    const cfg = BOT_DIFFICULTIES[level];
    if (level === 'lengvas' && Math.random() < cfg.discardMistakeChance) {
        // Klaida: nusimeta atsitiktines kortas, kartais net taškus ar porą
        const shuffled = hand.slice().sort(() => Math.random() - 0.5);
        return shuffled.slice(0, 3);
    }
    if (level === 'sunkus') {
        // Visos 120 kombinacijų: vertina likusią ranką + nusimestų kortų taškus
        // (nusimesti taškai prisideda prie partijos taškų, todėl nėra prarasti)
        let best = null, bestScore = -Infinity;
        for (let i = 0; i < hand.length; i++) for (let j = i + 1; j < hand.length; j++) for (let k = j + 1; k < hand.length; k++) {
            const discard = [hand[i], hand[j], hand[k]];
            const keep = hand.filter((_, idx) => idx !== i && idx !== j && idx !== k);
            let score = discard.reduce((s, c) => s + c.value, 0);
            score += keep.reduce((s, c) => s + c.value, 0) * 0.85;
            for (let s of suits) {
                if (hasMarriage(keep, s)) score += getMarriageBonus(s) * 0.9;
                const len = keep.filter(c => c.suit === s).length;
                if (len === 0) score += 5;               // tuščia rūšis – galės kirsti koziriu
                score += Math.max(0, len - 2) * 5;       // ilga rūšis – potencialus koziris
            }
            score += keep.filter(c => c.name === 'A').length * 4;
            if (score > bestScore) { bestScore = score; best = discard; }
        }
        return best;
    }
    // Vidutinis (ir lengvas, kai neklysta): nusimeta silpniausias kortas
    return hand.slice().sort((a, b) => a.power - b.power).slice(0, 3);
}

function isValidMove(hand, card, trickCards, trumpSuit) {
    if (trickCards.length === 0) return true;
    let leadSuit = trickCards.at(0).card.suit;
    if (hand.some(c => c.suit === leadSuit)) return card.suit === leadSuit;
    if (trumpSuit && hand.some(c => c.suit === trumpSuit)) return card.suit === trumpSuit;
    return true;
}

function broadcastState(roomCode) {
    const room = rooms[roomCode];
    if (!room) return;

    room.seats.forEach((seat, seatIdx) => {
        if (!seat.isBot && seat.socketId) {
            const publicSeats = room.seats.map((s, idx) => ({
                index: idx,
                name: s.name,
                avatar: s.avatar,
                isBot: s.isBot,
                totalScore: s.totalScore,
                roundScore: s.roundScore,
                cardCount: s.hand.length,
                tricksWon: s.tricksWon || 0,
                bidStatus: s.bidStatus,
                cardsRevealed: s.cardsRevealed,
                isBlind: s.isBlind,
                usedPlus: !!s.usedPlus,
                usedNineGuess: !!s.usedNineGuess
            }));

                        let guessInfo = null;
            if (room.nineGuess) {
                guessInfo = {
                    giverIndex: room.nineGuess.giverIndex,
                    hasGuessed: !!room.nineGuess.guesses[seatIdx],
                    availableSuits: room.nineGuess.availableSuits || ['♣', '♠', '♥', '♦']
                };
            }


            io.to(seat.socketId).emit('gameState', {
                roomCode: room.code,
                targetScore: room.targetScore,
                botDifficulty: normalizeDifficulty(room.botDifficulty),
                mySeatIndex: seatIdx,
                myHand: seat.hand,
                myCardsRevealed: seat.cardsRevealed,
                myIsBlind: seat.isBlind,
                                 myUsedPlus: !!seat.usedPlus,
                myUsedNineGuess: !!seat.usedNineGuess,
               
                nineGuess: guessInfo,
                seats: publicSeats,
                phase: room.phase,
                statusText: room.statusText,
                currentBid: room.currentBid,
                minBidAfterWin: room.minBidAfterWin,
                highestBidderIndex: room.highestBidderIndex,
                currentTurnIndex: room.currentTurnIndex,
                trumpSuit: room.trumpSuit,
                talon: room.showTalon ? room.talon : [],
                talonCount: (room.talon || []).length,
                trickCards: room.trickCards || [],
                discardedPile: (room.highestBidderIndex === seatIdx) ? (room.discardedPile || []) : [],
                discardedCount: (room.discardedPile || []).length,
                discardedPoints: (room.discardedPile || []).reduce((sum, c) => sum + c.value, 0)
            });
        }
    });
}
function startRound(roomCode) {
    const room = rooms[roomCode];
    if (!room) return;

    const deck = createDeck();
    room.seats.forEach((seat, i) => {
        seat.hand = deck.slice(i * 7, (i + 1) * 7);
        seat.roundScore = 0;
        seat.tricksWon = 0;
        seat.cardsRevealed = false;
        seat.isBlind = false;
        seat.passed = false;
        seat.bidStatus = '-';
        seat.usedNineGuess = false;
        if (seat.isBot) {
            seat.maxBid = evaluateBotHand(seat.hand, seat.totalScore, room.targetScore, room.botDifficulty);
        }
    });

    room.talon = deck.slice(21, 24);
    room.showTalon = false;
    room.discardedPile = [];
    room.trumpSuit = null;
    room.trickCards = [];
    room.seenCards = [];        // viešai matytos kortos (žaistos + atverstas bankas) – sąžiningas skaičiavimas
    room.voidSuits = [{}, {}, {}]; // išvestos žinios: kas neturėjo vedamos rūšies
    room.nineGuess = null;
    room.roundFinished = false;
    room.currentBid = 100;
    room.minBidAfterWin = 100;
    room.highestBidderIndex = room.roundStarterIndex;

    const fourNinesIdx = room.seats.findIndex(s => s.hand.filter(c => c.name === '9').length === 4);
    if (fourNinesIdx !== -1) {
        room.seats[fourNinesIdx].cardsRevealed = true;
        room.phase = 'FOUR_NINES';
        room.statusText = '🚨 ' + room.seats[fourNinesIdx].name + ' gavo KETURIAS DEVYNAKES! Krupjė permaišo kortas...';
        broadcastState(roomCode);
        setTimeout(() => startRound(roomCode), 2500);
        return;
    }

    room.phase = 'BIDDING';
    room.currentTurnIndex = room.roundStarterIndex;
    room.statusText = 'Kortos išdalintos! Varžytines pradeda ' + room.seats[room.currentTurnIndex].name + '.';
    broadcastState(roomCode);
    checkBotAction(roomCode);
}

function advanceBidding(roomCode) {
    const room = rooms[roomCode];
    if (!room || room.phase !== 'BIDDING') return;

    const activeCount = room.seats.filter(s => !s.passed).length;
    if (activeCount <= 1) {
        finishBidding(roomCode);
        return;
    }

    do {
        room.currentTurnIndex = (room.currentTurnIndex + 1) % 3;
    } while (room.seats[room.currentTurnIndex].passed);

    room.statusText = 'Varžytinės: dabar stato ' + room.seats[room.currentTurnIndex].name + ' (dabartinis: ' + room.currentBid + ').';
    broadcastState(roomCode);
    checkBotAction(roomCode);
}

function finishBidding(roomCode) {
    const room = rooms[roomCode];
    const winner = room.seats[room.highestBidderIndex];
    room.minBidAfterWin = room.currentBid;
    room.showTalon = true;
    (room.talon || []).forEach(c => { if (!room.seenCards.some(x => x.suit === c.suit && x.name === c.name)) room.seenCards.push(c); });
    room.statusText = '🏆 Varžytines laimėjo ' + winner.name + ' (' + room.currentBid + ')! Atverčiamas bankas...';
    broadcastState(roomCode);

    setTimeout(() => {
        if (!rooms[roomCode] || room.phase !== 'BIDDING') return;
        room.seats.forEach(s => s.cardsRevealed = true);
        winner.hand.push(...room.talon);
        room.talon = [];
        room.showTalon = false;

        if (winner.isBot) {
            room.discardedPile = chooseBotDiscard(winner.hand, room.botDifficulty);
            room.discardedPile.forEach(dc => {
                let idx = winner.hand.indexOf(dc);
                if (idx !== -1) winner.hand.splice(idx, 1);
            });
            let pts = room.discardedPile.reduce((sum, c) => sum + c.value, 0);
            winner.roundScore += pts;

            let newStrength = evaluateBotHand(winner.hand, winner.totalScore, room.targetScore, room.botDifficulty);
            let raisedMsg = '';
            if (normalizeDifficulty(room.botDifficulty) === 'lengvas' && Math.random() < 0.25) newStrength = room.currentBid + 10;
            if (newStrength > room.currentBid) {
                room.currentBid = newStrength;
                winner.bidStatus = 'Pasikėlė: ' + room.currentBid;
                raisedMsg = ' ir pasikėlė šaukimą iki ' + room.currentBid + '!';
            }
            room.phase = 'PLAYING';
            room.currentTurnIndex = room.highestBidderIndex;
            room.statusText = winner.name + ' paėmė banką, nusimetė 3 kortas (+' + pts + ' tšk.)' + raisedMsg + ' Pradedame!';
            broadcastState(roomCode);
            checkBotAction(roomCode);
        } else {
            room.phase = 'DISCARD_3';
            room.currentTurnIndex = room.highestBidderIndex;
            room.statusText = winner.name + ' paėmė banką ir renkasi 3 kortas nusimetimui...';
            broadcastState(roomCode);
        }
    }, 2000);
}

function evaluateNineGuess(roomCode) {
    const room = rooms[roomCode];
    if (!room || !room.nineGuess) return;

    const ng = room.nineGuess;
    const giver = room.seats[ng.giverIndex];
    const targetSuit = ng.targetSuit;
    const bonus = getMarriageBonus(targetSuit);

    const correctGuessers = [];
    room.seats.forEach((s, idx) => {
        if (idx !== ng.giverIndex && ng.guesses[idx] === targetSuit) {
            correctGuessers.push(s);
        }
    });

    let msg = '🔮 ' + giver.name + ' buvo paslėpęs 9' + targetSuit + ' (' + bonus + ' tšk.)! ';

    if (correctGuessers.length === 1) {
        msg += 'Atspėjo tik ' + correctGuessers.at(0).name + '! ' + addBonusWithBarrelRule(correctGuessers.at(0), bonus, room.targetScore)
    } else if (correctGuessers.length === 2) {
        const half = bonus / 2;
        msg += 'Atspėjo ABUDU (' + correctGuessers.at(0).name + ' ir ' + correctGuessers.at(1).name + '), todėl taškai dalinami per pusę (po +' + half + ' tšk.)! ';
        msg += addBonusWithBarrelRule(correctGuessers.at(0), half, room.targetScore)
        msg += addBonusWithBarrelRule(correctGuessers.at(1), half, room.targetScore)
    } else {
        msg += 'Neatspėjo NĖ VIENAS! Visus taškus pasiima ' + giver.name + '! ' + addBonusWithBarrelRule(giver, bonus, room.targetScore)
    }

    room.phase = ng.prevPhase;
    room.nineGuess = null;
    room.statusText = msg;
    broadcastState(roomCode);

    if (room.phase === 'BIDDING' || room.phase === 'PLAYING') {
        checkBotAction(roomCode);
    }
}

function evaluateTrick(roomCode) {
    const room = rooms[roomCode];
    if (!room) return;
    let winnerObj = room.trickCards.at(0);

    for (let i = 1; i < room.trickCards.length; i++) {
        let cur = room.trickCards.at(i);
        if (room.trumpSuit && cur.card.suit === room.trumpSuit && winnerObj.card.suit !== room.trumpSuit) {
            winnerObj = cur;
        } else if (cur.card.suit === winnerObj.card.suit && cur.card.power > winnerObj.card.power) {
            winnerObj = cur;
        }
    }

    let pts = room.trickCards.reduce((sum, item) => sum + item.card.value, 0);
    room.seats[winnerObj.seatIndex].roundScore += pts;
    room.seats[winnerObj.seatIndex].tricksWon = (room.seats[winnerObj.seatIndex].tricksWon || 0) + 1;
    room.statusText = 'Kirtį paėmė ' + room.seats[winnerObj.seatIndex].name + ' (+' + pts + ' tšk.)!';
    broadcastState(roomCode);

    const allHandsEmpty = room.seats.every(s => !s.hand || s.hand.length === 0);
    setTimeout(() => {
        if (!rooms[roomCode]) return;
        room.trickCards = [];
        if (allHandsEmpty) {
            finishRound(roomCode);
        } else {
            room.currentTurnIndex = winnerObj.seatIndex;
            room.statusText = 'Eina ' + room.seats[room.currentTurnIndex].name + ' (Šaukimas: ' + room.currentBid + ').';
            broadcastState(roomCode);
            checkBotAction(roomCode);
        }
    }, 2400);
    // Apsauga nuo pakibimo paskutiniame kirtyje: jei dėl kokios nors priežasties
    // pirmasis laikmatis nesuveikė, po 3 sek. partija vis tiek užbaigiama.
    if (allHandsEmpty) {
        setTimeout(() => {
            const r = rooms[roomCode];
            if (r && r.phase === 'PLAYING' && r.seats.every(s => !s.hand || s.hand.length === 0)) {
                r.trickCards = [];
                finishRound(roomCode);
            }
        }, 3000);
    }
}

function finishRound(roomCode) {
    const room = rooms[roomCode];
    if (!room || room.roundFinished) return;
    room.roundFinished = true;

    room.phase = 'ROUND_OVER';
    let summary = 'Partija baigta! ';

    const bidder = room.seats[room.highestBidderIndex];
    const bidAmount = Number(room.currentBid) || 100;
    const bidWon = (bidder.roundScore >= bidAmount);
    const isBlindRound = Boolean(bidder.isBlind);
    const mult = isBlindRound ? 2 : 1;

    if (bidWon) {
        const earned = bidAmount * mult;
        bidder.totalScore += earned;
        summary += bidder.name + ' įvykdė šaukimą (' + bidAmount + ') +' + earned + ' tšk.! ';
    } else {
        const lost = bidAmount * mult;
        bidder.totalScore -= lost;
        summary += bidder.name + ' SUDEGĖ (' + bidder.roundScore + '/' + bidAmount + ') -' + lost + ' tšk.! ';
    }

    if (isBlindRound) {
        summary += '[Aklas žaidimas: kitų taškai x2!] ';
    }

                const barrel = (room.targetScore || 1000) - 100;
    for (let idx = 0; idx < room.seats.length; idx++) {
        if (idx !== room.highestBidderIndex) {
            const s = room.seats[idx];
            let rounded = (Math.round(s.roundScore / 5) * 5) * mult;
            if (s.totalScore >= barrel) {
                summary += s.name + ' ant statinės (' + barrel + '). ';
            } else if (s.totalScore + rounded >= barrel) {
                s.totalScore = barrel;
                summary += s.name + ' pasiekė statinę (' + barrel + ')! ';
            } else {
                s.totalScore += rounded;
            }
        }
    }

    room.roundStarterIndex = (room.roundStarterIndex + 1) % 3;

    const sweepWinner = room.seats.find(s => s.tricksWon === 7);
    const sweepPrefix = sweepWinner ? ('⚔️ SAUSAS SUTRIUŠKINIMAS! ' + sweepWinner.name + ' sudorojo priešininkus nedavęs nė vieno kirčio! ') : '';

            const goal = room.targetScore || 1000;
    const loser = room.seats.find(s => s.totalScore <= -(goal / 2));
    const winners = room.seats.filter(s => s.totalScore >= goal).sort((a, b) => b.totalScore - a.totalScore);
    const gameWinner = winners.at(0);

    if (loser) {
        room.phase = 'GAME_OVER';
        let topPlayer = room.seats[0];
        for (let i = 1; i < room.seats.length; i++) {
            if (room.seats[i].totalScore > topPlayer.totalScore) topPlayer = room.seats[i];
        }
        room.statusText = sweepPrefix + '💥 ' + loser.name + ' pasiekė ' + loser.totalScore + ' taškų ir PRALAIMĖJO! 🏆 Laimėjo ' + topPlayer.name + ' (' + topPlayer.totalScore + ' tšk.)!';
        broadcastState(roomCode);
    } else if (gameWinner) {
        room.phase = 'GAME_OVER';
        room.statusText = sweepPrefix + '🏆 ' + gameWinner.name + ' LAIMĖJO ŽAIDIMĄ pasiekęs ' + gameWinner.totalScore + ' taškų!';
        broadcastState(roomCode);
    } else {
        room.statusText = sweepPrefix + summary + ' (Krupjė automatiškai dalins po 4 sek...)';
        broadcastState(roomCode);
        setTimeout(() => {
            if (rooms[roomCode] && rooms[roomCode].phase === 'ROUND_OVER') {
                startRound(roomCode);
            }
        }, 4000);
    }
}


function chooseSmartBotCard(seat, validCards, trickCards, trumpSuit, difficulty, room, seatIdx) {
    const level = normalizeDifficulty(difficulty);
    const cfg = BOT_DIFFICULTIES[level];
    // Lengvas (retai ir sunkus) botas kartais tiesiog suklysta: meta atsitiktinę
    // leistiną kortą, kartais net iššvaisto tūzą ar kozirį.
    if (Math.random() < cfg.mistakeChance) {
        if (level === 'lengvas' && Math.random() < 0.4) {
            const wasteful = validCards.slice().sort((a, b) =>
                (b.value + (b.suit === trumpSuit ? 15 : 0)) - (a.value + (a.suit === trumpSuit ? 15 : 0)));
            return wasteful.at(0);
        }
        return validCards[Math.floor(Math.random() * validCards.length)];
    }
    const suitOrder = { '♣': 4, '♠': 3, '♥': 2, '♦': 1 };
    const getPts = (c) => (c.points !== undefined ? c.points : ({ 'A': 11, '10': 10, 'K': 4, 'Q': 3, 'J': 2, '9': 0 }[c.name] || 0));

    // Pagalbinė funkcija: patikrina, ar korta c1 nukerta c2
    const beats = (c1, c2, leadSuit) => {
        if (c1.suit === c2.suit) return c1.power > c2.power;
        if (trumpSuit && c1.suit === trumpSuit && c2.suit !== trumpSuit) return true;
        return false;
    };


    // --- Sunkus botas: sąžiningas kortų skaičiavimas ---
    // Naudoja tik viešai matytas kortas (žaistas + atverstą banką) ir savo ranką.
    // Priešininkų rankų nemato.
    const seen = (room && room.seenCards) || [];
    const isSeen = (suit, name) => seen.some(c => c.suit === suit && c.name === name);
    const inHand = (suit, name) => seat.hand.some(c => c.suit === suit && c.name === name);
    // Kiek aukštesnių tos rūšies kortų dar gali būti pas priešininkus
    const higherOut = (card) => ranks.filter(r => r.power > card.power &&
        !isSeen(card.suit, r.name) && !inHand(card.suit, r.name)).length;
    const isMaster = (card) => higherOut(card) === 0; // niekas negali nukirsti tos pačios rūšies
    const trumpsOut = () => trumpSuit ? ranks.filter(r =>
        !isSeen(trumpSuit, r.name) && !inHand(trumpSuit, r.name)).length : 0;
    const oppVoidIn = (suit) => {
        if (!room || !room.voidSuits || seatIdx === undefined) return false;
        return [0, 1, 2].some(i => i !== seatIdx && room.voidSuits[i] && room.voidSuits[i][suit]);
    };
    const iAmBidder = !!(room && seatIdx !== undefined && room.highestBidderIndex === seatIdx);
    const bidderNeeds = room ? (room.currentBid - (room.seats[room.highestBidderIndex] || {}).roundScore) : 0;
    const tricksLeft = seat.hand.length;
    const endgame = tricksLeft <= 3;

    // 1. EINA PIRMAS (trickCards tuščias)
    if (trickCards.length === 0) {
        // Ieško visų turimų Q+K porų
        const marriages = validCards.filter(c => (c.name === 'Q' || c.name === 'K') &&
            seat.hand.some(p => p.suit === c.suit && p.name === (c.name === 'Q' ? 'K' : 'Q')));

        if (marriages.length > 0) {
            // Skelbia vertingiausią porą (jei jau yra koziris - kozirinei duoda prioritetą)
            marriages.sort((a, b) => {
                const aBonus = (a.suit === trumpSuit ? 200 : 0) + (suitOrder[a.suit] || 0) * 20;
                const bBonus = (b.suit === trumpSuit ? 200 : 0) + (suitOrder[b.suit] || 0) * 20;
                return bBonus - aBonus;
            });
            return marriages.at(0);
        }

        if (level === 'sunkus') {
            // Eina „šeimininke“ dešimtuke/tūzu, kai aukštesnės kortos jau matytos – garantuoti taškai
            const masters = validCards.filter(c => c.value >= 10 && c.suit !== trumpSuit && isMaster(c) && !oppVoidIn(c.suit));
            if (masters.length > 0) return masters.sort((a, b) => b.value - a.value).at(0);
            // Jei pats statytojas ir koziris paskelbtas: traukia likusius kozirius,
            // kol jų dar yra pas priešininkus ir pats turi kozirių atsargą
            if (iAmBidder && trumpSuit && trumpsOut() > 0) {
                const myTrumps = validCards.filter(c => c.suit === trumpSuit).sort((a, b) => b.power - a.power);
                if (myTrumps.length >= 2 && (endgame || bidderNeeds > 25)) return myTrumps.at(0);
            }
            // Pabaigoje: eina stipriausia likusia korta, kad surinktų taškus
            if (endgame) {
                const strong = validCards.slice().sort((a, b) =>
                    ((isMaster(b) ? 100 : 0) + b.value * 5 + b.power) - ((isMaster(a) ? 100 : 0) + a.value * 5 + a.power));
                if (strong.at(0).value >= 10 || isMaster(strong.at(0))) return strong.at(0);
            }
        }
        // Sunkus: pirmiausia eina tūzu iš rūšies, kurioje turi ir dešimtakę (apsaugo ją)
        if (level === 'sunkus') {
            const aceTen = validCards.find(c => c.name === 'A' && c.suit !== trumpSuit &&
                seat.hand.some(p => p.suit === c.suit && p.name === '10'));
            if (aceTen) return aceTen;
        }
        // Eina su garantuotu Tūzu (pirmenybė nekiziriniam Tūzui, po to koziriniam)
        const nonTrumpAces = validCards.filter(c => c.name === 'A' && c.suit !== trumpSuit);
        if (nonTrumpAces.length > 0) return nonTrumpAces.at(0);

        const trumpAces = validCards.filter(c => c.name === 'A' && c.suit === trumpSuit);
        if (trumpAces.length > 0) return trumpAces.at(0);

        // Jei kitas botas ar pats laimėjo statymą ir turi daug kozirių – ištraukia priešininkų kozirius
        if (trumpSuit) {
            const trumps = validCards.filter(c => c.suit === trumpSuit).sort((a, b) => b.power - a.power);
            if (trumps.length >= (level === 'sunkus' ? 2 : 3)) return trumps.at(0);
        }

        // Priešingu atveju išmeta silpniausią „tuščią“ kortą (neliesdamas 10-akių ir porų)
        const safeLeads = validCards.slice().sort((a, b) => {
            let aDanger = getPts(a) * 10 + a.power + (a.suit === trumpSuit ? 50 : 0);
            let bDanger = getPts(b) * 10 + b.power + (b.suit === trumpSuit ? 50 : 0);
            if (level === 'sunkus') {
                // Neveda taškų į rūšį, kurios priešininkas neturi (nukirs koziriu),
                // nebent tai masalas koziriui ištraukti su tuščia korta
                if (oppVoidIn(a.suit) && a.suit !== trumpSuit) aDanger += getPts(a) > 0 ? 90 : -15;
                if (oppVoidIn(b.suit) && b.suit !== trumpSuit) bDanger += getPts(b) > 0 ? 90 : -15;
                if (isMaster(a)) aDanger -= 40;
                if (isMaster(b)) bDanger -= 40;
            }
            return aDanger - bDanger;
        });
        return safeLeads.at(0);
    }

    // 2. EINA ANTRAS ARBA TREČIAS
    const leadSuit = trickCards.at(0).card.suit;
    let currentWinnerCard = trickCards.at(0).card;
    let trickPoints = 0;

    trickCards.forEach(item => {
        trickPoints += getPts(item.card);
        if (beats(item.card, currentWinnerCard, leadSuit)) {
            currentWinnerCard = item.card;
        }
    });

    // Atrenkame visas kortas, kuriomis botas gali laimėti šį kirtį
    const winningCards = validCards.filter(c => beats(c, currentWinnerCard, leadSuit));
    let hardDuck = false;

    if (winningCards.length > 0) {
        // Jei botas eina PASKUTINIS (3-ias) – ima pačia mažiausia laiminčia korta!
        if (trickCards.length === 2) {
            winningCards.sort((a, b) => (getPts(a) * 10 + a.power) - (getPts(b) * 10 + b.power));
            if (level === 'sunkus') {
                // Trečias: ima kirtį pigiausiai, kai yra bent keli taškai, pabaigoje –
                // visada, o jei kirtį dabar laimi statytojas ir jam trūksta nedaug – irgi ima
                let winnerSeat = trickCards.at(0).seatIndex;
                trickCards.forEach(t => { if (beats(t.card, trickCards.find(x => x.seatIndex === winnerSeat).card, leadSuit)) winnerSeat = t.seatIndex; });
                const winnerIsBidder = !!(room && winnerSeat === room.highestBidderIndex && !iAmBidder);
                if (trickPoints >= 3 || endgame || (winnerIsBidder && bidderNeeds <= 40)) return winningCards.at(0);
                // Tuščio kirčio neima brangia korta – geriau nusimeta tuščią
                if (winningCards.at(0).value >= 10 && trickPoints < 3) {
                    hardDuck = true; // krenta į nusimetimo logiką žemiau
                } else {
                    return winningCards.at(0);
                }
            } else {
                return winningCards.at(0);
            }
        }

        // Jei botas eina ANTRAS (hardDuck atveju laimėjimo logika praleidžiama):
        if (!hardDuck) {
        // Jei ant stalo jau yra vertingų taškų (>= 10) arba botas turi Tūzą tos pačios rūšies – kerta stipriai
        const sameSuitWinners = winningCards.filter(c => c.suit === leadSuit).sort((a, b) => b.power - a.power);
        if (sameSuitWinners.length > 0) {
            if (sameSuitWinners.at(0).name === 'A' || trickPoints >= 10) {
                const thirdIdx = room && seatIdx !== undefined ? (seatIdx + 1) % 3 : -1;
                const thirdMayTrump = level === 'sunkus' && trumpSuit && leadSuit !== trumpSuit &&
                    room && room.voidSuits && thirdIdx >= 0 && room.voidSuits[thirdIdx] && room.voidSuits[thirdIdx][leadSuit] &&
                    trumpsOut() > 0;
                if (!(thirdMayTrump && sameSuitWinners.at(0).name === 'A' && trickPoints < 21)) {
                    return sameSuitWinners.at(0);
                }
                // Trečias tikriausiai kirs koziriu – tūzo nešvaisto, meta tuščią tos rūšies kortą
                const lowSame = validCards.filter(c => c.suit === leadSuit).sort((a, b) => a.value - b.value || a.power - b.power);
                if (lowSame.length > 0) return lowSame.at(0);
            }
            // Sunkus antras žaidėjas laimi pigiausia laiminčia korta, kai kirtyje yra taškų,
            // bet nešvaisto tūzo dėl smulkmenų
            if (level === 'sunkus' && trickPoints >= 4) {
                const cheap = sameSuitWinners.slice().sort((a, b) => a.power - b.power)
                    .find(c => c.name !== 'A');
                if (cheap) return cheap;
            }
        }

        // Jei tenka pjauti koziriu, pjauna tik jei ant stalo yra bent 10 taškų (pvz., 10 arba A)
        const trumpWinners = winningCards.filter(c => c.suit === trumpSuit).sort((a, b) => a.power - b.power);
        if (trumpWinners.length > 0 && trickPoints >= cfg.trumpSpendThreshold) {
            return trumpWinners.at(0);
        }
        }
    }

    // 3. NEGALI LAIMĖTI (arba neapsimoka pjauti) -> nusimeta pačią tuščiausią kortą!
    const discardOrder = validCards.slice().sort((a, b) => {
        const aIsPair = (a.name === 'Q' || a.name === 'K') && seat.hand.some(p => p.suit === a.suit && p.name === (a.name === 'Q' ? 'K' : 'Q'));
        const bIsPair = (b.name === 'Q' || b.name === 'K') && seat.hand.some(p => p.suit === b.suit && p.name === (b.name === 'Q' ? 'K' : 'Q'));
        const aVal = getPts(a) * 20 + a.power + (a.suit === trumpSuit ? 80 : 0) + (aIsPair ? 150 : 0);
        const bVal = getPts(b) * 20 + b.power + (b.suit === trumpSuit ? 80 : 0) + (bIsPair ? 150 : 0);
        return aVal - bVal;
    });
    return discardOrder.at(0);
}

function checkBotAction(roomCode) {
    const room = rooms[roomCode];
    if (!room || room.phase === 'NINE_GUESS') return;
    const activeSeat = room.seats[room.currentTurnIndex];
    if (!activeSeat || !activeSeat.isBot) return;

    const scheduledSeatIdx = room.currentTurnIndex;
    setTimeout(() => {
        if (!rooms[roomCode] || room.phase === 'ROUND_OVER' || room.phase === 'GAME_OVER' || room.phase === 'NINE_GUESS') return;
        if (room.currentTurnIndex !== scheduledSeatIdx) return; // eilė jau pasikeitė – senas laikmatis
        if (room.phase === 'PLAYING' && room.trickCards.length >= 3) return;

        if (room.phase === 'BIDDING') {
            const cfg = difficultyOf(room);
            const easyEarlyPass = normalizeDifficulty(room.botDifficulty) === 'lengvas' &&
                room.currentBid >= 120 && Math.random() < cfg.earlyPassChance;
            const easyOverbid = normalizeDifficulty(room.botDifficulty) === 'lengvas' &&
                room.currentBid + 10 > activeSeat.maxBid && room.currentBid < 170 && Math.random() < 0.12;
            if (!easyEarlyPass && (room.currentBid + 10 <= activeSeat.maxBid || easyOverbid)) {
                room.currentBid += 10;
                room.highestBidderIndex = room.currentTurnIndex;
                activeSeat.bidStatus = 'Stato: ' + room.currentBid;
                room.statusText = activeSeat.name + ' kelia statymą iki ' + room.currentBid + '!';
            } else {
                activeSeat.passed = true;
                activeSeat.bidStatus = 'Pasas';
                room.statusText = activeSeat.name + ' pasuoja.';
            }
            advanceBidding(roomCode);
        } else if (room.phase === 'PLAYING') {
            let validCards = activeSeat.hand.filter(c => isValidMove(activeSeat.hand, c, room.trickCards, room.trumpSuit));
            if (validCards.length === 0) return;

            const chosen = chooseSmartBotCard(activeSeat, validCards, room.trickCards, room.trumpSuit, room.botDifficulty, room, room.currentTurnIndex);
            let idx = activeSeat.hand.indexOf(chosen);
            if (idx === -1) idx = 0;
            const playedCard = activeSeat.hand.splice(idx, 1).at(0);
            executePlayCard(roomCode, room.currentTurnIndex, playedCard);
        }
    }, 800);
}


function executePlayCard(roomCode, seatIdx, card) {
    const room = rooms[roomCode];
    if (!room) return;
    const seat = room.seats[seatIdx];
    if (!seat || !card) return;
    if (room.trickCards.length >= 3) return;
    if (room.trickCards.some(t => t.seatIndex === seatIdx)) return;


    if (room.trickCards.length === 0 && (card.name === 'Q' || card.name === 'K')) {
        let partner = card.name === 'Q' ? 'K' : 'Q';
        if (seat.hand.some(c => c.suit === card.suit && c.name === partner)) {
            room.trumpSuit = card.suit;
            let bonus = getMarriageBonus(card.suit);
            seat.roundScore += bonus;
            room.statusText = '👑 ' + seat.name + ' skelbia PORĄ (' + card.suit + ') +' + bonus + ' tšk.! Koziris: ' + room.trumpSuit;
        }
    }

    if (room.trickCards.length > 0 && card.suit !== room.trickCards.at(0).card.suit && room.voidSuits) {
        room.voidSuits[seatIdx][room.trickCards.at(0).card.suit] = true;
    }
    if (room.seenCards && !room.seenCards.some(x => x.suit === card.suit && x.name === card.name)) room.seenCards.push(card);
    room.trickCards.push({ seatIndex: seatIdx, card: card });
    broadcastState(roomCode);

    if (room.trickCards.length === 3) {
        evaluateTrick(roomCode);
    } else {
        // Kitas žaidėjas, kuris dar turi kortų (apsauga nuo sustojimo)
        let nextIdx = (seatIdx + 1) % 3;
        let guard = 0;
        while (room.seats[nextIdx].hand.length === 0 && guard < 3) { nextIdx = (nextIdx + 1) % 3; guard++; }
        room.currentTurnIndex = nextIdx;
        broadcastState(roomCode);
        checkBotAction(roomCode);
    }
}

io.on('connection', (socket) => {
        socket.on('createRoom', ({ playerName, avatar, playerToken, targetScore, botAvatars, botDifficulty }) => {
        const BOT_CHARACTERS = { '🐶': 'Vego', '👹': 'Ogis', '🐺': 'Vilkas', '🛡️': 'Riteris', '🦊': 'Lapė', '🐻': 'Lokys', '🐍': 'Gyvatė', '🦍': 'Gorila', '🐂': 'Minotauras', '😈': 'Velnias' };
        const chosenBots = [];
        (Array.isArray(botAvatars) ? botAvatars : []).forEach(id => {
            if (BOT_CHARACTERS[id] && !chosenBots.includes(id)) chosenBots.push(id);
        });
        chosenBots.length = 0; chosenBots.push('🐂', '😈');
        const botSeat = (id) => ({ socketId: null, playerToken: null, name: BOT_CHARACTERS[id] + ' (Botas)', avatar: id, isBot: true, totalScore: 0, roundScore: 0, bidStatus: '-', usedPlus: false, hand: [] });
        const goal = (targetScore === 500) ? 500 : 1000;
        const code = generateRoomCode();
        rooms[code] = {
            code: code,
            phase: 'LOBBY',
            botDifficulty: normalizeDifficulty(botDifficulty),
            targetScore: goal,
            statusText: 'Kambarys sukurtas! Laukia žaidėjų arba spausk „Pradėti žaidimą“.',
            roundStarterIndex: 0,
            seats: [
                { socketId: socket.id, playerToken: playerToken, name: playerName || 'Žaidėjas 1', avatar: avatar || '👨', isBot: false, totalScore: 0, roundScore: 0, bidStatus: '-', usedPlus: false, hand: [] },
                botSeat(chosenBots[0]),
                botSeat(chosenBots[1])
            ]
        };
        socket.join(code);
        broadcastState(code);
    });

    socket.on('joinRoom', ({ roomCode, playerName, avatar, playerToken }) => {
        const code = (roomCode || '').toUpperCase().trim();
        const room = rooms[code];
        if (!room) { socket.emit('errorMsg', 'Kambarys su tokiu kodu nerastas!'); return; }

        const existingSeat = room.seats.find(s => !s.isBot && s.playerToken === playerToken);
        if (existingSeat) {
            existingSeat.socketId = socket.id;
            socket.join(code);
            broadcastState(code);
            return;
        }

        if (room.phase !== 'LOBBY') { socket.emit('errorMsg', 'Šiame kambaryje žaidimas jau prasidėjo!'); return; }
        const botSeatIdx = room.seats.findIndex(s => s.isBot);
        if (botSeatIdx === -1) { socket.emit('errorMsg', 'Kambarys jau pilnas (3 žaidėjai)!'); return; }

        room.seats[botSeatIdx] = {
            socketId: socket.id, playerToken: playerToken, name: playerName || ('Žaidėjas ' + (botSeatIdx + 1)),
            avatar: avatar || '👩', isBot: false, totalScore: 0, roundScore: 0, bidStatus: '-', usedPlus: false, hand: []
        };
        socket.join(code);
        broadcastState(code);
    });

    socket.on('rejoinRoom', ({ roomCode, playerToken }) => {
        const code = (roomCode || '').toUpperCase().trim();
        const room = rooms[code];
        if (!room || !playerToken) return;
        const seat = room.seats.find(s => !s.isBot && s.playerToken === playerToken);
        if (seat) {
            seat.socketId = socket.id;
            socket.join(code);
            broadcastState(code);
        }
    });

    socket.on('startGame', (roomCode) => {
        const room = rooms[roomCode];
        if (!room) return;
        room.seats.forEach(s => { s.totalScore = 0; s.usedPlus = false; });
        room.roundStarterIndex = 0;
        startRound(roomCode);
    });

    socket.on('nextRound', (roomCode) => {
        startRound(roomCode);
    });

    // Klientas gali paprašyti patikrinti, ar partija nepakibo paskutiniame kirtyje
    socket.on('checkRoundEnd', (roomCode) => {
        const room = rooms[roomCode];
        if (!room) return;
        if (room.phase === 'PLAYING' && room.seats.every(s => !s.hand || s.hand.length === 0)) {
            room.trickCards = [];
            finishRound(roomCode);
        } else {
            broadcastState(roomCode);
        }
    });

    // Klientas periodiškai prašo naujausios būsenos (jei žinutė pasimetė)
    socket.on('syncState', (roomCode) => {
        const room = rooms[roomCode];
        if (!room) return;
        const seat = room.seats.find(s => !s.isBot && s.playerToken && s.socketId === socket.id) ||
                     room.seats.find(s => !s.isBot);
        if (seat) seat.socketId = socket.id;
        if (room.phase === 'PLAYING' && room.seats.every(s => !s.hand || s.hand.length === 0)) {
            room.trickCards = [];
            finishRound(roomCode);
        } else {
            broadcastState(roomCode);
        }
    });

    socket.on('givePlus', (roomCode) => {
        const room = rooms[roomCode];
        if (!room || (room.phase !== 'BIDDING' && room.phase !== 'DISCARD_3' && room.phase !== 'RAISE_BID')) return;
        const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
        if (seatIdx === -1) return;
        const giver = room.seats[seatIdx];
        if (giver.usedPlus) { socket.emit('errorMsg', 'Šią pagalbą („Duoti pliusą“) šiame žaidime jau panaudojai!'); return; }

        giver.usedPlus = true;
        room.phase = 'ROUND_OVER';
        room.talon = [];
        room.showTalon = false;
        room.trickCards = [];
        room.seats.forEach(s => s.cardsRevealed = true);

        let infoMsg = '➕ ' + giver.name + ' pasinaudojo vienkartine pagalba „DUOTI PLIUSĄ“! Likusiems žaidėjams pridedama po +60 taškų. ';
        room.seats.forEach((s, idx) => { if (idx !== seatIdx) infoMsg += addBonusWithBarrelRule(s, 60, room.targetScore); });
        room.roundStarterIndex = (room.roundStarterIndex + 1) % 3;
        room.statusText = infoMsg;
        broadcastState(roomCode);
    });
        

    socket.on('startNineGuess', ({ roomCode, suit }) => {
        const room = rooms[roomCode];
        if (!room || (room.phase !== 'BIDDING' && room.phase !== 'DISCARD_3' && room.phase !== 'RAISE_BID')) return;
        const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
        if (seatIdx === -1) return;
        const giver = room.seats[seatIdx];
        const nines = giver.hand.filter(c => c.name === '9');
        if (nines.length !== 3 || giver.usedNineGuess || !nines.some(c => c.suit === suit)) return;

                const availableSuits = nines.map(c => c.suit);
        giver.usedNineGuess = true;
        room.nineGuess = { giverIndex: seatIdx, targetSuit: suit, availableSuits: availableSuits, prevPhase: room.phase, guesses: {} };
        room.phase = 'NINE_GUESS';
        room.statusText = '🔮 ' + giver.name + ' turi TRIS DEVYNAKES (' + availableSuits.join(', ') + ') ir siūlo atspėti vieną iš jų!';
        broadcastState(roomCode);

        room.seats.forEach((s, idx) => {
            if (idx !== seatIdx && s.isBot) {
                const lvl = normalizeDifficulty(room.botDifficulty);
                if (lvl === 'sunkus') {
                    room.nineGuess.guesses[idx] = availableSuits.slice().sort((a, b) => getMarriageBonus(b) - getMarriageBonus(a)).at(0);
                } else if (lvl === 'lengvas') {
                    room.nineGuess.guesses[idx] = availableSuits.slice().sort((a, b) => getMarriageBonus(a) - getMarriageBonus(b)).at(0);
                } else {
                    room.nineGuess.guesses[idx] = availableSuits[Math.floor(Math.random() * availableSuits.length)];
                }
            }
        });
        
if (room.seats.filter((s, idx) => idx !== seatIdx && !s.isBot).length === 0) {
            setTimeout(() => evaluateNineGuess(roomCode), 1500);
        }
    });

    socket.on('submitNineGuess', ({ roomCode, suit }) => {
        const room = rooms[roomCode];
        if (!room || room.phase !== 'NINE_GUESS' || !room.nineGuess) return;
        const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
        if (seatIdx === -1 || seatIdx === room.nineGuess.giverIndex || room.nineGuess.guesses[seatIdx]) return;
        room.nineGuess.guesses[seatIdx] = suit;
        if (Object.keys(room.nineGuess.guesses).length >= room.seats.filter((_, idx) => idx !== room.nineGuess.giverIndex).length) {
            evaluateNineGuess(roomCode);
        } else {
            broadcastState(roomCode);
        }
    });

           socket.on('revealCards', (roomCode) => {
        const room = rooms[roomCode];
        if (!room) return;
        const seat = room.seats.find(s => s.socketId === socket.id);
        if (seat) {
            seat.cardsRevealed = true;
            if (seat.isBlind) {
                seat.isBlind = false;
                seat.bidStatus = 'Pasižiūrėjo (' + room.currentBid + ')';
                room.statusText = '👀 ' + seat.name + ' pasižiūrėjo į kortas (aklas x2 atšauktas)!';
            }
            broadcastState(roomCode);
        }
    });

    socket.on('placeBid', ({ roomCode, blind }) => {
        const room = rooms[roomCode];
        if (!room || room.phase !== 'BIDDING') return;
        const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
        if (seatIdx !== room.currentTurnIndex) return;

        const seat = room.seats[seatIdx];
        if (blind && !seat.cardsRevealed) {
            seat.isBlind = true;
        } else {
            seat.isBlind = false;
        }

        room.currentBid += 10;
        room.highestBidderIndex = seatIdx;
        seat.bidStatus = seat.isBlind ? ('🙈 Aklai: ' + room.currentBid + ' [x2]') : ('Stato: ' + room.currentBid);

        const activeCount = room.seats.filter(s => !s.passed).length;
        if (activeCount <= 1) {
            finishBidding(roomCode);
            return;
        }

        do {
            room.currentTurnIndex = (room.currentTurnIndex + 1) % 3;
        } while (room.seats[room.currentTurnIndex].passed);

        if (seat.isBlind) {
            room.statusText = '🙈 ' + seat.name + ' stato AKLAI ' + room.currentBid + ' [x2]! Dabar stato ' + room.seats[room.currentTurnIndex].name + '.';
        } else {
            room.statusText = 'Varžytinės: ' + seat.name + ' pastatė ' + room.currentBid + '. Dabar stato ' + room.seats[room.currentTurnIndex].name + '.';
        }
        broadcastState(roomCode);
        checkBotAction(roomCode);
    });

    socket.on('passBid', (roomCode) => {
        const room = rooms[roomCode];
        if (!room || room.phase !== 'BIDDING') return;
        const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
        if (seatIdx !== room.currentTurnIndex) return;
        room.seats[seatIdx].passed = true;
        room.seats[seatIdx].bidStatus = 'Pasas';
advanceBidding(roomCode);
});
socket.on('discardCard', ({ roomCode, cardIndex }) => {
const room = rooms[roomCode];
if (!room || room.phase !== 'DISCARD_3') return;
const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
if (seatIdx !== room.highestBidderIndex) return;
const seat = room.seats[seatIdx];
const card = seat.hand.splice(cardIndex, 1).at(0);
if (!card) return;
room.discardedPile.push(card);
seat.roundScore += card.value;
if (room.discardedPile.length === 3) {
room.phase = 'RAISE_BID';
room.statusText = seat.name + ' nusimetė 3 kortas ir renkasi galutinį šaukimą...';
}
broadcastState(roomCode);
});
socket.on('undiscardCard', ({ roomCode, discardIndex }) => {
const room = rooms[roomCode];
if (!room || (room.phase !== 'DISCARD_3' && room.phase !== 'RAISE_BID')) return;
const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
if (seatIdx !== room.highestBidderIndex) return;
const seat = room.seats[seatIdx];
const card = room.discardedPile.splice(discardIndex, 1).at(0);
if (!card) return;
seat.hand.push(card);
seat.roundScore -= card.value;
room.phase = 'DISCARD_3';
room.statusText = seat.name + ' susigrąžino kortą. Liko nusimesti: ' + (3 - room.discardedPile.length) + '.';
broadcastState(roomCode);
});
socket.on('adjustBidAfterTalon', ({ roomCode, delta }) => {
const room = rooms[roomCode];
if (!room || room.phase !== 'RAISE_BID') return;
const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
if (seatIdx !== room.highestBidderIndex) return;
let nextVal = room.currentBid + delta;
if (nextVal >= room.minBidAfterWin && nextVal <= 400) { room.currentBid = nextVal; broadcastState(roomCode); }
});
socket.on('confirmBidAndPlay', (roomCode) => {
const room = rooms[roomCode];
if (!room || room.phase !== 'RAISE_BID') return;
room.phase = 'PLAYING';
room.currentTurnIndex = room.highestBidderIndex;
room.statusText = 'Žaidimas prasideda! Šaukimas: ' + room.currentBid + '. Eina ' + room.seats[room.currentTurnIndex].name + '.';
broadcastState(roomCode);
});
socket.on('playCard', ({ roomCode, cardIndex }) => {
const room = rooms[roomCode];
if (!room || room.phase !== 'PLAYING') return;
const seatIdx = room.seats.findIndex(s => s.socketId === socket.id);
if (seatIdx !== room.currentTurnIndex) return;
const seat = room.seats[seatIdx];
// Apsauga nuo dvigubo paspaudimo: jei jau padėjai kortą į šį kirtį, antra korta nedingsta
if (room.trickCards.length >= 3 || room.trickCards.some(t => t.seatIndex === seatIdx)) return;
const card = seat.hand.at(cardIndex);
if (!card || !isValidMove(seat.hand, card, room.trickCards, room.trumpSuit)) {
socket.emit('errorMsg', 'Negali mesti šios kortos! Privalai dėti tos pačios rūšies kortą arba kirsti koziriu.');
return;
}
seat.hand.splice(cardIndex, 1);
executePlayCard(roomCode, seatIdx, card);
});
socket.on('sendChat', ({ roomCode, message }) => {
const room = rooms[roomCode];
if (!room || !message) return;
const seat = room.seats.find(s => s.socketId === socket.id);
if (!seat) return;
const cleanMsg = message.trim().slice(0, 120);
if (cleanMsg.length > 0) io.to(roomCode).emit('chatMessage', { sender: seat.name, avatar: seat.avatar, text: cleanMsg });
});
});
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Serveris veikia! Atsidaryk narsykleje: http://localhost:' + PORT));
// SERVERIO PABAIGA