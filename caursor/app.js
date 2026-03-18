const STATE = {
  currentUser: null,  // { id, name }
  debates: {},        // id -> debate object
  currentDebateId: null,
};

// =====================================================
// UTILS
// =====================================================
function uid() { return Math.random().toString(36).slice(2,10); }
function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({length:4}, () => chars[Math.floor(Math.random()*chars.length)]).join('');
}
function showToast(msg, type='') {
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  document.getElementById('toast-container').appendChild(t);
  setTimeout(() => t.remove(), 3000);
}
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + name).classList.add('active');
  if (name === 'home') renderHome();
}

// =====================================================
// USER SETUP
// =====================================================
function ensureUser(name) {
  if (!name || !name.trim()) return false;
  if (!STATE.currentUser) {
    STATE.currentUser = { id: uid(), name: name.trim() };
  } else {
    STATE.currentUser.name = name.trim();
  }
  document.getElementById('user-name-display').textContent = STATE.currentUser.name;
  return true;
}

// =====================================================
// MODE SELECT
// =====================================================
let selectedMode = 'friend';
function selectMode(m) {
  selectedMode = m;
  document.getElementById('mode-friend').classList.toggle('active', m === 'friend');
  document.getElementById('mode-online').classList.toggle('active', m === 'online');
  document.getElementById('player-count-group').style.display = m === 'friend' ? 'block' : 'none';
  document.getElementById('mode-desc').textContent = m === 'friend'
    ? '招待コードを生成して友達を招待します。主催者がいつでも開始できます。'
    : '現在オンラインの人とランダムにマッチングします（デモ用:AIが相手を担当）。';
}

// =====================================================
// CREATE MODAL
// =====================================================
function openCreateModal() {
  document.getElementById('create-modal').classList.add('open');
  selectMode('friend');
}
function closeCreateModal() {
  document.getElementById('create-modal').classList.remove('open');
}

function createDebate() {
  const name = document.getElementById('create-name').value.trim();
  const topic = document.getElementById('create-topic').value.trim();
  if (!name) return showToast('ニックネームを入力してください', 'error');
  if (!topic) return showToast('お題を入力してください', 'error');
  if (!ensureUser(name)) return;

  const mode = selectedMode;
  const teamSize = parseInt(document.getElementById('team-size').value);

  if (mode === 'online') {
    // Online mode: auto-match with simulated opponent
    const id = uid();
    const code = genCode();
    const side = Math.random() < 0.5 ? 'pro' : 'con';
    const opponentSide = side === 'pro' ? 'con' : 'pro';
    const opponent = { id: uid(), name: 'オンラインユーザー', side: opponentSide, isBot: true };
    const me = { ...STATE.currentUser, side };

    const debate = {
      id, code, topic, mode: 'online',
      teamSize: 1, status: 'live',
      isPublic: false,
      hostId: STATE.currentUser.id,
      participants: [me, opponent],
      messages: [],
      votes: { pro: 0, con: 0 },
      votedUsers: [],
      turn: 'pro',
      turnIndex: 0,
      createdAt: Date.now(),
    };
    STATE.debates[id] = debate;
    STATE.currentDebateId = id;
    closeCreateModal();
    showPage('debate');
    renderDebatePage(id);
    addSystemMsg(id, `ディベート開始！お題:「${topic}」`);
    addSystemMsg(id, `あなたは${side === 'pro' ? '賛成派 PRO ✦' : '反対派 CON ✕'}です`);
    if (side !== 'pro') scheduleBot(id);
    showToast('マッチング完了！', 'success');
  } else {
    // Friend mode: create room, show waiting room
    const id = uid();
    const code = genCode();
    const side = Math.random() < 0.5 ? 'pro' : 'con';
    const me = { ...STATE.currentUser, side };

    const debate = {
      id, code, topic, mode: 'friend',
      teamSize,
      status: 'waiting',
      isPublic: false,
      hostId: STATE.currentUser.id,
      participants: [me],
      messages: [],
      votes: { pro: 0, con: 0 },
      votedUsers: [],
      turn: 'pro',
      turnIndex: 0,
      createdAt: Date.now(),
    };
    STATE.debates[id] = debate;
    STATE.currentDebateId = id;
    closeCreateModal();
    renderWaitingRoom(id);
    showPage('waiting');
    showToast('ルームを作成しました！', 'success');
  }
}

// =====================================================
// WAITING ROOM
// =====================================================
function renderWaitingRoom(id) {
  const d = STATE.debates[id];
  document.getElementById('waiting-topic').textContent = d.topic;
  document.getElementById('waiting-code').textContent = d.code;
  document.getElementById('publish-btn').textContent = d.isPublic ? '✓ 公開中' : '公開する';
  renderWaitingParticipants(id);
  updateStartButton(id);
}

function renderWaitingParticipants(id) {
  const d = STATE.debates[id];
  const list = document.getElementById('waiting-participants');
  list.innerHTML = d.participants.map(p => `
    <div class="waiting-item">
      <div class="avatar ${p.side === 'pro' ? 'avatar-pro' : 'avatar-con'}">${p.name.slice(0,1).toUpperCase()}</div>
      <span>${p.name}</span>
      <span style="margin-left:auto;font-size:11px;font-weight:700;color:${p.side === 'pro' ? 'var(--accent)' : 'var(--con)'}">${p.side === 'pro' ? 'PRO' : 'CON'}</span>
    </div>
  `).join('');
}

function updateStartButton(id) {
  const d = STATE.debates[id];
  const needed = d.teamSize * 2;
  const current = d.participants.length;
  const btn = document.getElementById('start-btn');
  btn.disabled = current < needed;
  btn.textContent = current < needed ? `開始（あと${needed-current}人待ち）` : 'ディベートを開始';
}

function togglePublic() {
  const d = STATE.debates[STATE.currentDebateId];
  d.isPublic = !d.isPublic;
  document.getElementById('publish-btn').textContent = d.isPublic ? '✓ 公開中' : '公開する';
  showToast(d.isPublic ? '公開しました' : '非公開にしました', d.isPublic ? 'success' : '');
}

function startDebate() {
  const id = STATE.currentDebateId;
  const d = STATE.debates[id];
  d.status = 'live';
  showPage('debate');
  renderDebatePage(id);
  addSystemMsg(id, `ディベート開始！お題:「${d.topic}」`);
  d.participants.forEach(p => {
    addSystemMsg(id, `${p.name} → ${p.side === 'pro' ? '賛成派 PRO' : '反対派 CON'}`);
  });
}

// =====================================================
// JOIN ROOM
// =====================================================
function joinRoom() {
  const code = document.getElementById('join-code-input').value.trim().toUpperCase();
  if (!code || code.length !== 4) return showToast('コードを入力してください', 'error');
  if (!STATE.currentUser) return showToast('名前が設定されていません', 'error');

  const debate = Object.values(STATE.debates).find(d => d.code === code);
  if (!debate) return showToast('コードが見つかりません', 'error');
  if (debate.status !== 'waiting') return showToast('このルームはすでに開始済みです', 'error');

  const name = STATE.currentUser.name;
  const needed = debate.teamSize * 2;
  if (debate.participants.length >= needed) return showToast('定員に達しています', 'error');
  if (debate.participants.find(p => p.id === STATE.currentUser.id)) return showToast('すでに参加しています', 'error');

  // Assign side to balance teams
  const proCount = debate.participants.filter(p => p.side === 'pro').length;
  const conCount = debate.participants.filter(p => p.side === 'con').length;
  const side = proCount <= conCount ? 'pro' : 'con';

  debate.participants.push({ ...STATE.currentUser, side });
  STATE.currentDebateId = debate.id;

  // Update waiting room if host is on that page
  renderWaitingParticipants(debate.id);
  updateStartButton(debate.id);

  showPage('debate');
  renderDebatePage(debate.id);
  addSystemMsg(debate.id, `${name} が参加しました`);
  showToast(`参加しました！あなたは${side === 'pro' ? '賛成派 PRO' : '反対派 CON'}です`, 'success');
}

// =====================================================
// DEBATE PAGE
// =====================================================
function renderDebatePage(id) {
  const d = STATE.debates[id];
  document.getElementById('sidebar-topic').textContent = d.topic;
  renderTeams(id);
  renderInputSection(id);
  renderTurnIndicator(id);
  renderVotes(id);
  renderMessages(id);

  // Host controls
  const hc = document.getElementById('host-controls');
  if (d.hostId === STATE.currentUser.id && d.status === 'live') {
    hc.innerHTML = `
      <button class="btn btn-ghost btn-sm" onclick="endDebateHost()">ディベート終了</button>
      ${!d.isPublic ? `<button class="btn btn-ghost btn-sm" onclick="publishDebate('${id}')">公開する</button>` : '<span style="font-size:12px;color:var(--accent)">✓ 公開中</span>'}
    `;
  } else { hc.innerHTML = ''; }
}

function renderTeams(id) {
  const d = STATE.debates[id];
  const pros = d.participants.filter(p => p.side === 'pro');
  const cons = d.participants.filter(p => p.side === 'con');
  const me = STATE.currentUser;

  document.getElementById('team-pro-list').innerHTML = pros.map(p => `
    <div class="team-member">
      <div class="avatar avatar-pro">${p.name.slice(0,1).toUpperCase()}</div>
      <span style="font-size:13px">${p.name}</span>
      ${p.id === me.id ? '<span class="my-tag">あなた</span>' : ''}
    </div>
  `).join('') || '<div style="font-size:12px;color:var(--text3);padding:6px 0">なし</div>';

  document.getElementById('team-con-list').innerHTML = cons.map(p => `
    <div class="team-member">
      <div class="avatar avatar-con">${p.name.slice(0,1).toUpperCase()}</div>
      <span style="font-size:13px">${p.name}</span>
      ${p.id === me.id ? '<span class="my-tag">あなた</span>' : ''}
    </div>
  `).join('') || '<div style="font-size:12px;color:var(--text3);padding:6px 0">なし</div>';
}

function renderTurnIndicator(id) {
  const d = STATE.debates[id];
  const el = document.getElementById('turn-indicator');
  if (d.status === 'voting' || d.status === 'closed') {
    el.innerHTML = `<span style="color:var(--accent);font-weight:700">${d.status === 'voting' ? '投票受付中' : 'ディベート終了'}</span>`;
    return;
  }
  const turnPlayers = d.participants.filter(p => p.side === d.turn);
  const idx = d.turnIndex % turnPlayers.length;
  const current = turnPlayers[idx];
  const isMe = current && current.id === STATE.currentUser.id;
  el.innerHTML = `
    現在: <span class="turn-name ${d.turn}">${d.turn === 'pro' ? '賛成派 PRO' : '反対派 CON'}</span>
    &nbsp;—&nbsp; ${current ? current.name : '?'}
    ${isMe ? ' <span style="background:rgba(232,245,66,0.15);color:var(--accent);font-size:11px;padding:2px 8px;border-radius:10px;font-weight:700">あなたのターン</span>' : ''}
  `;
}

function renderInputSection(id) {
  const d = STATE.debates[id];
  const me = STATE.currentUser;
  const mySide = d.participants.find(p => p.id === me.id)?.side;
  const section = document.getElementById('input-section');

  // Voting mode
  if (d.status === 'voting') {
    const hasVoted = d.votedUsers.includes(me.id);
    section.innerHTML = `
      <div class="vote-panel">
        <div class="vote-panel-title">どちらの意見が優れていましたか？</div>
        ${hasVoted ? `<div style="text-align:center;font-size:13px;color:var(--text2);padding:12px">投票済みです ✓</div>`
        : `<div class="vote-buttons">
          <button class="vote-btn pro-btn" onclick="vote('${id}','pro')">賛成派 PRO に投票</button>
          <button class="vote-btn con-btn" onclick="vote('${id}','con')">反対派 CON に投票</button>
        </div>`}
      </div>
    `;
    return;
  }

  if (d.status === 'closed') {
    section.innerHTML = `<div class="not-your-turn">ディベートは終了しました</div>`;
    return;
  }

  if (!mySide) {
    section.innerHTML = `<div class="not-your-turn">観戦中です</div>`;
    return;
  }

  // Check if my turn
  const turnPlayers = d.participants.filter(p => p.side === d.turn);
  const idx = d.turnIndex % turnPlayers.length;
  const current = turnPlayers[idx];
  const isMyTurn = current && current.id === me.id;

  if (!isMyTurn) {
    const other = d.turn === 'pro' ? '賛成派 PRO' : '反対派 CON';
    section.innerHTML = `<div class="not-your-turn">${other} のターンです。お待ちください…</div>`;
    return;
  }

  section.innerHTML = `
    <div class="chat-input-area">
      <div class="chat-input-row">
        <textarea class="chat-textarea" id="chat-input" placeholder="あなたの意見を入力…" rows="2"
          onkeydown="handleChatKey(event,'${id}')"></textarea>
        <button class="btn btn-primary" onclick="sendMessage('${id}')">送信</button>
      </div>
    </div>
  `;
  setTimeout(() => document.getElementById('chat-input')?.focus(), 50);
}

function handleChatKey(e, id) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(id); }
}

function sendMessage(id) {
  const d = STATE.debates[id];
  const input = document.getElementById('chat-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;

  const me = STATE.currentUser;
  const mySide = d.participants.find(p => p.id === me.id)?.side;
  d.messages.push({
    id: uid(), senderId: me.id, senderName: me.name,
    side: mySide, text, time: Date.now()
  });

  // Advance turn
  advanceTurn(id);
  input.value = '';
  renderMessages(id);
  renderInputSection(id);
  renderTurnIndicator(id);

  // Bot response
  const nextTurnPlayers = d.participants.filter(p => p.side === d.turn);
  const nextIdx = d.turnIndex % nextTurnPlayers.length;
  const nextPlayer = nextTurnPlayers[nextIdx];
  if (nextPlayer && nextPlayer.isBot) {
    scheduleBot(id);
  }
}

function advanceTurn(id) {
  const d = STATE.debates[id];
  d.turn = d.turn === 'pro' ? 'con' : 'pro';
  d.turnIndex++;
}

function addSystemMsg(id, text) {
  STATE.debates[id].messages.push({ type: 'system', text, time: Date.now() });
  if (STATE.currentDebateId === id) renderMessages(id);
}

function renderMessages(id) {
  const d = STATE.debates[id];
  const area = document.getElementById('chat-area');
  if (!area) return;
  const me = STATE.currentUser;

  area.innerHTML = d.messages.map(msg => {
    if (msg.type === 'system') {
      return `<div class="chat-system">${msg.text}</div>`;
    }
    const isMine = msg.senderId === me.id;
    const time = new Date(msg.time).toLocaleTimeString('ja-JP', { hour:'2-digit', minute:'2-digit' });
    return `
      <div class="message ${msg.side} ${isMine ? 'mine' : ''}">
        <div class="msg-meta">
          <span class="msg-side-badge ${msg.side}">${msg.side === 'pro' ? 'PRO' : 'CON'}</span>
          <span>${msg.senderName}</span>
          <span>${time}</span>
        </div>
        <div class="msg-bubble">${escHtml(msg.text)}</div>
      </div>
    `;
  }).join('');
  area.scrollTop = area.scrollHeight;
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>');
}

function renderVotes(id) {
  const d = STATE.debates[id];
  const total = d.votes.pro + d.votes.con || 1;
  document.getElementById('vote-pro-count').textContent = `PRO ${d.votes.pro}票`;
  document.getElementById('vote-con-count').textContent = `CON ${d.votes.con}票`;
  document.getElementById('vote-bar-pro').style.width = (d.votes.pro / total * 100) + '%';
  document.getElementById('vote-bar-con').style.width = (d.votes.con / total * 100) + '%';
}

function vote(id, side) {
  const d = STATE.debates[id];
  const me = STATE.currentUser;
  if (d.votedUsers.includes(me.id)) return showToast('すでに投票しています', 'error');
  d.votes[side]++;
  d.votedUsers.push(me.id);
  renderVotes(id);
  renderInputSection(id);
  showToast(`${side === 'pro' ? '賛成派 PRO' : '反対派 CON'} に投票しました！`, 'success');
}

function endDebateHost() {
  const id = STATE.currentDebateId;
  const d = STATE.debates[id];
  d.status = 'voting';
  addSystemMsg(id, '⚑ ディベート終了 — 投票を開始します');
  renderDebatePage(id);
  showToast('ディベートを終了し、投票を開始しました', 'success');
}

function publishDebate(id) {
  STATE.debates[id].isPublic = true;
  renderDebatePage(id);
  showToast('ディベートを公開しました', 'success');
}

function exitDebate() {
  STATE.currentDebateId = null;
  showPage('home');
}

// =====================================================
// BOT (simulates opponent in online mode)
// =====================================================
const BOT_REPLIES = {
  pro: [
    "その主張には根拠が不足しています。データを示してください。",
    "歴史的な事例を見ても、賛成側の立場は明らかに合理的です。",
    "反対派の論点は感情論に過ぎません。事実を直視しましょう。",
    "多くの専門家もこの立場を支持しています。無視できない証拠です。",
    "長期的な視点で考えると、賛成側の主張の方が社会に利益をもたらします。",
  ],
  con: [
    "賛成派の主張には重大な矛盾が含まれています。再考を求めます。",
    "短期的なメリットだけを見て、長期的なリスクを無視しています。",
    "倫理的な観点から、この立場は受け入れられません。",
    "実際の現場では、反対派の懸念が現実に起きています。",
    "その論理を適用すれば、さらに深刻な問題が生じます。",
  ]
};

function scheduleBot(id) {
  const delay = 1500 + Math.random() * 2000;
  setTimeout(() => {
    const d = STATE.debates[id];
    if (!d || d.status !== 'live') return;
    const bot = d.participants.find(p => p.isBot);
    if (!bot) return;

    // Check it's still bot's turn
    const turnPlayers = d.participants.filter(p => p.side === d.turn);
    const idx = d.turnIndex % turnPlayers.length;
    if (!turnPlayers[idx] || turnPlayers[idx].id !== bot.id) return;

    const replies = BOT_REPLIES[bot.side];
    const text = replies[Math.floor(Math.random() * replies.length)];
    d.messages.push({
      id: uid(), senderId: bot.id, senderName: bot.name,
      side: bot.side, text, time: Date.now()
    });
    advanceTurn(id);
    renderMessages(id);
    renderInputSection(id);
    renderTurnIndicator(id);
  }, delay);
}

// =====================================================
// HOME RENDER
// =====================================================
function renderHome() {
  const activeTab = document.querySelector('#home-tabs .tab.active').textContent.includes('公開') ? 'public' : 'mine';
  renderPublicDebates();
  renderMineDebates();
}

function renderPublicDebates() {
  const grid = document.getElementById('public-debates-grid');
  const publicDebates = Object.values(STATE.debates)
    .filter(d => d.isPublic && (d.status === 'live' || d.status === 'voting'))
    .sort((a,b) => b.createdAt - a.createdAt);

  if (!publicDebates.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
      <div class="empty-icon">⚑</div>
      <div class="empty-text">公開ディベートがありません</div>
    </div>`;
    return;
  }
  grid.innerHTML = publicDebates.map(d => renderCard(d, false)).join('');
}

function renderMineDebates() {
  const grid = document.getElementById('mine-debates-grid');
  if (!STATE.currentUser) { grid.innerHTML = ''; return; }
  const mine = Object.values(STATE.debates)
    .filter(d => d.hostId === STATE.currentUser.id)
    .sort((a,b) => b.createdAt - a.createdAt);

  if (!mine.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
      <div class="empty-icon">＋</div>
      <div class="empty-text">まだディベートを作成していません</div>
    </div>`;
    return;
  }
  grid.innerHTML = mine.map(d => renderCard(d, true)).join('');
}

function renderCard(d, showDelete) {
  const statusMap = { live:'status-live', voting:'status-voting', closed:'status-closed', waiting:'status-waiting' };
  const statusLabel = { live:'LIVE', voting:'投票中', closed:'終了', waiting:'待機中' };
  const total = d.votes.pro + d.votes.con || 1;
  const proPct = Math.round(d.votes.pro / total * 100);
  const conPct = 100 - proPct;
  const partCount = d.participants.length;

  return `<div class="debate-card" onclick="openDebate('${d.id}')">
    ${showDelete ? `<button class="card-delete" onclick="deleteDebate(event,'${d.id}')">🗑</button>` : ''}
    <div class="card-status ${statusMap[d.status] || ''}">
      <div class="status-dot"></div>${statusLabel[d.status] || d.status}
    </div>
    <div class="card-topic">${escHtml(d.topic)}</div>
    <div class="card-meta">
      <span>👥 ${partCount}人</span>
      <span>🗳 ${d.votes.pro + d.votes.con}票</span>
      <span>${d.mode === 'online' ? '🌐 オンライン' : '👥 フレンド'}</span>
      ${!d.isPublic ? '<span style="color:var(--text3)">🔒</span>' : ''}
    </div>
    <div class="vote-bar">
      <div class="vote-pro" style="width:${proPct}%"></div>
      <div class="vote-con" style="width:${conPct}%"></div>
    </div>
  </div>`;
}

function openDebate(id) {
  const d = STATE.debates[id];
  if (!d) return;
  if (!STATE.currentUser) return showToast('まずニックネームを設定してください', 'error');

  STATE.currentDebateId = id;

  // If user is already a participant
  const isParticipant = d.participants.find(p => p.id === STATE.currentUser.id);
  if (!isParticipant && d.status === 'live') {
    // Join as spectator / voter
    showPage('debate');
    renderDebatePage(id);
    return;
  }
  if (d.status === 'waiting' && d.hostId === STATE.currentUser.id) {
    renderWaitingRoom(id);
    showPage('waiting');
    return;
  }
  showPage('debate');
  renderDebatePage(id);
}

function deleteDebate(e, id) {
  e.stopPropagation();
  if (!confirm('このディベートを削除しますか？')) return;
  delete STATE.debates[id];
  if (STATE.currentDebateId === id) STATE.currentDebateId = null;
  renderHome();
  showToast('削除しました');
}

// =====================================================
// TAB SWITCH
// =====================================================
function switchTab(tab) {
  document.querySelectorAll('#home-tabs .tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-public').style.display = 'none';
  document.getElementById('tab-mine').style.display = 'none';

  if (tab === 'public') {
    document.querySelectorAll('#home-tabs .tab')[0].classList.add('active');
    document.getElementById('tab-public').style.display = 'block';
    renderPublicDebates();
  } else {
    document.querySelectorAll('#home-tabs .tab')[1].classList.add('active');
    document.getElementById('tab-mine').style.display = 'block';
    renderMineDebates();
  }
}

// =====================================================
// SETUP
// =====================================================
function updateSetupCounter(input) {
  document.getElementById('setup-name-counter').textContent = input.value.length;
}
function confirmSetup() {
  const name = document.getElementById('setup-name-input').value.trim();
  if (!name) return showToast('ニックネームを入力してください', 'error');
  ensureUser(name);
  showPage('home');
}

// =====================================================
// INIT
// =====================================================
renderHome();
showPage('setup');

// Close modal on overlay click
document.getElementById('create-modal').addEventListener('click', function(e) {
  if (e.target === this) closeCreateModal();
});