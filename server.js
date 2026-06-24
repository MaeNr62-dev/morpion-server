/**
 * server.js – Serveur multijoueur Morpion Ultimate
 * Stack : Express + Socket.io
 *
 * Fonctionnalités :
 *   - Salon privé (code à 6 chiffres à partager)
 *   - Matchmaking automatique (file d'attente)
 *   - Tous les modes : 1v1, 2v2, 3v3, 4v4
 *   - Synchronisation des coups en temps réel
 *   - Reconnexion automatique
 *   - Chat en jeu
 */

'use strict';

const express   = require('express');
const http      = require('http');
const { Server } = require('socket.io');
const cors      = require('cors');
const { v4: uuidv4 } = require('uuid');

const app    = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingTimeout: 30000,
  pingInterval: 10000
});

app.use(cors());
app.use(express.json());

// ── Health check (pour Railway/Render) ──
app.get('/', (req, res) => res.json({ status: 'ok', name: 'Morpion Ultimate Server', version: '1.0.0' }));
app.get('/health', (req, res) => res.json({ status: 'ok', rooms: rooms.size, queue: matchmakingQueue.length }));

// ═══════════════════════════════════════════
// ÉTAT GLOBAL
// ═══════════════════════════════════════════

/**
 * Structure d'une room :
 * {
 *   id: string,
 *   code: string,           // code 6 chiffres pour salon privé
 *   mode: string,           // '1v1'|'2v2'|'3v3'|'4v4'
 *   type: 'private'|'public',
 *   board: Array(9),
 *   currentSymbol: 'X'|'O',
 *   players: {
 *     X: [{ socketId, name }],
 *     O: [{ socketId, name }]
 *   },
 *   teamIndex: { X: 0, O: 0 },
 *   scores: { X: 0, O: 0 },
 *   active: boolean,
 *   moveCount: number,
 *   createdAt: Date,
 *   chat: []
 * }
 */
const rooms = new Map();

// File d'attente matchmaking par mode
const matchmakingQueue = {
  '1v1': [],
  '2v2': [],
  '3v3': [],
  '4v4': []
};

// Map socketId → roomId pour retrouver rapidement la room d'un joueur
const socketRoomMap = new Map();

// ═══════════════════════════════════════════
// UTILITAIRES
// ═══════════════════════════════════════════

function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function teamSize(mode) {
  return parseInt(mode[0]) || 1;
}

function createRoom(mode, type) {
  const id   = uuidv4();
  const code = generateCode();
  const room = {
    id, code, mode, type,
    board: Array(9).fill(null),
    currentSymbol: 'X',
    players: { X: [], O: [] },
    teamIndex: { X: 0, O: 0 },
    scores: { X: 0, O: 0 },
    active: false,
    moveCount: 0,
    createdAt: new Date(),
    chat: []
  };
  rooms.set(id, room);
  return room;
}

function getRoomByCode(code) {
  for (const room of rooms.values()) {
    if (room.code === code) return room;
  }
  return null;
}

function isFull(room) {
  const size = teamSize(room.mode);
  return room.players.X.length >= size && room.players.O.length >= size;
}

function getPlayerSymbol(room, socketId) {
  if (room.players.X.some(p => p.socketId === socketId)) return 'X';
  if (room.players.O.some(p => p.socketId === socketId)) return 'O';
  return null;
}

function getActivePlayer(room, symbol) {
  const team = room.players[symbol];
  const idx  = room.teamIndex[symbol];
  return team[idx % team.length];
}

function isCurrentPlayer(room, socketId) {
  const active = getActivePlayer(room, room.currentSymbol);
  return active?.socketId === socketId;
}

function safeEmitRoom(roomId, event, data) {
  io.to(roomId).emit(event, data);
}

// ═══════════════════════════════════════════
// LOGIQUE DE JEU
// ═══════════════════════════════════════════

const WIN_LINES = [
  [0,1,2],[3,4,5],[6,7,8],
  [0,3,6],[1,4,7],[2,5,8],
  [0,4,8],[2,4,6]
];

function checkWin(board, symbol) {
  return WIN_LINES.find(line => line.every(i => board[i] === symbol)) || null;
}

function isBoardFull(board) {
  return board.every(c => c !== null);
}

function playMove(room, index) {
  room.board[index] = room.currentSymbol;
  room.moveCount++;

  const winLine = checkWin(room.board, room.currentSymbol);
  if (winLine) {
    room.scores[room.currentSymbol]++;
    room.active = false;
    return { result: 'win', symbol: room.currentSymbol, winLine };
  }

  if (isBoardFull(room.board)) {
    room.active = false;
    return { result: 'draw' };
  }

  // Avance le tour dans l'équipe
  room.teamIndex[room.currentSymbol] = (room.teamIndex[room.currentSymbol] + 1) % room.players[room.currentSymbol].length;
  room.currentSymbol = room.currentSymbol === 'X' ? 'O' : 'X';

  return { result: 'continue' };
}

function resetBoard(room) {
  room.board = Array(9).fill(null);
  room.currentSymbol = 'X';
  room.teamIndex = { X: 0, O: 0 };
  room.active = true;
  room.moveCount = 0;
}

function roomPublicState(room) {
  return {
    id:            room.id,
    code:          room.code,
    mode:          room.mode,
    board:         room.board,
    currentSymbol: room.currentSymbol,
    players:       room.players,
    teamIndex:     room.teamIndex,
    scores:        room.scores,
    active:        room.active,
    moveCount:     room.moveCount
  };
}

// ═══════════════════════════════════════════
// SOCKET.IO EVENTS
// ═══════════════════════════════════════════

io.on('connection', (socket) => {
  console.log(`[+] Connecté : ${socket.id}`);

  // ── SALON PRIVÉ : Créer ──
  socket.on('create_room', ({ name, mode }) => {
    mode = mode || '1v1';
    const room = createRoom(mode, 'private');

    room.players.X.push({ socketId: socket.id, name: name || 'Joueur X' });
    socketRoomMap.set(socket.id, room.id);
    socket.join(room.id);

    socket.emit('room_created', {
      roomId: room.id,
      code:   room.code,
      symbol: 'X',
      state:  roomPublicState(room)
    });

    console.log(`[Room] Créée : ${room.code} (${mode})`);
  });

  // ── SALON PRIVÉ : Rejoindre par code ──
  socket.on('join_room', ({ code, name, symbol }) => {
    const room = getRoomByCode(code);

    if (!room) {
      socket.emit('error', { message: 'Salon introuvable. Vérifie le code.' });
      return;
    }
    if (isFull(room)) {
      socket.emit('error', { message: 'Ce salon est complet.' });
      return;
    }

    const size = teamSize(room.mode);

    // Choisit le symbole : X si pas plein, sinon O
    let assignedSymbol = 'X';
    if (room.players.X.length >= size) assignedSymbol = 'O';
    else if (room.players.O.length >= size) assignedSymbol = 'X';
    else assignedSymbol = symbol === 'O' ? 'O' : (room.players.X.length < size ? 'X' : 'O');

    room.players[assignedSymbol].push({ socketId: socket.id, name: name || `Joueur ${assignedSymbol}` });
    socketRoomMap.set(socket.id, room.id);
    socket.join(room.id);

    socket.emit('room_joined', {
      roomId: room.id,
      code:   room.code,
      symbol: assignedSymbol,
      state:  roomPublicState(room)
    });

    // Notifie les autres
    socket.to(room.id).emit('player_joined', {
      name:   name || `Joueur ${assignedSymbol}`,
      symbol: assignedSymbol,
      state:  roomPublicState(room)
    });

    // Démarre si la room est pleine
    if (isFull(room)) {
      room.active = true;
      io.to(room.id).emit('game_start', { state: roomPublicState(room) });
      console.log(`[Room] Partie démarrée : ${room.code}`);
    }
  });

  // ── MATCHMAKING : Rejoindre la file ──
  socket.on('join_matchmaking', ({ name, mode }) => {
    mode = mode || '1v1';
    const size = teamSize(mode);

    // Retire de toute file existante
    _leaveAllQueues(socket.id);

    const entry = { socketId: socket.id, name: name || 'Joueur', mode };
    matchmakingQueue[mode].push(entry);

    socket.emit('matchmaking_waiting', { position: matchmakingQueue[mode].length });

    console.log(`[Queue] ${name} rejoint la file ${mode} (${matchmakingQueue[mode].length} en attente)`);

    // Tente de former une partie (2 * size joueurs nécessaires)
    _tryMatchmaking(mode);
  });

  // ── MATCHMAKING : Annuler ──
  socket.on('cancel_matchmaking', () => {
    _leaveAllQueues(socket.id);
    socket.emit('matchmaking_cancelled');
  });

  // ── JOUER UN COUP ──
  socket.on('play', ({ index }) => {
    const roomId = socketRoomMap.get(socket.id);
    const room   = rooms.get(roomId);

    if (!room || !room.active) return;
    if (room.board[index] !== null) return;
    if (!isCurrentPlayer(room, socket.id)) {
      socket.emit('error', { message: 'Ce n\'est pas ton tour.' });
      return;
    }

    const result = playMove(room, index);

    safeEmitRoom(roomId, 'move_played', {
      index,
      symbol: result.symbol || (room.currentSymbol === 'X' ? 'O' : 'X'), // symbole qui vient de jouer
      state:  roomPublicState(room),
      result
    });

    if (result.result === 'win') {
      console.log(`[Room] ${room.code} – Victoire ${result.symbol}`);
    } else if (result.result === 'draw') {
      console.log(`[Room] ${room.code} – Match nul`);
    }
  });

  // ── REJOUER ──
  socket.on('request_replay', () => {
    const roomId = socketRoomMap.get(socket.id);
    const room   = rooms.get(roomId);
    if (!room) return;

    // Demande aux deux équipes
    if (!room.replayVotes) room.replayVotes = new Set();
    room.replayVotes.add(socket.id);

    const totalPlayers = room.players.X.length + room.players.O.length;

    if (room.replayVotes.size >= totalPlayers) {
      // Tout le monde veut rejouer
      resetBoard(room);
      room.replayVotes = new Set();
      safeEmitRoom(roomId, 'game_restart', { state: roomPublicState(room) });
    } else {
      socket.to(roomId).emit('replay_requested', {
        from:  socket.id,
        votes: room.replayVotes.size,
        total: totalPlayers
      });
    }
  });

  // ── CHAT ──
  socket.on('chat_message', ({ message }) => {
    const roomId = socketRoomMap.get(socket.id);
    const room   = rooms.get(roomId);
    if (!room) return;

    const symbol = getPlayerSymbol(room, socket.id);
    const player = getActivePlayer(room, symbol || 'X');
    const name   = player?.name || 'Joueur';

    if (!message || message.trim().length === 0) return;
    const text = message.trim().substring(0, 200);

    const msg = { name, symbol, text, ts: Date.now() };
    room.chat.push(msg);
    if (room.chat.length > 50) room.chat.shift();

    safeEmitRoom(roomId, 'chat_message', msg);
  });

  // ── DÉCONNEXION ──
  socket.on('disconnect', () => {
    console.log(`[-] Déconnecté : ${socket.id}`);
    _leaveAllQueues(socket.id);

    const roomId = socketRoomMap.get(socket.id);
    if (roomId) {
      const room = rooms.get(roomId);
      if (room) {
        socket.to(roomId).emit('player_disconnected', { socketId: socket.id });
        room.active = false;

        // Supprime la room après 5 min si personne ne revient
        setTimeout(() => {
          const r = rooms.get(roomId);
          if (r) {
            const allSockets = [...r.players.X, ...r.players.O].map(p => p.socketId);
            const anyConnected = allSockets.some(id => io.sockets.sockets.has(id));
            if (!anyConnected) {
              rooms.delete(roomId);
              console.log(`[Room] Supprimée : ${r.code}`);
            }
          }
        }, 5 * 60 * 1000);
      }
      socketRoomMap.delete(socket.id);
    }
  });

  // ── RECONNEXION ──
  socket.on('reconnect_room', ({ roomId, name }) => {
    const room = rooms.get(roomId);
    if (!room) { socket.emit('error', { message: 'Salon introuvable.' }); return; }

    // Cherche le joueur par nom
    for (const sym of ['X', 'O']) {
      const idx = room.players[sym].findIndex(p => p.name === name);
      if (idx !== -1) {
        room.players[sym][idx].socketId = socket.id;
        socketRoomMap.set(socket.id, roomId);
        socket.join(roomId);
        if (!room.active && isFull(room)) room.active = true;

        socket.emit('reconnected', { symbol: sym, state: roomPublicState(room) });
        socket.to(roomId).emit('player_reconnected', { name, symbol: sym });
        return;
      }
    }
    socket.emit('error', { message: 'Joueur non trouvé dans ce salon.' });
  });
});

// ═══════════════════════════════════════════
// MATCHMAKING
// ═══════════════════════════════════════════

function _tryMatchmaking(mode) {
  const size  = teamSize(mode);
  const queue = matchmakingQueue[mode];
  const need  = size * 2; // besoin de size joueurs par équipe

  if (queue.length < need) return;

  // Prend les N premiers joueurs
  const picked = queue.splice(0, need);
  const room   = createRoom(mode, 'public');

  picked.slice(0, size).forEach(p => room.players.X.push({ socketId: p.socketId, name: p.name }));
  picked.slice(size).forEach(p => room.players.O.push({ socketId: p.socketId, name: p.name }));

  room.active = true;

  // Notifie chaque joueur et le fait rejoindre la room
  picked.forEach((p, i) => {
    const sym    = i < size ? 'X' : 'O';
    const socket = io.sockets.sockets.get(p.socketId);
    if (socket) {
      socketRoomMap.set(p.socketId, room.id);
      socket.join(room.id);
      socket.emit('matchmaking_found', {
        roomId: room.id,
        symbol: sym,
        state:  roomPublicState(room)
      });
    }
  });

  console.log(`[Matchmaking] Partie ${mode} créée : ${room.code}`);
}

function _leaveAllQueues(socketId) {
  for (const mode of Object.keys(matchmakingQueue)) {
    matchmakingQueue[mode] = matchmakingQueue[mode].filter(p => p.socketId !== socketId);
  }
}

// ═══════════════════════════════════════════
// DÉMARRAGE
// ═══════════════════════════════════════════

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🎮 Morpion Ultimate Server démarré sur le port ${PORT}`);
  console.log(`   Health check : http://localhost:${PORT}/health`);
});

// Nettoyage des rooms vieilles de plus de 2h
setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms.entries()) {
    if (now - new Date(room.createdAt).getTime() > 2 * 60 * 60 * 1000) {
      rooms.delete(id);
      console.log(`[Cleanup] Room supprimée : ${room.code}`);
    }
  }
}, 30 * 60 * 1000);
