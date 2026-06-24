/**
 * online.js – Module multijoueur en ligne pour Morpion Ultimate
 *
 * À inclure dans index.html APRÈS socket.io.min.js.
 * Gère la connexion au serveur, les salons, le matchmaking et les coups en ligne.
 *
 * Usage :
 *   Online.connect(serverUrl)
 *   Online.createRoom(name, mode)
 *   Online.joinRoom(code, name)
 *   Online.joinMatchmaking(name, mode)
 *   Online.playMove(index)
 */

'use strict';

const Online = (() => {

  let socket = null;
  let serverUrl = 'http://localhost:3001'; // Remplacé par l'URL Railway/Render en prod

  // État local de la session en ligne
  let session = {
    roomId:  null,
    code:    null,
    symbol:  null,
    name:    null,
    mode:    null,
    inQueue: false
  };

  // ─────────────────────────────────────────
  // CONNEXION
  // ─────────────────────────────────────────

  function connect(url) {
    if (url) serverUrl = url;

    // Socket.io est chargé depuis le CDN dans index.html
    if (typeof io === 'undefined') {
      console.error('Socket.io non chargé !');
      return;
    }

    socket = io(serverUrl, {
      transports:        ['websocket', 'polling'],
      reconnectionDelay: 1000,
      reconnectionAttempts: 5
    });

    socket.on('connect', () => {
      console.log('[Online] Connecté au serveur :', serverUrl);
      OnlineUI.setConnectionStatus(true);

      // Tentative de reconnexion automatique
      if (session.roomId && session.name) {
        socket.emit('reconnect_room', { roomId: session.roomId, name: session.name });
      }
    });

    socket.on('disconnect', () => {
      console.log('[Online] Déconnecté');
      OnlineUI.setConnectionStatus(false);
    });

    socket.on('connect_error', (err) => {
      console.error('[Online] Erreur de connexion :', err.message);
      OnlineUI.showError('Impossible de se connecter au serveur. Vérifiez votre connexion.');
    });

    _bindServerEvents();
  }

  function isConnected() {
    return socket?.connected || false;
  }

  // ─────────────────────────────────────────
  // ACTIONS JOUEUR
  // ─────────────────────────────────────────

  function createRoom(name, mode) {
    if (!_check()) return;
    session.name = name;
    session.mode = mode;
    socket.emit('create_room', { name, mode });
  }

  function joinRoom(code, name) {
    if (!_check()) return;
    session.name = name;
    socket.emit('join_room', { code: code.trim(), name });
  }

  function joinMatchmaking(name, mode) {
    if (!_check()) return;
    session.name   = name;
    session.mode   = mode;
    session.inQueue = true;
    socket.emit('join_matchmaking', { name, mode });
  }

  function cancelMatchmaking() {
    if (!_check()) return;
    session.inQueue = false;
    socket.emit('cancel_matchmaking');
  }

  function playMove(index) {
    if (!_check()) return;
    socket.emit('play', { index });
  }

  function requestReplay() {
    if (!_check()) return;
    socket.emit('request_replay');
  }

  function sendChat(message) {
    if (!_check()) return;
    socket.emit('chat_message', { message });
  }

  function _check() {
    if (!socket?.connected) {
      OnlineUI.showError('Non connecté au serveur.');
      return false;
    }
    return true;
  }

  // ─────────────────────────────────────────
  // ÉVÉNEMENTS SERVEUR
  // ─────────────────────────────────────────

  function _bindServerEvents() {

    // ── Salon créé ──
    socket.on('room_created', ({ roomId, code, symbol, state }) => {
      session.roomId = roomId;
      session.code   = code;
      session.symbol = symbol;
      OnlineUI.showWaitingRoom(code, symbol, state);
    });

    // ── Salon rejoint ──
    socket.on('room_joined', ({ roomId, code, symbol, state }) => {
      session.roomId = roomId;
      session.code   = code;
      session.symbol = symbol;
      OnlineUI.showWaitingRoom(code, symbol, state);
    });

    // ── Un joueur a rejoint ──
    socket.on('player_joined', ({ name, symbol, state }) => {
      OnlineUI.updateWaitingRoom(state);
    });

    // ── Partie commence ──
    socket.on('game_start', ({ state }) => {
      session.mode = state.mode;
      OnlineUI.startOnlineGame(state, session);
    });

    // ── Matchmaking : en attente ──
    socket.on('matchmaking_waiting', ({ position }) => {
      OnlineUI.showMatchmakingWaiting(position);
    });

    // ── Matchmaking : partie trouvée ──
    socket.on('matchmaking_found', ({ roomId, symbol, state }) => {
      session.roomId  = roomId;
      session.code    = state.code;
      session.symbol  = symbol;
      session.mode    = state.mode;
      session.inQueue = false;
      OnlineUI.startOnlineGame(state, session);
    });

    // ── Matchmaking annulé ──
    socket.on('matchmaking_cancelled', () => {
      session.inQueue = false;
      OnlineUI.showMatchmakingCancelled();
    });

    // ── Coup joué ──
    socket.on('move_played', ({ index, symbol, state, result }) => {
      OnlineUI.applyMove(index, symbol, state, result, session);
    });

    // ── Rejouer ──
    socket.on('game_restart', ({ state }) => {
      OnlineUI.restartOnlineGame(state, session);
    });

    socket.on('replay_requested', ({ votes, total }) => {
      OnlineUI.showReplayRequest(votes, total);
    });

    // ── Déconnexion d'un joueur ──
    socket.on('player_disconnected', ({ socketId }) => {
      OnlineUI.showPlayerDisconnected();
    });

    // ── Reconnexion ──
    socket.on('reconnected', ({ symbol, state }) => {
      session.symbol = symbol;
      OnlineUI.startOnlineGame(state, session);
    });

    socket.on('player_reconnected', ({ name, symbol }) => {
      OnlineUI.showPlayerReconnected(name);
    });

    // ── Chat ──
    socket.on('chat_message', (msg) => {
      OnlineUI.appendChatMessage(msg, session.symbol);
    });

    // ── Erreurs ──
    socket.on('error', ({ message }) => {
      OnlineUI.showError(message);
    });
  }

  function getSession() { return { ...session }; }

  return {
    connect, isConnected,
    createRoom, joinRoom,
    joinMatchmaking, cancelMatchmaking,
    playMove, requestReplay, sendChat,
    getSession
  };
})();

window.Online = Online;
