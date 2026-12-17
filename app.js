(() => {
  'use strict';

  const STORAGE_KEY = 'ruleta_rusa_state_v1';

  const PALETTE = [
    '#ff2a54',
    '#ff7b00',
    '#ffb703',
    '#00c2a8',
    '#00b4d8',
    '#5e60ce',
    '#e63946',
    '#f72585',
    '#4cc9f0',
    '#80ed99',
    '#ff9f1c',
    '#9b5de5',
  ];

  const SAMPLE_NAMES = [
    'Ana',
    'Carlos',
    'Sofía',
    'Mateo',
    'Valentina',
    'Diego',
    'Camila',
    'Lucas',
  ];

  const state = {
    participants: [], // { id, name, color, eliminated }
    history: [], // { name, time, mode, isSurvivor }
    mode: 'elimination', // 'elimination' | 'random'
    soundEnabled: true,
    isSpinning: false,
    rotation: 0, // radians
    lastWinnerId: null,
  };

  // DOM Elements
  const wheelCanvas = document.getElementById('wheelCanvas');
  const ctx = wheelCanvas.getContext('2d');
  const wheelFrame = document.getElementById('wheelFrame');
  const pointerEl = document.querySelector('.pointer');
  const confettiCanvas = document.getElementById('confettiCanvas');
  const confettiCtx = confettiCanvas.getContext('2d');

  const singleNameInput = document.getElementById('singleNameInput');
  const addSingleBtn = document.getElementById('addSingleBtn');
  const bulkNamesInput = document.getElementById('bulkNamesInput');
  const loadBulkBtn = document.getElementById('loadBulkBtn');
  const loadSampleBtn = document.getElementById('loadSampleBtn');
  const clearAllBtn = document.getElementById('clearAllBtn');
  const shuffleBtn = document.getElementById('shuffleBtn');
  const resetRoundBtn = document.getElementById('resetRoundBtn');

  const participantsList = document.getElementById('participantsList');
  const counterBadge = document.getElementById('counterBadge');
  const roundStatusPill = document.getElementById('roundStatusPill');

  const spinBtn = document.getElementById('spinBtn');
  const bigSpinBtn = document.getElementById('bigSpinBtn');

  const modeEliminationBtn = document.getElementById('modeEliminationBtn');
  const modeRandomBtn = document.getElementById('modeRandomBtn');
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  const soundOnIcon = document.getElementById('soundOnIcon');
  const soundOffIcon = document.getElementById('soundOffIcon');

  const spotlightCard = document.getElementById('spotlightCard');
  const spotlightName = document.getElementById('spotlightName');
  const spotlightSub = document.getElementById('spotlightSub');
  const historyList = document.getElementById('historyList');
  const historyCount = document.getElementById('historyCount');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');

  const resultModal = document.getElementById('resultModal');
  const modalCard = resultModal.querySelector('.modal-card');
  const modalBadge = document.getElementById('modalBadge');
  const modalTitle = document.getElementById('modalTitle');
  const modalDesc = document.getElementById('modalDesc');
  const modalContinueBtn = document.getElementById('modalContinueBtn');
  const modalSpinAgainBtn = document.getElementById('modalSpinAgainBtn');

  // Web Audio API synthesizer (no external assets needed)
  let audioCtx = null;

  function ensureAudioContext() {
    if (!state.soundEnabled) return null;
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTickSound(speedRatio = 1) {
    const ac = ensureAudioContext();
    if (!ac) return;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'triangle';
    const baseFreq = 680 + Math.min(420, speedRatio * 260);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.032);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  function playResultSound(isSurvivor = false) {
    const ac = ensureAudioContext();
    if (!ac) return;

    const now = ac.currentTime;
    if (isSurvivor) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.08;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.46);
      });
      return;
    }

    // Impact percussion + dramatic chord
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.38);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.44);

    // Metallic ring
    const ring = ac.createOscillator();
    const ringGain = ac.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(880, now + 0.04);
    ring.frequency.exponentialRampToValueAtTime(440, now + 0.32);
    ringGain.gain.setValueAtTime(0.12, now + 0.04);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    ring.connect(ringGain);
    ringGain.connect(ac.destination);
    ring.start(now + 0.04);
    ring.stop(now + 0.35);
  }

  // Utilities
  function uid() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function secureRandomFloat() {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] / (0xffffffff + 1);
    }
    return Math.random();
  }

  function secureRandomInt(max) {
    return Math.floor(secureRandomFloat() * max);
  }

  function getActiveParticipants() {
    return state.participants.filter((p) => !p.eliminated);
  }

  function formatTime(date = new Date()) {
    return date.toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  function saveState() {
    try {
      const payload = {
        participants: state.participants,
        history: state.history,
        mode: state.mode,
        soundEnabled: state.soundEnabled,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.participants)) {
        state.participants = parsed.participants.filter(
          (p) => p && typeof p.name === 'string' && p.name.trim()
        );
      }
      if (Array.isArray(parsed.history)) {
        state.history = parsed.history;
      }
      if (parsed.mode === 'elimination' || parsed.mode === 'random') {
        state.mode = parsed.mode;
      }
      if (typeof parsed.soundEnabled === 'boolean') {
        state.soundEnabled = parsed.soundEnabled;
      }
      return state.participants.length > 0;
    } catch {
      return false;
    }
  }

  // Participant Mutations
  function nextColor(index) {
    return PALETTE[index % PALETTE.length];
  }

  function addParticipants(names, replace = false) {
    const cleaned = names
      .map((n) => n.trim())
      .filter((n) => n.length > 0)
      .slice(0, 60);

    if (cleaned.length === 0) return;

    if (replace) {
      state.participants = cleaned.map((name, idx) => ({
        id: uid(),
        name,
        color: nextColor(idx),
        eliminated: false,
      }));
      state.rotation = 0;
    } else {
      const startIdx = state.participants.length;
      cleaned.forEach((name, offset) => {
        state.participants.push({
          id: uid(),
          name,
          color: nextColor(startIdx + offset),
          eliminated: false,
        });
      });
    }

    saveState();
    renderAll();
  }

  function parseBulkNames(text) {
    return text
      .split(/[\n,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function removeParticipant(id) {
    if (state.isSpinning) return;
    state.participants = state.participants.filter((p) => p.id !== id);
    saveState();
    renderAll();
  }

  function shuffleParticipants() {
    if (state.isSpinning || state.participants.length < 2) return;
    for (let i = state.participants.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      [state.participants[i], state.participants[j]] = [
        state.participants[j],
        state.participants[i],
      ];
    }
    saveState();
    renderAll();
  }

  function resetRound() {
    if (state.isSpinning) return;
    state.participants.forEach((p) => {
      p.eliminated = false;
    });
    saveState();
    renderAll();
  }

  // Canvas Wheel Drawing
  function resizeWheelCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = wheelCanvas.getBoundingClientRect();
    const size = Math.max(300, Math.round(rect.width * dpr));
    if (wheelCanvas.width !== size || wheelCanvas.height !== size) {
      wheelCanvas.width = size;
      wheelCanvas.height = size;
    }
  }

  function drawWheel() {
    resizeWheelCanvas();
    const size = wheelCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const outerRadius = size * 0.47;
    const innerHubRadius = size * 0.135;

    ctx.clearRect(0, 0, size, size);

    const active = getActiveParticipants();

    // Outer metallic ring
    const bezelGrad = ctx.createRadialGradient(
      cx,
      cy,
      outerRadius * 0.85,
      cx,
      cy,
      outerRadius * 1.06
    );
    bezelGrad.addColorStop(0, '#1e2235');
    bezelGrad.addColorStop(0.7, '#343b57');
    bezelGrad.addColorStop(1, '#10131e');

    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius + size * 0.022, 0, Math.PI * 2);
    ctx.fillStyle = bezelGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius + size * 0.022, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, size * 0.004);
    ctx.strokeStyle = 'rgba(255, 224, 102, 0.35)';
    ctx.stroke();

    if (active.length === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#121521';
      ctx.fill();

      ctx.fillStyle = '#8b95b0';
      ctx.font = `700 ${Math.round(size * 0.038)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Agrega nombres para', cx, cy - size * 0.06);
      ctx.fillText('cargar el tambor', cx, cy - size * 0.01);
      return;
    }

    const sliceAngle = (Math.PI * 2) / active.length;

    active.forEach((participant, idx) => {
      const startAngle = state.rotation + idx * sliceAngle;
      const endAngle = startAngle + sliceAngle;
      const midAngle = startAngle + sliceAngle / 2;

      // Slice fill
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outerRadius, startAngle, endAngle);
      ctx.closePath();

      const grad = ctx.createRadialGradient(cx, cy, innerHubRadius, cx, cy, outerRadius);
      grad.addColorStop(0, shadeColor(participant.color, -32));
      grad.addColorStop(0.65, participant.color);
      grad.addColorStop(1, shadeColor(participant.color, -18));
      ctx.fillStyle = grad;
      ctx.fill();

      // Slice divider
      ctx.lineWidth = Math.max(2, size * 0.0045);
      ctx.strokeStyle = 'rgba(10, 12, 20, 0.85)';
      ctx.stroke();

      // Revolver cylinder chamber recess near outer edge
      const chamberR = Math.min(size * 0.032, (outerRadius * sliceAngle) * 0.24);
      if (chamberR > 5) {
        const chamberDist = outerRadius * 0.86;
        const chX = cx + Math.cos(midAngle) * chamberDist;
        const chY = cy + Math.sin(midAngle) * chamberDist;

        ctx.beginPath();
        ctx.arc(chX, chY, chamberR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(8, 10, 16, 0.42)';
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, size * 0.0025);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.stroke();
      }

      // Participant Name
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(midAngle);

      const maxTextWidth = outerRadius * 0.52;
      const fontSize = Math.max(
        Math.round(size * 0.022),
        Math.min(Math.round(size * 0.044), Math.round((size * 0.28) / Math.max(active.length, 3)))
      );

      ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      let label = participant.name;
      while (ctx.measureText(label).width > maxTextWidth && label.length > 2) {
        label = `${label.slice(0, -2)}…`;
      }

      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, outerRadius * 0.75, 0);
      ctx.restore();
    });

    // Outer studs (rivets) at each slice boundary
    active.forEach((_, idx) => {
      const angle = state.rotation + idx * sliceAngle;
      const rx = cx + Math.cos(angle) * (outerRadius + size * 0.011);
      const ry = cy + Math.sin(angle) * (outerRadius + size * 0.011);
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(3, size * 0.007), 0, Math.PI * 2);
      ctx.fillStyle = '#ffe066';
      ctx.fill();
    });

    // Inner metallic collar
    ctx.beginPath();
    ctx.arc(cx, cy, innerHubRadius + size * 0.012, 0, Math.PI * 2);
    ctx.fillStyle = '#0d101b';
    ctx.fill();
    ctx.lineWidth = Math.max(2, size * 0.004);
    ctx.strokeStyle = 'rgba(255, 224, 102, 0.4)';
    ctx.stroke();
  }

  function shadeColor(hex, percent) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const amt = Math.round(2.55 * percent);
    const r = Math.max(0, Math.min(255, (num >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) + amt));
    const b = Math.max(0, Math.min(255, (num & 0x0000ff) + amt));
    return `rgb(${r}, ${g}, ${b})`;
  }

  // Confetti particle burst
  let confettiParticles = [];
  let confettiRaf = null;

  function launchConfetti(isSurvivor = false) {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;

    const colors = isSurvivor
      ? ['#00f5a0', '#ffe066', '#00e5ff', '#ffffff']
      : ['#ff2a54', '#ffb703', '#ffe066', '#ff6b00', '#ffffff'];

    const count = isSurvivor ? 130 : 75;
    const originX = window.innerWidth / 2;
    const originY = window.innerHeight * 0.42;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 11;
      confettiParticles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        alpha: 1,
      });
    }

    if (!confettiRaf) {
      animateConfetti();
    }
  }

  function animateConfetti() {
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confettiParticles = confettiParticles.filter((p) => p.alpha > 0.02);

    confettiParticles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.vx *= 0.99;
      p.rot += p.vRot;
      p.alpha -= 0.012;

      confettiCtx.save();
      confettiCtx.globalAlpha = Math.max(0, p.alpha);
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.fillStyle = p.color;
      confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      confettiCtx.restore();
    });

    if (confettiParticles.length > 0) {
      confettiRaf = requestAnimationFrame(animateConfetti);
    } else {
      confettiRaf = null;
      confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  // Spin Logic
  function spinWheel() {
    if (state.isSpinning) return;

    const active = getActiveParticipants();
    if (active.length === 0) {
      roundStatusPill.textContent = '¡Carga participantes primero!';
      singleNameInput.focus();
      return;
    }

    if (state.mode === 'elimination' && active.length === 1) {
      declareSurvivor(active[0]);
      return;
    }

    ensureAudioContext();
    hideModal();

    state.isSpinning = true;
    wheelFrame.classList.add('spinning');
    wheelFrame.classList.remove('impact');
    updateControlsDisabled();

    const sliceAngle = (Math.PI * 2) / active.length;
    const chosenIndex = secureRandomInt(active.length);
    const chosen = active[chosenIndex];

    // Pointer is at top (-Math.PI / 2).
    // A slice i spans [rotation + i*sliceAngle, rotation + (i+1)*sliceAngle].
    // Target final rotation so that chosen slice's safe interior lands under -Math.PI / 2.
    const margin = Math.min(0.18, sliceAngle * 0.16);
    const offsetInsideSlice = margin + secureRandomFloat() * Math.max(0.02, sliceAngle - margin * 2);
    const targetSlicePos = chosenIndex * sliceAngle + offsetInsideSlice;
    const desiredMod = ((-Math.PI / 2 - targetSlicePos) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);

    const currentMod = ((state.rotation % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let deltaMod = desiredMod - currentMod;
    if (deltaMod <= 0) deltaMod += Math.PI * 2;

    const extraSpins = (6 + secureRandomInt(4)) * Math.PI * 2;
    const startRotation = state.rotation;
    const totalDelta = extraSpins + deltaMod;
    const duration = 4300 + secureRandomInt(1100);
    const startTime = performance.now();

    let lastSpokeIndex = Math.floor((startRotation + Math.PI / 2) / sliceAngle);

    roundStatusPill.textContent = 'Girando el tambor...';

    function frame(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Smooth quintic-like ease out
      const eased = 1 - Math.pow(1 - t, 4.4);

      state.rotation = startRotation + totalDelta * eased;

      const currentSpokeIndex = Math.floor((state.rotation + Math.PI / 2) / sliceAngle);
      if (currentSpokeIndex !== lastSpokeIndex) {
        lastSpokeIndex = currentSpokeIndex;
        playTickSound(1 - t);
        pointerEl.classList.add('tick');
        setTimeout(() => pointerEl.classList.remove('tick'), 65);
      }

      drawWheel();

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        finishSpin(chosen);
      }
    }

    requestAnimationFrame(frame);
  }

  function finishSpin(chosen) {
    state.isSpinning = false;
    wheelFrame.classList.remove('spinning');
    wheelFrame.classList.add('impact');

    const isElimination = state.mode === 'elimination';
    if (isElimination) {
      const target = state.participants.find((p) => p.id === chosen.id);
      if (target) target.eliminated = true;
    }

    state.lastWinnerId = chosen.id;
    state.history.unshift({
      name: chosen.name,
      time: formatTime(),
      mode: state.mode,
      isSurvivor: false,
    });

    const remaining = getActiveParticipants();
    const hasAutoSurvivor = isElimination && remaining.length === 1;

    playResultSound(false);
    launchConfetti(false);

    if (hasAutoSurvivor) {
      const survivor = remaining[0];
      state.history.unshift({
        name: survivor.name,
        time: formatTime(),
        mode: state.mode,
        isSurvivor: true,
      });
    }

    saveState();
    renderAll();

    showModal({
      name: chosen.name,
      isElimination,
      remainingCount: remaining.length,
      survivorName: hasAutoSurvivor ? remaining[0].name : null,
    });
  }

  function declareSurvivor(survivor) {
    playResultSound(true);
    launchConfetti(true);
    showModal({
      name: survivor.name,
      isElimination: true,
      remainingCount: 1,
      survivorName: survivor.name,
      directSurvivor: true,
    });
  }

  function showModal({ name, isElimination, remainingCount, survivorName, directSurvivor = false }) {
    modalCard.classList.remove('survivor');

    if (directSurvivor) {
      modalCard.classList.add('survivor');
      modalBadge.textContent = '¡ÚLTIMO SOBREVIVIENTE!';
      modalTitle.textContent = survivorName;
      modalDesc.textContent = 'Es el ganador definitivo de la ruleta rusa. Reinicia la ronda para jugar de nuevo.';
      modalSpinAgainBtn.textContent = 'Reiniciar ronda';
    } else if (isElimination && survivorName) {
      modalCard.classList.add('survivor');
      modalBadge.textContent = '¡RONDA FINALIZADA!';
      modalTitle.textContent = survivorName;
      modalDesc.textContent = `Salió "${name}" y el último sobreviviente es "${survivorName}".`;
      modalSpinAgainBtn.textContent = 'Reiniciar ronda';
    } else if (isElimination) {
      modalBadge.textContent = 'ELIMINADO DEL TAMBOR';
      modalTitle.textContent = name;
      modalDesc.textContent = `Quedan ${remainingCount} participantes activos en el tambor.`;
      modalSpinAgainBtn.textContent = 'Girar otra vez';
    } else {
      modalBadge.textContent = 'SELECCIONADO';
      modalTitle.textContent = name;
      modalDesc.textContent = 'Seleccionado aleatoriamente (permanece en la lista).';
      modalSpinAgainBtn.textContent = 'Girar otra vez';
    }

    resultModal.classList.remove('hidden');
  }

  function hideModal() {
    resultModal.classList.add('hidden');
  }

  // Rendering UI
  function renderParticipants() {
    const activeCount = getActiveParticipants().length;
    const totalCount = state.participants.length;

    counterBadge.textContent =
      state.mode === 'elimination' && totalCount > 0
        ? `${activeCount} / ${totalCount} activos`
        : `${totalCount} activos`;

    participantsList.innerHTML = '';

    if (state.participants.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent = 'No hay nombres cargados todavía. Agrega arriba o usa "Ejemplo".';
      participantsList.appendChild(empty);
      return;
    }

    state.participants.forEach((p) => {
      const li = document.createElement('li');
      li.className = `participant-item${p.eliminated ? ' eliminated' : ''}`;

      const info = document.createElement('div');
      info.className = 'participant-info';

      const dot = document.createElement('span');
      dot.className = 'color-dot';
      dot.style.backgroundColor = p.color;
      dot.style.color = p.color;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'participant-name';
      nameSpan.textContent = p.name;
      nameSpan.title = p.name;

      info.appendChild(dot);
      info.appendChild(nameSpan);

      if (p.eliminated) {
        const tag = document.createElement('span');
        tag.className = 'participant-status status-eliminated';
        tag.textContent = 'Salió';
        info.appendChild(tag);
      }

      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.type = 'button';
      removeBtn.title = `Quitar a ${p.name}`;
      removeBtn.setAttribute('aria-label', `Quitar a ${p.name}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => removeParticipant(p.id));

      li.appendChild(info);
      li.appendChild(removeBtn);
      participantsList.appendChild(li);
    });
  }

  function renderHistory() {
    historyCount.textContent = String(state.history.length);
    historyList.innerHTML = '';

    if (state.history.length === 0) {
      spotlightCard.classList.add('empty');
      spotlightName.textContent = '—';
      spotlightSub.textContent = 'Agrega nombres y gira el tambor para comenzar';

      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent = 'Aún no ha salido ningún nombre.';
      historyList.appendChild(empty);
      return;
    }

    const latest = state.history[0];
    spotlightCard.classList.remove('empty');
    spotlightName.textContent = latest.name;
    spotlightSub.textContent = latest.isSurvivor
      ? '¡Último sobreviviente de la ronda!'
      : `Seleccionado a las ${latest.time}`;

    const total = state.history.length;
    state.history.forEach((entry, idx) => {
      const li = document.createElement('li');
      li.className = `history-item${entry.isSurvivor ? ' winner' : ''}`;

      const left = document.createElement('div');
      left.className = 'history-left';

      const order = document.createElement('span');
      order.className = 'history-order';
      order.textContent = entry.isSurvivor ? '★' : `#${total - idx}`;

      const name = document.createElement('span');
      name.className = 'history-name';
      name.textContent = entry.name;

      left.appendChild(order);
      left.appendChild(name);

      const time = document.createElement('span');
      time.className = 'history-time';
      time.textContent = entry.isSurvivor ? 'Ganador' : entry.time;

      li.appendChild(left);
      li.appendChild(time);
      historyList.appendChild(li);
    });
  }

  function renderStatusAndMode() {
    modeEliminationBtn.classList.toggle('active', state.mode === 'elimination');
    modeRandomBtn.classList.toggle('active', state.mode === 'random');

    soundOnIcon.classList.toggle('hidden', !state.soundEnabled);
    soundOffIcon.classList.toggle('hidden', state.soundEnabled);
    soundToggleBtn.title = state.soundEnabled ? 'Sonido activado' : 'Sonido silenciado';

    const active = getActiveParticipants();
    if (state.isSpinning) {
      roundStatusPill.textContent = 'Girando el tambor...';
    } else if (state.participants.length === 0) {
      roundStatusPill.textContent = 'Tambor vacío — carga nombres';
    } else if (state.mode === 'elimination' && active.length === 1) {
      roundStatusPill.textContent = `Sobreviviente: ${active[0].name}`;
    } else if (state.mode === 'elimination') {
      roundStatusPill.textContent = `${active.length} cámaras cargadas`;
    } else {
      roundStatusPill.textContent = `${active.length} participantes listos`;
    }

    updateControlsDisabled();
  }

  function updateControlsDisabled() {
    const active = getActiveParticipants();
    const canSpin = !state.isSpinning && active.length > 0;

    spinBtn.disabled = !canSpin;
    bigSpinBtn.disabled = !canSpin;
    loadBulkBtn.disabled = state.isSpinning;
    addSingleBtn.disabled = state.isSpinning;
    shuffleBtn.disabled = state.isSpinning || state.participants.length < 2;
    resetRoundBtn.disabled =
      state.isSpinning || !state.participants.some((p) => p.eliminated);
    clearAllBtn.disabled = state.isSpinning || state.participants.length === 0;
  }

  function renderAll() {
    renderParticipants();
    renderHistory();
    renderStatusAndMode();
    drawWheel();
  }

  // Event Listeners
  addSingleBtn.addEventListener('click', () => {
    const val = singleNameInput.value.trim();
    if (!val) return;
    addParticipants([val], false);
    singleNameInput.value = '';
    singleNameInput.focus();
  });

  singleNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSingleBtn.click();
    }
  });

  loadBulkBtn.addEventListener('click', () => {
    const names = parseBulkNames(bulkNamesInput.value);
    if (names.length === 0) return;
    addParticipants(names, true);
  });

  loadSampleBtn.addEventListener('click', () => {
    bulkNamesInput.value = SAMPLE_NAMES.join('\n');
    addParticipants(SAMPLE_NAMES, true);
  });

  clearAllBtn.addEventListener('click', () => {
    if (state.isSpinning) return;
    state.participants = [];
    bulkNamesInput.value = '';
    saveState();
    renderAll();
  });

  shuffleBtn.addEventListener('click', shuffleParticipants);
  resetRoundBtn.addEventListener('click', resetRound);

  clearHistoryBtn.addEventListener('click', () => {
    state.history = [];
    saveState();
    renderHistory();
  });

  modeEliminationBtn.addEventListener('click', () => {
    if (state.isSpinning) return;
    state.mode = 'elimination';
    saveState();
    renderAll();
  });

  modeRandomBtn.addEventListener('click', () => {
    if (state.isSpinning) return;
    state.mode = 'random';
    // In random mode, restore any eliminated participants visually so all participate
    state.participants.forEach((p) => {
      p.eliminated = false;
    });
    saveState();
    renderAll();
  });

  soundToggleBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    saveState();
    renderStatusAndMode();
  });

  spinBtn.addEventListener('click', spinWheel);
  bigSpinBtn.addEventListener('click', spinWheel);

  modalContinueBtn.addEventListener('click', hideModal);

  modalSpinAgainBtn.addEventListener('click', () => {
    const active = getActiveParticipants();
    hideModal();
    if (state.mode === 'elimination' && active.length <= 1) {
      resetRound();
    } else {
      spinWheel();
    }
  });

  resultModal.addEventListener('click', (e) => {
    if (e.target === resultModal) {
      hideModal();
    }
  });

  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.code === 'Escape' && !resultModal.classList.contains('hidden')) {
      hideModal();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (!resultModal.classList.contains('hidden')) {
        modalSpinAgainBtn.click();
      } else {
        spinWheel();
      }
    }
  });

  window.addEventListener('resize', drawWheel);

  // Init
  const hasSaved = loadState();
  if (!hasSaved) {
    addParticipants(SAMPLE_NAMES, true);
    bulkNamesInput.value = SAMPLE_NAMES.join('\n');
  } else {
    bulkNamesInput.value = state.participants.map((p) => p.name).join('\n');
    renderAll();
  }
})();
