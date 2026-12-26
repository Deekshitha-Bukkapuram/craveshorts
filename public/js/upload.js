const uploadForm = document.getElementById('uploadForm');
const videoFileInput = document.getElementById('videoFile');
const videoPreview = document.getElementById('videoPreview');
const studioBox = document.getElementById('studioBox');
const submitBtn = document.getElementById('submitBtn');
const statusMsg = document.getElementById('statusMsg');

// Editing state
let editState = {
  trimStart: 0,
  trimEnd: 60,
  filterCss: 'none',
  playbackSpeed: 1,
  fitMode: 'cover',
  muteOriginal: false,
  overlayText: '',
  overlayPos: 'top',
  beatType: 'none',
  spotifyUrl: ''
};

// Check if user arrived via "Duet" button (?duetId=...&duetUser=...)
const urlParams = new URLSearchParams(window.location.search);
let duetFromId = urlParams.get('duetId') || '';
let duetFromUser = urlParams.get('duetUser') || '';

const duetBanner = document.getElementById('duetBanner');
const duetBannerText = document.getElementById('duetBannerText');
const clearDuetBtn = document.getElementById('clearDuetBtn');

if (duetFromId && duetFromUser && duetBanner) {
  duetBanner.style.display = 'flex';
  duetBannerText.textContent = `🎬 Duet Reaction to @${duetFromUser}`;
  const captionInput = document.getElementById('caption');
  if (captionInput && !captionInput.value) {
    captionInput.value = `Duet with @${duetFromUser} 🔥 `;
  }
}

if (clearDuetBtn) {
  clearDuetBtn.addEventListener('click', () => {
    duetFromId = '';
    duetFromUser = '';
    duetBanner.style.display = 'none';
  });
}

// Trim Sliders
const trimStartInput = document.getElementById('trimStartInput');
const trimEndInput = document.getElementById('trimEndInput');
const trimTimeLabel = document.getElementById('trimTimeLabel');

function syncTrimUI() {
  let s = parseFloat(trimStartInput.value) || 0;
  let e = parseFloat(trimEndInput.value) || 60;
  if (s >= e) {
    s = Math.max(0, e - 0.5);
    trimStartInput.value = s;
  }
  editState.trimStart = s;
  editState.trimEnd = e;
  trimTimeLabel.textContent = `${s.toFixed(1)}s - ${e.toFixed(1)}s`;
}

videoFileInput.addEventListener('change', () => {
  const file = videoFileInput.files[0];
  if (!file) {
    studioBox.style.display = 'none';
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    alert('Video must be 20MB or smaller.');
    videoFileInput.value = '';
    studioBox.style.display = 'none';
    return;
  }
  videoPreview.src = URL.createObjectURL(file);
  studioBox.style.display = 'block';
});

videoPreview.addEventListener('loadedmetadata', () => {
  const dur = Math.min(60, Math.floor(videoPreview.duration * 10) / 10 || 15);
  trimStartInput.max = dur;
  trimEndInput.max = dur;
  trimStartInput.value = 0;
  trimEndInput.value = dur;
  syncTrimUI();
  videoPreview.play().catch(() => {});
});

videoPreview.addEventListener('timeupdate', () => {
  if (videoPreview.currentTime < editState.trimStart) {
    videoPreview.currentTime = editState.trimStart;
  }
  if (videoPreview.currentTime >= editState.trimEnd) {
    videoPreview.currentTime = editState.trimStart;
  }
});

trimStartInput.addEventListener('input', () => {
  syncTrimUI();
  videoPreview.currentTime = editState.trimStart;
});

trimEndInput.addEventListener('input', () => {
  syncTrimUI();
});

// Food Color Filters
document.querySelectorAll('#filterChips .edit-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#filterChips .edit-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    editState.filterCss = btn.dataset.filter;
    videoPreview.style.filter = editState.filterCss;
  });
});

// Speed Chips
document.querySelectorAll('#speedChips .edit-chip[data-speed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#speedChips .edit-chip[data-speed]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    editState.playbackSpeed = parseFloat(btn.dataset.speed) || 1;
    videoPreview.playbackRate = editState.playbackSpeed;
  });
});

// Aspect Ratio Fill / Fit Toggle
const fitToggleBtn = document.getElementById('fitToggleBtn');
fitToggleBtn.addEventListener('click', () => {
  editState.fitMode = editState.fitMode === 'cover' ? 'contain' : 'cover';
  videoPreview.style.objectFit = editState.fitMode;
  fitToggleBtn.textContent = editState.fitMode === 'cover' ? '📐 Fill 9:16' : '🖼️ Fit Full';
});

// Mute Original Audio Toggle
const muteOrigBtn = document.getElementById('muteOrigBtn');
muteOrigBtn.addEventListener('click', () => {
  editState.muteOriginal = !editState.muteOriginal;
  videoPreview.muted = editState.muteOriginal;
  muteOrigBtn.textContent = editState.muteOriginal ? '🔇 Orig Audio: MUTED' : '🔊 Orig Audio: ON';
  muteOrigBtn.classList.toggle('active', editState.muteOriginal);
});

// On-Video Text & Emoji Stickers
const overlayTextInput = document.getElementById('overlayTextInput');
const overlayPosSelect = document.getElementById('overlayPosSelect');
const liveOverlayBadge = document.getElementById('liveOverlayBadge');

function updateOverlayPreview() {
  const txt = overlayTextInput.value.trim();
  const pos = overlayPosSelect.value;
  editState.overlayText = txt;
  editState.overlayPos = pos;

  if (!txt) {
    liveOverlayBadge.style.display = 'none';
    return;
  }

  liveOverlayBadge.textContent = txt;
  liveOverlayBadge.style.display = 'block';
  liveOverlayBadge.style.top = pos === 'top' ? '16px' : pos === 'center' ? '50%' : 'auto';
  liveOverlayBadge.style.bottom = pos === 'bottom' ? '16px' : 'auto';
  liveOverlayBadge.style.transform = pos === 'center' ? 'translate(-50%, -50%)' : 'translateX(-50%)';
}

overlayTextInput.addEventListener('input', updateOverlayPreview);
overlayPosSelect.addEventListener('change', updateOverlayPreview);

document.querySelectorAll('.sticker-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    overlayTextInput.value = `${overlayTextInput.value} ${btn.dataset.sticker}`.trim();
    updateOverlayPreview();
  });
});

// Built-in Web Audio Food Beats Preview
let previewAudioCtx = null;
let previewBeatTimer = null;

function playBeatSample(type) {
  clearInterval(previewBeatTimer);
  if (type === 'none') return;

  try {
    if (!previewAudioCtx) {
      previewAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    let step = 0;
    const notes = type === 'street' ? [220, 277, 330, 440] : type === 'lofi' ? [261, 329, 392, 493] :
    previewBeatTimer = setInterval(() => {
      if (studioBox.style.display === 'none') {
        clearInterval(previewBeatTimer);
        return;
      }
      const osc = previewAudioCtx.createOscillator();
      const gain = previewAudioCtx.createGain();
      osc.type = type === 'sizzle' ? 'sawtooth' : 'triangle';
      osc.frequency.value = notes[step % notes.length];
      gain.gain.setValueAtTime(0.05, previewAudioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, previewAudioCtx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(previewAudioCtx.destination);
      osc.start();
      osc.stop(previewAudioCtx.currentTime + 0.24);
      step++;
    }, 380);
  } catch (_) {}
}

document.querySelectorAll('#beatChips .edit-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#beatChips .edit-chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    editState.beatType = btn.dataset.beat;
    playBeatSample(editState.beatType);
  });
});

// Form Submit
uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearInterval(previewBeatTimer);
  const file = videoFileInput.files[0];
  if (!file) return alert('Please select an .mp4 video.');

  submitBtn.disabled = true;
  statusMsg.textContent = 'Uploading food short...';

  const spotifyRaw = document.getElementById('spotifyUrlInput').value.trim();
  editState.spotifyUrl = spotifyRaw
    ? (/^https?:\/\//i.test(spotifyRaw) ? spotifyRaw : `https://${spotifyRaw}`)
    : '';

  const pollQ = document.getElementById('pollQuestion').value.trim();
  const pollObj = pollQ
    ? {
        question: pollQ,
        optionA: document.getElementById('pollOptionA').value.trim() || 'Yes 🔥',
        optionB: document.getElementById('pollOptionB').value.trim() || 'Too Spicy 🥵',
        votesA: 0,
        votesB: 0
      }
    : null;

  const ingredients = document
    .getElementById('ingredients')
    .value.split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const steps = document
    .getElementById('steps')
    .value.split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const meta = {
    creatorId: localStorage.getItem('userId') || 'guest_user_1',
    creatorName: localStorage.getItem('username') || 'foodie_chef',
    caption: document.getElementById('caption').value.trim(),
    category: document.getElementById('category').value,
    dietary: document.getElementById('dietary').value,
    spiceLevel: document.getElementById('spiceLevel').value,
    priceRange: document.getElementById('priceRange').value,
    location: document.getElementById('location').value.trim(),
    priceTag: document.getElementById('priceTag').value.trim(),
    orderLink: document.getElementById('actionLink').value.trim(),
    promoOffer: document.getElementById('promoOffer').value.trim(),
    isSponsored: document.getElementById('isSponsored').checked,
    duetFromId,
    duetFromUser,
    editMeta: editState,
    poll: pollObj,
    ingredients,
    steps
  };

  try {
    const res = await fetch('/api/videos', {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'video/mp4',
        'x-video-meta': encodeURIComponent(JSON.stringify(meta))
      },
      body: file
    });
    const data = await res.json();
    if (data.success) {
      statusMsg.textContent = '✅ Uploaded! Redirecting to feed...';
      setTimeout(() => {
        window.location.href = '/index.html';
      }, 700);
    } else {
      statusMsg.textContent = data.error || 'Upload failed.';
      submitBtn.disabled = false;
    }
  } catch (err) {
    statusMsg.textContent = 'Network error during upload.';
    submitBtn.disabled = false;
  }
});
