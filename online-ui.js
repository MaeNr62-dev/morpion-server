/**
 * online-ui.js – Interface utilisateur du mode multijoueur en ligne
 * À intégrer dans le projet Morpion Ultimate (côté client).
 *
 * Gère :
 *   - L'écran de connexion en ligne (créer/rejoindre/matchmaking)
 *   - La salle d'attente avec code
 *   - La synchronisation du plateau avec le serveur
 *   - Le chat en jeu
 *   - Les notifications (déconnexion, reconnexion, replay)
 */

'use strict';

const OnlineUI = (() => {

  // URL du serveur (à modifier avec ton URL Railway/Render)
  const SERVER_URL = window.MORPION_SERVER_URL || 'https://TON-SERVEUR.railway.app';

  // ─────────────────────────────────────────
  // INIT – appelé au chargement
  // ─────────────────────────────────────────
  function init() {
    _buildOnlineScreen();
    _buildOnlineModal();
    _buildChatWidget();

    // Connecte au serveur automatiquement
    Online.connect(SERVER_URL);
  }

  // ─────────────────────────────────────────
  // CONSTRUCTION DU DOM
  // ─────────────────────────────────────────

  function _buildOnlineScreen() {
    // Ajoute un bouton "En ligne" dans la grille des modes
    const modeGrid = document.querySelector('.mode-grid');
    if (!modeGrid || document.querySelector('[data-mode="online"]')) return;

    const btn = document.createElement('button');
    btn.className = 'mode-btn mode-btn-online';
    btn.dataset.mode = 'online';
    btn.innerHTML = '🌐 En ligne';
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      openOnlineModal();
      Sound.select();
    });
    modeGrid.appendChild(btn);
  }

  function _buildOnlineModal() {
    if (document.getElementById('modal-online')) return;

    const modal = document.createElement('div');
    modal.id = 'modal-online';
    modal.className = 'modal hidden';
    modal.innerHTML = `
      <div class="modal-card online-card">
        <div class="modal-header">
          <h2>🌐 Multijoueur en ligne</h2>
          <button class="modal-close" id="online-close-btn">✕</button>
        </div>

        <!-- Statut connexion -->
        <div id="online-status" class="online-status offline">
          <span class="status-dot"></span>
          <span class="status-text">Connexion au serveur…</span>
        </div>

        <!-- Onglets -->
        <div class="avatar-tabs online-tabs">
          <button class="avatar-tab active" data-otab="create">➕ Créer</button>
          <button class="avatar-tab" data-otab="join">🔑 Rejoindre</button>
          <button class="avatar-tab" data-otab="matchmaking">🎯 Matchmaking</button>
        </div>

        <!-- Créer un salon -->
        <div id="otab-create" class="avatar-tab-content active">
          <div class="online-form">
            <input type="text" id="online-name-create" placeholder="Ton pseudo" maxlength="20" />
            <label class="form-label mt-12">Mode de jeu</label>
            <div class="difficulty-grid">
              <button class="diff-btn active" data-omode="1v1">👥 1v1</button>
              <button class="diff-btn" data-omode="2v2">👥👥 2v2</button>
              <button class="diff-btn" data-omode="3v3">🏟️ 3v3</button>
              <button class="diff-btn" data-omode="4v4">🏟️🏟️ 4v4</button>
            </div>
            <button id="btn-create-room" class="btn-primary mt-12" style="width:100%">
              ➕ Créer le salon
            </button>
          </div>
        </div>

        <!-- Rejoindre par code -->
        <div id="otab-join" class="avatar-tab-content hidden">
          <div class="online-form">
            <input type="text" id="online-name-join" placeholder="Ton pseudo" maxlength="20" />
            <input type="text" id="online-code" placeholder="Code du salon (6 chiffres)"
                   maxlength="6" pattern="[0-9]*" inputmode="numeric" class="code-input" />
            <button id="btn-join-room" class="btn-primary mt-12" style="width:100%">
              🔑 Rejoindre
            </button>
          </div>
        </div>

        <!-- Matchmaking -->
        <div id="otab-matchmaking" class="avatar-tab-content hidden">
          <div class="online-form">
            <input type="text" id="online-name-mm" placeholder="Ton pseudo" maxlength="20" />
            <label class="form-label mt-12">Mode de jeu</label>
            <div class="difficulty-grid">
              <button class="diff-btn active" data-mmmode="1v1">👥 1v1</button>
              <button class="diff-btn" data-mmmode="2v2">👥👥 2v2</button>
              <button class="diff-btn" data-mmmode="3v3">🏟️ 3v3</button>
              <button class="diff-btn" data-mmmode="4v4">🏟️🏟️ 4v4</button>
            </div>
            <button id="btn-join-mm" class="btn-primary mt-12" style="width:100%">
              🎯 Trouver une partie
            </button>
            <div id="mm-status" class="mm-status hidden">
              <div class="mm-spinner"></div>
              <span id="mm-status-text">Recherche en cours…</span>
              <button id="btn-cancel-mm" class="btn-ghost mt-8">Annuler</button>
            </div>
          </div>
        </div>

        <!-- Salle d'attente -->
        <div id="online-waiting" class="online-waiting hidden">
          <div class="waiting-code-wrap">
            <p>Code du salon :</p>
            <div class="waiting-code" id="waiting-code-display">------</div>
            <button id="btn-copy-code" class="btn-secondary">📋 Copier</button>
          </div>
          <p class="waiting-hint">Partage ce code avec tes amis pour qu'ils te rejoignent.</p>
          <div id="waiting-players" class="waiting-players"></div>
        </div>

        <!-- Erreur -->
        <div id="online-error" class="online-error hidden"></div>
      </div>
    `;
    document.body.appendChild(modal);
    _bindOnlineModalEvents(modal);
  }

  function _buildChatWidget() {
    if (document.getElementById('chat-widget')) return;

    const widget = document.createElement('div');
    widget.id = 'chat-widget';
    widget.className = 'chat-widget hidden';
    widget.innerHTML = `
      <div class="chat-header" id="chat-toggle">
        💬 Chat <span id="chat-unread" class="chat-unread hidden">0</span>
      </div>
      <div class="chat-body hidden" id="chat-body">
        <div id="chat-messages" class="chat-messages"></div>
        <div class="chat-input-row">
          <input type="text" id="chat-input" placeholder="Message…" maxlength="200" />
          <button id="chat-send" class="btn-primary">➤</button>
        </div>
      </div>
    `;
    document.body.appendChild(widget);

    document.getElementById('chat-toggle').addEventListener('click', () => {
      const body = document.getElementById('chat-body');
      body.classList.toggle('hidden');
      document.getElementById('chat-unread').classList.add('hidden');
      document.getElementById('chat-unread').textContent = '0';
    });

    document.getElementById('chat-send').addEventListener('click', _sendChat);
    document.getElementById('chat-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') _sendChat();
    });
  }

  function _sendChat() {
    const input = document.getElementById('chat-input');
    const msg   = input?.value?.trim();
    if (msg) { Online.sendChat(msg); input.value = ''; }
  }

  let selectedCreateMode = '1v1';
  let selectedMMMode     = '1v1';

  function _bindOnlineModalEvents(modal) {
    // Fermeture
    document.getElementById('online-close-btn').addEventListener('click', closeOnlineModal);
    modal.addEventListener('click', e => { if (e.target === modal) closeOnlineModal(); });

    // Onglets
    modal.querySelectorAll('.avatar-tab[data-otab]').forEach(tab => {
      tab.addEventListener('click', () => {
        modal.querySelectorAll('.avatar-tab[data-otab]').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        modal.querySelectorAll('.avatar-tab-content').forEach(c => c.classList.add('hidden'));
        const content = document.getElementById(`otab-${tab.dataset.otab}`);
        if (content) { content.classList.remove('hidden'); content.classList.add('active'); }
      });
    });

    // Modes créer
    modal.querySelectorAll('[data-omode]').forEach(btn => {
      btn.addEventListener('click', () => {
        modal.querySelectorAll('[data-omode]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedCreateMode = btn.dataset.omode;
      });
    });

    // Modes matchmaking
    modal.querySelectorAll('[data-mmmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        modal.querySelectorAll('[data-mmmode]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedMMMode = btn.dataset.mmmode;
      });
    });

    // Créer salon
    document.getElementById('btn-create-room').addEventListener('click', () => {
      const name = document.getElementById('online-name-create').value.trim() || 'Joueur';
      Online.createRoom(name, selectedCreateMode);
    });

    // Rejoindre par code
    document.getElementById('btn-join-room').addEventListener('click', () => {
      const name = document.getElementById('online-name-join').value.trim() || 'Joueur';
      const code = document.getElementById('online-code').value.trim();
      if (!code || code.length !== 6) { showError('Entre un code à 6 chiffres.'); return; }
      Online.joinRoom(code, name);
    });

    // Matchmaking
    document.getElementById('btn-join-mm').addEventListener('click', () => {
      const name = document.getElementById('online-name-mm').value.trim() || 'Joueur';
      Online.joinMatchmaking(name, selectedMMMode);
      document.getElementById('mm-status').classList.remove('hidden');
      document.getElementById('btn-join-mm').classList.add('hidden');
    });

    document.getElementById('btn-cancel-mm').addEventListener('click', () => {
      Online.cancelMatchmaking();
      document.getElementById('mm-status').classList.add('hidden');
      document.getElementById('btn-join-mm').classList.remove('hidden');
    });

    // Copier le code
    document.getElementById('btn-copy-code').addEventListener('click', () => {
      const code = document.getElementById('waiting-code-display').textContent;
      navigator.clipboard?.writeText(code).then(() => {
        document.getElementById('btn-copy-code').textContent = '✅ Copié !';
        setTimeout(() => { document.getElementById('btn-copy-code').textContent = '📋 Copier'; }, 2000);
      });
    });
  }

  // ─────────────────────────────────────────
  // API PUBLIQUE (appelée par online.js)
  // ─────────────────────────────────────────

  function openOnlineModal() {
    document.getElementById('modal-online')?.classList.remove('hidden');
  }

  function closeOnlineModal() {
    document.getElementById('modal-online')?.classList.add('hidden');
  }

  function setConnectionStatus(connected) {
    const el = document.getElementById('online-status');
    if (!el) return;
    el.className = `online-status ${connected ? 'online' : 'offline'}`;
    el.querySelector('.status-text').textContent = connected ? 'Connecté au serveur' : 'Déconnecté';
  }

  function showWaitingRoom(code, symbol, state) {
    document.getElementById('online-waiting')?.classList.remove('hidden');
    document.querySelectorAll('#otab-create, #otab-join, #otab-matchmaking').forEach(e => e.classList.add('hidden'));
    document.getElementById('waiting-code-display').textContent = code;
    updateWaitingRoom(state);
  }

  function updateWaitingRoom(state) {
    const el = document.getElementById('waiting-players');
    if (!el) return;
    const all = [...(state.players.X || []), ...(state.players.O || [])];
    el.innerHTML = all.map(p => `
      <div class="waiting-player">
        <span class="symbol ${p.symbol?.toLowerCase() || ''}">${p.symbol === 'X' ? '✕' : '○'}</span>
        ${p.name}
      </div>
    `).join('') || '<p class="waiting-hint">En attente de joueurs…</p>';
  }

  function showMatchmakingWaiting(position) {
    const el = document.getElementById('mm-status-text');
    if (el) el.textContent = `Recherche en cours… (${position} en attente)`;
  }

  function showMatchmakingCancelled() {
    document.getElementById('mm-status')?.classList.add('hidden');
    document.getElementById('btn-join-mm')?.classList.remove('hidden');
  }

  function startOnlineGame(state, session) {
    closeOnlineModal();
    document.getElementById('chat-widget')?.classList.remove('hidden');

    // Lance le jeu via Game avec les infos de la room
    const namesX = state.players.X.map(p => p.name);
    const namesY = state.players.O.map(p => p.name);

    // Marque la session comme en ligne pour bloquer les coups hors tour
    window._onlineSession = session;
    window._onlineActive  = true;

    Game.startGame({
      mode:    state.mode,
      namesX,
      namesO:  namesY,
      online:  true,
      onlineSymbol: session.symbol
    });

    _syncBoard(state);
    _updateOnlineScorebar(state, session);
  }

  function applyMove(index, symbol, state, result, session) {
    _syncBoard(state);
    _updateOnlineScorebar(state, session);

    if (result.result === 'win') {
      Sound.win();
      UI.highlightWinLine(result.winLine);
      UI.triggerConfetti();
      const winnerTeam = state.players[result.symbol];
      const winnerName = winnerTeam.map(p => p.name).join(' & ');
      UI.showResultModal('win', winnerName, result.symbol);
      _showOnlineReplayBtn();
    } else if (result.result === 'draw') {
      Sound.draw();
      UI.markDrawBoard();
      UI.showResultModal('draw', null, null);
      _showOnlineReplayBtn();
    } else {
      Sound.click();
      // Met à jour le label du tour
      const active = state.players[state.currentSymbol];
      const idx    = state.teamIndex[state.currentSymbol];
      const name   = active[idx % active.length]?.name || state.currentSymbol;
      UI.updateTurnLabel(name + (state.currentSymbol === session.symbol ? ' (toi)' : ''));
    }
  }

  function restartOnlineGame(state, session) {
    UI.hideResultModal();
    _syncBoard(state);
    _updateOnlineScorebar(state, session);
  }

  function _syncBoard(state) {
    // Recrée le plateau depuis l'état serveur
    const board = state.board;
    const boardEl = document.getElementById('board');
    if (!boardEl) return;

    boardEl.innerHTML = '';
    boardEl.classList.remove('draw');

    board.forEach((val, i) => {
      const cell = document.createElement('div');
      cell.className = 'cell';
      if (val) {
        cell.classList.add('played', `cell-${val.toLowerCase()}`);
        const av = window.Avatar?.getAvatar(val);
        if (av?.type === 'photo') {
          const img = document.createElement('img');
          img.src = av.value;
          img.style.cssText = 'width:72%;height:72%;border-radius:50%;object-fit:cover;';
          cell.appendChild(img);
        } else {
          cell.textContent = val === 'X' ? '✕' : '○';
        }
      }
      cell.addEventListener('click', () => _onCellClick(i, state));
      boardEl.appendChild(cell);
    });
  }

  function _onCellClick(index, state) {
    const session = window._onlineSession;
    if (!session || !window._onlineActive) return;
    if (state.board[index] !== null) { Sound.error(); return; }
    if (state.currentSymbol !== session.symbol) {
      Sound.error();
      UI.updateTurnLabel('Ce n\'est pas ton tour !');
      return;
    }
    Online.playMove(index);
  }

  function _updateOnlineScorebar(state, session) {
    const xName = state.players.X.map(p => p.name).join(' & ');
    const oName = state.players.O.map(p => p.name).join(' & ');
    const scoreXName = document.getElementById('score-x-name');
    const scoreOName = document.getElementById('score-o-name');
    const scoreXVal  = document.getElementById('score-x-val');
    const scoreOVal  = document.getElementById('score-o-val');
    if (scoreXName) scoreXName.textContent = xName;
    if (scoreOName) scoreOName.textContent = oName;
    if (scoreXVal)  scoreXVal.textContent  = state.scores.X;
    if (scoreOVal)  scoreOVal.textContent  = state.scores.O;

    const active = state.players[state.currentSymbol];
    const idx    = state.teamIndex?.[state.currentSymbol] || 0;
    const name   = active?.[idx % (active.length || 1)]?.name || state.currentSymbol;
    const isMe   = state.currentSymbol === session?.symbol;
    UI.updateTurnLabel(`${name}${isMe ? ' (toi)' : ''}`);
  }

  function _showOnlineReplayBtn() {
    window._onlineActive = false;
    const resultReplay = document.getElementById('result-replay');
    if (resultReplay) {
      resultReplay.textContent = '🔁 Proposer Revanche';
      resultReplay.onclick = () => {
        Online.requestReplay();
        resultReplay.textContent = '⏳ En attente…';
        resultReplay.disabled = true;
      };
    }
  }

  function showReplayRequest(votes, total) {
    UI.updateTurnLabel ? UI.updateTurnLabel(`Revanche : ${votes}/${total} votes`) : null;
  }

  function showPlayerDisconnected() {
    showError('⚠️ Un joueur s\'est déconnecté. En attente de reconnexion…');
    window._onlineActive = false;
  }

  function showPlayerReconnected(name) {
    showError(''); // efface l'erreur
    window._onlineActive = true;
  }

  function showError(msg) {
    const el = document.getElementById('online-error');
    if (!el) return;
    if (!msg) { el.classList.add('hidden'); el.textContent = ''; return; }
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function appendChatMessage(msg, mySymbol) {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    const div = document.createElement('div');
    div.className = `chat-msg ${msg.symbol === mySymbol ? 'mine' : 'theirs'}`;
    div.innerHTML = `<span class="chat-author">${msg.name}</span> ${msg.text}`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;

    // Badge non-lu si chat fermé
    const body = document.getElementById('chat-body');
    if (body?.classList.contains('hidden')) {
      const badge = document.getElementById('chat-unread');
      const count = parseInt(badge?.textContent || '0') + 1;
      if (badge) { badge.textContent = count; badge.classList.remove('hidden'); }
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    openOnlineModal, closeOnlineModal,
    setConnectionStatus,
    showWaitingRoom, updateWaitingRoom,
    showMatchmakingWaiting, showMatchmakingCancelled,
    startOnlineGame, applyMove, restartOnlineGame,
    showReplayRequest,
    showPlayerDisconnected, showPlayerReconnected,
    showError, appendChatMessage
  };
})();

window.OnlineUI = OnlineUI;
