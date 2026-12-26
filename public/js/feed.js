const videoFeed = document.getElementById('videoFeed');
const categoryPills = document.getElementById('categoryPills');
const forYouTab = document.getElementById('forYouTab');
const followingTab = document.getElementById('followingTab');

const recipeDrawer = document.getElementById('recipeDrawer');
const drawerBackdrop = document.getElementById('drawerBackdrop');
const drawerBody = document.getElementById('drawerBody');
const closeDrawerBtn = document.getElementById('closeDrawerBtn');

const commentDrawer = document.getElementById('commentDrawer');
const commentList = document.getElementById('commentList');
const commentForm = document.getElementById('commentForm');
const commentInput = document.getElementById('commentInput');
const closeCommentBtn = document.getElementById('closeCommentBtn');

const shareDrawer = document.getElementById('shareDrawer');
const closeShareBtn = document.getElementById('closeShareBtn');
const repostStoryBtn = document.getElementById('repostStoryBtn');
const copyLinkBtn = document.getElementById('copyLinkBtn');
const shareDmUserInput = document.getElementById('shareDmUserInput');
const sendReelDmBtn = document.getElementById('sendReelDmBtn');
const recentDmUsersRow = document.getElementById('recentDmUsersRow');

const folderDrawer = document.getElementById('folderDrawer');
const closeFolderBtn = document.getElementById('closeFolderBtn');
const existingFoldersList = document.getElementById('existingFoldersList');
const newFolderInput = document.getElementById('newFolderInput');
const saveToNewFolderBtn = document.getElementById('saveToNewFolderBtn');
const quickUnsaveBtn = document.getElementById('quickUnsaveBtn');

let activeShareVideo = null;
let activeFolderVideoId = null;
let activeFolderBtnSpan = null;
let activeCookTimer = null;

const currentUserId = localStorage.getItem('userId') || 'guest_user_1';
const currentUsername = localStorage.getItem('username') || 'foodie_guest';
let activeCommentVideoId = null;
let currentCategory = 'All';
let currentFeedMode = 'foryou';
let currentSearch = '';
let currentCity = '';
let currentDietary = 'All';
let currentPriceRange = 'All';
let isFeedMuted = true;
let isAutoNextEnabled = false;

// Turn #hashtags and @mentions into clickable links
function formatRichText(text) {
  if (!text) return '';
  return text
    .replace(/#([a-zA-Z0-9_]+)/g, '<span class="hashtag-link" data-tag="#$1" style="color:#ffd180; font-weight:700; cursor:pointer;">#$1</span>')
    .replace(/@([a-zA-Z0-9_]+)/g, '<a href="/user.html?u=$1" style="color:#ff8a65; font-weight:700; text-decoration:none;">@$1</a>');
}

function filterByHashtag(tag) {
  currentSearch = tag;
  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.value = tag;
  loadVideos();
}

function showPromoToast(message) {
  let toast = document.getElementById('promoToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'promoToast';
    toast.className = 'promo-toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2000);
}

// Auto-play visible video, record view/watch history & pause off-screen videos
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      const video = entry.target.querySelector('video');
      const muteBtn = entry.target.querySelector('.mute-toggle-btn');
      if (!video) return;
      if (entry.isIntersecting) {
        const defaultSpeed = parseFloat(entry.target.dataset.speed || '1') || 1;
        const trimStart = parseFloat(entry.target.dataset.trimStart || '0') || 0;
        video.muted = entry.target.dataset.muteOrig === '1' ? true : isFeedMuted;
        video.playbackRate = defaultSpeed;
        if (trimStart > 0 && video.currentTime < trimStart) video.currentTime = trimStart;
        if (muteBtn) muteBtn.textContent = video.muted ? '🔇' : '🔊';
        video.play().catch(() => {});

        const vidId = entry.target.dataset.videoId;
        if (vidId && !entry.target.dataset.viewed) {
          entry.target.dataset.viewed = '1';
          fetch(`/api/videos/${vidId}/view`, { method: 'POST' }).catch(() => {});
          if (currentUserId && currentUserId !== 'guest_user_1') {
            fetch(`/api/users/${currentUserId}/history`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ videoId: vidId })
            }).catch(() => {});
          }
        }
      } else {
        video.pause();
        video.currentTime = 0;
        video.playbackRate = 1.0;
      }
    });
  },
  { threshold: 0.7 }
);
async function loadVideos() {
  videoFeed.innerHTML = '<p style="padding:20px;text-align:center;">Loading food shorts...</p>';
  try {
    const params = new URLSearchParams({
      category: currentCategory,
      feed: currentFeedMode,
      userId: currentUserId,
      search: currentSearch,
      city: currentCity,
      dietary: currentDietary,
      priceRange: currentPriceRange
    });
    const res = await fetch(`/api/videos?${params.toString()}`);
    const videos = await res.json();

    if (!videos.length) {
      const hasActiveFilters =
        currentFeedMode === 'following' ||
        currentCategory !== 'All' ||
        currentCity !== '' ||
        currentDietary !== 'All' ||
        currentPriceRange !== 'All' ||
        currentSearch !== '';

      const titleText =
        currentFeedMode === 'following'
          ? 'Your Following Kitchen is Quiet'
          : hasActiveFilters
          ? 'No Dishes Match These Filters'
          : 'Welcome to CraveShorts!';

      const descText =
        currentFeedMode === 'following'
          ? 'Follow food creators in the "For You" feed to see their latest reels right here.'
          : hasActiveFilters
          ? 'Try clearing your active filters to explore all delicious food shorts, or upload the first one!'
          : 'Be the very first chef to share a mouth-watering food short on CraveShorts!';

      videoFeed.innerHTML = `
        <div style="height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:120px 24px 40px; text-align:center;">
          <div style="width:74px; height:74px; border-radius:50%; background:var(--ig-gradient); display:flex; align-items:center; justify-content:center; font-size:34px; margin-bottom:16px; box-shadow:0 6px 24px rgba(220,39,67,0.4);">🍽️</div>
          <h3 style="font-size:19px; font-weight:800; color:#fff; margin-bottom:8px;">${titleText}</h3>
          <p style="font-size:13.5px; color:#aaa; line-height:1.45; max-width:290px; margin-bottom:20px;">${descText}</p>
          <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
            ${
              hasActiveFilters
                ? `<button id="resetFeedFiltersBtn" style="background:#26262c; border:1px solid #444; color:#ffd180; padding:10px 16px; border-radius:20px; font-size:13px; font-weight:700; cursor:pointer;">🔄 Show All Shorts</button>`
                : ''
            }
            <button onclick="window.location.href='/upload.html'" style="background:var(--ig-gradient); border:none; color:#fff; padding:10px 18px; border-radius:20px; font-size:13px; font-weight:700; cursor:pointer; box-shadow:0 4px 14px rgba(220,39,67,0.45);">+ Post Food Short</button>
          </div>
        </div>
      `;

      const resetBtn = document.getElementById('resetFeedFiltersBtn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          currentFeedMode = 'foryou';
          currentCategory = 'All';
          currentCity = '';
          currentDietary = 'All';
          currentPriceRange = 'All';
          currentSearch = '';

          forYouTab.style.color = '#fff';
          forYouTab.style.borderBottom = '2px solid #ff5722';
          followingTab.style.color = '#888';
          followingTab.style.borderBottom = 'none';

          categoryPills.querySelectorAll('.pill').forEach((p) => p.classList.toggle('active', p.dataset.cat === 'All'));
          document.querySelectorAll('.diet-pill, .price-pill').forEach((p) => p.classList.remove('active'));

          const nearBtn = document.getElementById('nearMeBtn');
          if (nearBtn) {
            nearBtn.classList.remove('active');
            nearBtn.textContent = '📍 Near Me';
          }
          const searchEl = document.getElementById('searchInput');
          if (searchEl) searchEl.value = '';

          loadVideos();
        });
      }
      return;
    }

    videoFeed.innerHTML = '';
    videos.forEach((v) => {
      const card = document.createElement('div');
      card.className = 'video-card';
      card.dataset.videoId = v._id;

      const dietIcon = v.dietary === 'Veg' ? '🟢 Veg' : v.dietary === 'Non-Veg' ? '🔴 Non-Veg' : v.dietary === 'Egg' ? '🟡 Egg' : '';
      const dietBadge = dietIcon ? `<span class="badge">${dietIcon}</span>` : '';
      const spiceBadge = v.spiceLevel ? `<span class="badge">${v.spiceLevel}</span>` : '';
      const rangeBadge = v.priceRange ? `<span class="badge">${v.priceRange}</span>` : '';
      const locationBadge = v.location ? `<span class="badge">📍 ${v.location}</span>` : '';
      const priceBadge = v.priceTag ? `<span class="badge">💰 ${v.priceTag}</span>` : '';
      const duetBadge = v.duetFromUser
        ? `<div style="font-size:11px; color:#ffd180; margin-bottom:4px;">🎬 Duet reaction with <a href="/index.html?video=${v.duetFromId}" style="color:#ff8a65; font-weight:700;">@${v.duetFromUser}</a></div>`
        : '';

      const verifiedBadge = v.isVerified
        ? `<span title="Verified Foodie / Restaurant" style="display:inline-flex; align-items:center; justify-content:center; width:15px; height:15px; background:#1da1f2; color:#fff; border-radius:50%; font-size:10px; font-weight:900; margin-left:4px; vertical-align:middle;">✓</span>`
        : '';
      const hasRecipe = (v.ingredients && v.ingredients.length) || (v.steps && v.steps.length);

      const codeMatch = v.promoOffer ? v.promoOffer.match(/\b[A-Z0-9]{4,15}\b/) : null;
      const copyCodeValue = codeMatch ? codeMatch[0] : (v.promoOffer || '');
      const offerBanner = v.promoOffer
        ? `<div class="promo-copy-banner" data-code="${copyCodeValue.replace(/"/g, '&quot;')}" title="Tap to copy promo code">
             <span>🎁 ${v.promoOffer}</span>
             <span class="promo-copy-tag">📋 Copy</span>
           </div>`
        : '';

      const cleanOrderUrl = v.orderLink
        ? (/^https?:\/\//i.test(v.orderLink.trim()) ? v.orderLink.trim() : `https://${v.orderLink.trim()}`)
        : '';
      const orderBtnLabel = v.isSponsored || v.priceTag ? '🛒 Order Now' : '💸 Tip Chef';
      const orderButtonHtml = cleanOrderUrl
        ? `<button class="order-tip-btn" data-url="${cleanOrderUrl}">${orderBtnLabel}</button>`
        : '';

      const ratingsArr = Array.isArray(v.ratings) ? v.ratings : [];
      const myRatingObj = ratingsArr.find((r) => r.userId === currentUserId);
      const myStars = myRatingObj ? myRatingObj.stars : 0;
      const avgRatingText = ratingsArr.length
        ? `${(ratingsArr.reduce((s, r) => s + r.stars, 0) / ratingsArr.length).toFixed(1)} (${ratingsArr.length})`
        : 'Rate Dish';
      const starsHtml = [1, 2, 3, 4, 5]
        .map((n) => `<button class="star-btn ${n <= myStars ? 'active' : ''}" data-star="${n}">★</button>`)
        .join('');
      const dishRatingHtml = `
        <div class="dish-rating-bar">
          <div class="dish-stars">${starsHtml}</div>
          <span class="rating-summary">⭐ ${avgRatingText}</span>
        </div>
      `;

      const pollHtml = v.poll
        ? `<div class="poll-box" style="background:rgba(20,20,24,0.85); border:1px solid rgba(255,255,255,0.2); border-radius:12px; padding:8px 10px; margin-bottom:8px; backdrop-filter:blur(8px);">
             <div style="font-size:12px; font-weight:700; margin-bottom:6px;">📊 ${v.poll.question}</div>
             <div style="display:flex; gap:6px;">
               <button class="poll-opt" data-opt="0" style="flex:1; background:rgba(255,255,255,0.15); border:none; color:#fff; padding:5px; border-radius:8px; font-size:11px; cursor:pointer;">${v.poll.optionA} (${v.poll.votesA})</button>
               <button class="poll-opt" data-opt="1" style="flex:1; background:rgba(255,255,255,0.15); border:none; color:#fff; padding:5px; border-radius:8px; font-size:11px; cursor:pointer;">${v.poll.optionB} (${v.poll.votesB})</button>
             </div>
           </div>`
        : '';

      const ed = v.editMeta || {};
      const baseSpeed = parseFloat(ed.playbackSpeed || '1') || 1;
      const trimStart = parseFloat(ed.trimStart || '0') || 0;
      const trimEnd = parseFloat(ed.trimEnd || '0') || 0;
      card.dataset.speed = baseSpeed;
      card.dataset.trimStart = trimStart;
      card.dataset.trimEnd = trimEnd;
      card.dataset.muteOrig = ed.muteOriginal ? '1' : '0';

      const videoStyle = `filter:${ed.filterCss || 'none'}; object-fit:${ed.fitMode || 'cover'};`;
      const overlayPosStyle =
        ed.overlayPos === 'center'
          ? 'top:50%; transform:translate(-50%,-50%);'
          : ed.overlayPos === 'bottom'
          ? 'bottom:165px; transform:translateX(-50%);'
          : 'top:135px; transform:translateX(-50%);';
      const overlayBadgeHtml = ed.overlayText
        ? `<div style="position:absolute; left:50%; ${overlayPosStyle} z-index:6; background:rgba(0,0,0,0.68); border:1px solid rgba(255,255,255,0.22); color:#fff; padding:6px 14px; border-radius:14px; font-size:15px; font-weight:800; pointer-events:none; text-align:center; max-width:85%;">${ed.overlayText}</div>`
        : '';

      const beatLabels = { street: '🥁 Street Food Groove', lofi: '☕ Cafe Lo-Fi', sizzle: '🍳 Kitchen Sizzle' };
      const beatPillHtml =
        ed.beatType && ed.beatType !== 'none'
          ? `<span class="badge">🎵 ${beatLabels[ed.beatType] || 'Food Beat'}</span>`
          : '';
      const spotifyBtnHtml = ed.spotifyUrl
        ? `<a href="${ed.spotifyUrl}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="display:inline-flex; align-items:center; gap:5px; margin-top:6px; margin-right:6px; background:#1db954; color:#000; padding:6px 12px; border-radius:16px; font-size:11.5px; font-weight:800; text-decoration:none;">🟢 Listen on Spotify</a>`
        : '';

      card.innerHTML = `
        <video src="/stream/${v.filename}" style="${videoStyle}" ${isAutoNextEnabled ? '' : 'loop'} playsinline ${isFeedMuted || ed.muteOriginal ? 'muted' : ''}></video>
        ${overlayBadgeHtml}
        <div class="speed-badge">2x ⏩</div>
        <div class="video-info">
          ${duetBadge}
          <div class="creator-name">
            <a href="/user.html?u=${encodeURIComponent(v.creatorName || 'chef')}" style="color:#fff; text-decoration:none;">@${v.creatorName || 'chef'}${verifiedBadge}</a>
          </div>
          ${offerBanner}
          ${pollHtml}
          <div class="caption">${formatRichText(v.caption)}</div>
          <div class="food-tags">${dietBadge}${spiceBadge}${rangeBadge}${locationBadge}${priceBadge}${beatPillHtml}</div>
          ${dishRatingHtml}
          <div>${spotifyBtnHtml}${orderButtonHtml}</div>
        </div>
        <div class="action-stack">
          <button class="mute-toggle-btn" title="Mute/Unmute">${isFeedMuted ? '🔇' : '🔊'}</button>
          <button class="action-btn like-btn">❤️<span>${v.likes ? v.likes.length : 0}</span></button>
          <button class="action-btn comment-btn">💬<span>Chat</span></button>
          <button class="action-btn share-btn" title="Share">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
            <span>Share</span>
          </button>
          <button class="action-btn save-btn" title="Save to Folder">🔖<span>Save</span></button>
          <button class="action-btn duet-btn" title="Duet Reaction">🎬<span>Duet</span></button>
          <button class="action-btn hide-btn" title="Not Interested">🚫<span>Hide</span></button>
          ${hasRecipe ? '<button class="action-btn recipe-btn">Recipe</button>' : ''}
        </div>

        <div class="video-progress-wrap">
          <div class="video-progress-track">
            <div class="video-progress-fill"></div>
          </div>
        </div>
      `;

      // Clickable #hashtags inside caption
      card.querySelectorAll('.hashtag-link').forEach((tagEl) => {
        tagEl.addEventListener('click', (e) => {
          e.stopPropagation();
          filterByHashtag(tagEl.dataset.tag);
        });
      });

      // Poll vote buttons
      card.querySelectorAll('.poll-opt').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const opt = parseInt(btn.dataset.opt, 10);
          const res = await fetch(`/api/videos/${v._id}/vote`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ optionIndex: opt })
          });
          const updated = await res.json();
          const btns = card.querySelectorAll('.poll-opt');
          btns[0].textContent = `${updated.optionA} (${updated.votesA})`;
          btns[1].textContent = `${updated.optionB} (${updated.votesB})`;
        });
      });

      const videoEl = card.querySelector('video');
      const speedBadge = card.querySelector('.speed-badge');
      const muteBtn = card.querySelector('.mute-toggle-btn');
      const progressWrap = card.querySelector('.video-progress-wrap');
      const progressFill = card.querySelector('.video-progress-fill');
      let tapTimer = null;
      let holdTimer = null;
      let isHolding2x = false;

      // Auto-Next Hands-Free Scroll when video ends
      videoEl.addEventListener('ended', () => {
        if (isAutoNextEnabled && card.nextElementSibling) {
          card.nextElementSibling.scrollIntoView({ behavior: 'smooth' });
        } else {
          videoEl.currentTime = 0;
          videoEl.play().catch(() => {});
        }
      });

      // Mute / Unmute toggle button
      muteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        isFeedMuted = !isFeedMuted;
        videoEl.muted = isFeedMuted;
        muteBtn.textContent = isFeedMuted ? '🔇' : '🔊';
      });

      // Update progress bar as video plays
      videoEl.addEventListener('timeupdate', () => {
        if (videoEl.duration) {
          const percent = (videoEl.currentTime / videoEl.duration) * 100;
          progressFill.style.width = `${percent}%`;
        }
      });

      // Tap or click progress bar to scrub timeline
      progressWrap.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!videoEl.duration) return;
        const rect = progressWrap.getBoundingClientRect();
        const clickRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        videoEl.currentTime = clickRatio * videoEl.duration;
        progressFill.style.width = `${clickRatio * 100}%`;
      });

      // Press and hold for 2x playback speed
      const startHold = () => {
        holdTimer = setTimeout(() => {
          isHolding2x = true;
          videoEl.playbackRate = 2.0;
          speedBadge.classList.add('visible');
        }, 300);
      };

      const endHold = () => {
        clearTimeout(holdTimer);
        if (isHolding2x) {
          videoEl.playbackRate = 1.0;
          speedBadge.classList.remove('visible');
          setTimeout(() => { isHolding2x = false; }, 50);
        }
      };

      videoEl.addEventListener('mousedown', startHold);
      videoEl.addEventListener('touchstart', startHold, { passive: true });
      videoEl.addEventListener('mouseup', endHold);
      videoEl.addEventListener('mouseleave', endHold);
      videoEl.addEventListener('touchend', endHold);
      videoEl.addEventListener('touchcancel', endHold);

      // Single-tap pause/play & Double-tap heart like
      videoEl.addEventListener('click', () => {
        if (isHolding2x) return;

        if (tapTimer) {
          clearTimeout(tapTimer);
          tapTimer = null;

          const heart = document.createElement('div');
          heart.className = 'double-tap-heart';
          heart.textContent = '❤️';
          card.appendChild(heart);
          setTimeout(() => heart.remove(), 800);

          card.querySelector('.like-btn').click();
        } else {
          tapTimer = setTimeout(() => {
            tapTimer = null;
            if (videoEl.paused) {
              videoEl.play().catch(() => {});
            } else {
              videoEl.pause();
            }
          }, 250);
        }
      });

      // Like toggle
      card.querySelector('.like-btn').addEventListener('click', async (e) => {
        const countSpan = e.currentTarget.querySelector('span');
        const res = await fetch(`/api/videos/${v._id}/like`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUserId })
        });
        const data = await res.json();
        let count = parseInt(countSpan.textContent, 10);
        countSpan.textContent = data.liked ? count + 1 : Math.max(0, count - 1);
      });

      // Comment drawer open
      card.querySelector('.comment-btn').addEventListener('click', () => openCommentDrawer(v._id));

      // Share drawer open (with full video object for DM reel cards)
      card.querySelector('.share-btn').addEventListener('click', () => openShareDrawer(v));

      // Save to Cravings Folder drawer
      card.querySelector('.save-btn').addEventListener('click', (e) => {
        const span = e.currentTarget.querySelector('span');
        openFolderDrawer(v._id, span);
      });

      // Duet / Stitch reaction upload
      card.querySelector('.duet-btn').addEventListener('click', () => {
        window.location.href = `/upload.html?duetId=${v._id}&duetUser=${encodeURIComponent(v.creatorName || 'chef')}`;
      });

      // Not Interested button
      card.querySelector('.hide-btn').addEventListener('click', async () => {
        await fetch(`/api/videos/${v._id}/not-interested`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUserId })
        }).catch(() => {});
        card.remove();
        showPromoToast('🚫 Dish hidden from your feed');
      });

      // Open Recipe Drawer
      const recipeBtn = card.querySelector('.recipe-btn');
      if (recipeBtn) {
        recipeBtn.addEventListener('click', () => openRecipeDrawer(v));
      }

      // Order Now / Tip Chef Button
      const orderTipBtn = card.querySelector('.order-tip-btn');
      if (orderTipBtn) {
        orderTipBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          fetch(`/api/videos/${v._id}/ad-click`, { method: 'POST' }).catch(() => {});
          window.open(orderTipBtn.dataset.url, '_blank', 'noopener,noreferrer');
        });
      }

      // One-Tap Copy Promo Code Banner
      const promoBannerEl = card.querySelector('.promo-copy-banner');
      if (promoBannerEl) {
        promoBannerEl.addEventListener('click', async (e) => {
          e.stopPropagation();
          const code = promoBannerEl.dataset.code;
          const tag = promoBannerEl.querySelector('.promo-copy-tag');
          try {
            await navigator.clipboard.writeText(code);
          } catch (_) {
            const temp = document.createElement('textarea');
            temp.value = code;
            document.body.appendChild(temp);
            temp.select();
            document.execCommand('copy');
            temp.remove();
          }
          if (tag) tag.textContent = '✅ Copied';
          showPromoToast(`✅ Code "${code}" Copied!`);
          setTimeout(() => {
            if (tag) tag.textContent = '📋 Copy';
          }, 2000);
        });
      }

      // Interactive 1-5 Star Dish Rating
      const starBtns = card.querySelectorAll('.star-btn');
      const ratingSummaryEl = card.querySelector('.rating-summary');
      starBtns.forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const chosenStars = parseInt(btn.dataset.star, 10);
          starBtns.forEach((s) => {
            s.classList.toggle('active', parseInt(s.dataset.star, 10) <= chosenStars);
          });
          try {
            const res = await fetch(`/api/videos/${v._id}/rate`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: currentUserId, stars: chosenStars })
            });
            const data = await res.json();
            if (data.success && ratingSummaryEl) {
              ratingSummaryEl.textContent = `⭐ ${data.avgRating} (${data.ratingCount})`;
              showPromoToast(`⭐ Rated Dish ${chosenStars}/5!`);
            }
          } catch (_) {}
        });
      });

      videoFeed.appendChild(card);
      observer.observe(card);
    });
  } catch (err) {
    videoFeed.innerHTML = '<p style="padding:20px;text-align:center;">Failed to load feed.</p>';
  }
}

function openRecipeDrawer(video) {
  clearInterval(activeCookTimer);
  const ingredients = video.ingredients || [];
  const steps = video.steps || [];

  const ingHtml = ingredients.length
    ? `<div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px;">
         <h4 style="margin:0;">🛒 Shopping List</h4>
         <button id="copyShopListBtn" class="mini-pill-btn secondary">📋 Copy List</button>
       </div>
       <div id="shopChecklist" style="margin-top:6px;">
         ${ingredients
           .map(
             (item, idx) => `
             <label class="shop-item-row" data-idx="${idx}">
               <input type="checkbox" />
               <span>${item}</span>
             </label>`
           )
           .join('')}
       </div>`
    : '';

  const stepList = steps.map((s) => `<li>${s}</li>`).join('');

  drawerBody.innerHTML = `
    <p><strong>${video.caption}</strong></p>
    ${video.location ? `<p>📍 Location: ${video.location}</p>` : ''}
    ${video.priceTag ? `<p>💰 Price: ${video.priceTag} ${video.priceRange ? `(${video.priceRange})` : ''}</p>` : ''}

    <div class="cook-timer-box">
      <div>
        <div style="font-size:11px; color:#aaa; font-weight:600;">⏱️ COOK WITH ME TIMER</div>
        <div class="timer-display" id="cookTimerDisplay">05:00</div>
      </div>
      <div class="timer-controls">
        <button class="mini-pill-btn secondary" id="timerAddBtn">+1m</button>
        <button class="mini-pill-btn" id="timerStartBtn">Start</button>
        <button class="mini-pill-btn secondary" id="timerResetBtn">Reset</button>
      </div>
    </div>

    ${ingHtml}
    ${stepList ? `<h4>👨‍🍳 Cooking Steps</h4><ol>${stepList}</ol>` : ''}
  `;

  // Cook With Me Timer logic
  let secondsLeft = 300;
  let timerRunning = false;
  const displayEl = document.getElementById('cookTimerDisplay');
  const startBtn = document.getElementById('timerStartBtn');
  const addBtn = document.getElementById('timerAddBtn');
  const resetBtn = document.getElementById('timerResetBtn');

  function updateTimerText() {
    const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
    const secs = String(secondsLeft % 60).padStart(2, '0');
    displayEl.textContent = `${mins}:${secs}`;
  }

  addBtn.onclick = () => {
    secondsLeft += 60;
    updateTimerText();
  };

  resetBtn.onclick = () => {
    clearInterval(activeCookTimer);
    timerRunning = false;
    secondsLeft = 300;
    startBtn.textContent = 'Start';
    updateTimerText();
  };

  startBtn.onclick = () => {
    if (timerRunning) {
      clearInterval(activeCookTimer);
      timerRunning = false;
      startBtn.textContent = 'Resume';
      return;
    }
    timerRunning = true;
    startBtn.textContent = 'Pause';
    activeCookTimer = setInterval(() => {
      if (secondsLeft <= 0) {
        clearInterval(activeCookTimer);
        timerRunning = false;
        startBtn.textContent = 'Done!';
        showPromoToast('⏰ Cooking timer finished!');
        return;
      }
      secondsLeft--;
      updateTimerText();
    }, 1000);
  };

  // Checkable Shopping List & Copy
  drawerBody.querySelectorAll('.shop-item-row input').forEach((cb) => {
    cb.addEventListener('change', () => {
      cb.parentElement.classList.toggle('checked', cb.checked);
    });
  });

  const copyShopBtn = document.getElementById('copyShopListBtn');
  if (copyShopBtn) {
    copyShopBtn.onclick = async () => {
      const text = `🛒 Ingredients for ${video.caption || 'Recipe'}:\n` + ingredients.map((i) => `• ${i}`).join('\n');
      await navigator.clipboard.writeText(text).catch(() => {});
      showPromoToast('✅ Shopping list copied!');
    };
  }

  recipeDrawer.classList.add('open');
  drawerBackdrop.classList.remove('hidden');
}

function renderSingleComment(c) {
  const likesArr = c.likes || [];
  const isLiked = likesArr.includes(currentUserId);
  const repliesHtml = (c.replies || [])
    .map(
      (r) => `
      <div style="margin-left:18px; margin-top:6px; padding-left:10px; border-left:2px solid #333; font-size:13px; color:#d1d1d6;">
        <a href="/user.html?u=${encodeURIComponent(r.username)}" style="color:#ff8a65; font-weight:700; text-decoration:none;">@${r.username}</a>: ${formatRichText(r.text)}
      </div>`
    )
    .join('');

  return `
    <div class="comment-item" data-cid="${c._id}" style="margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid #242428;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div style="flex:1;">
          <a href="/user.html?u=${encodeURIComponent(c.username)}" style="color:#ffd180; font-weight:700; text-decoration:none;">@${c.username}</a>: ${formatRichText(c.text)}
          <div style="margin-top:4px;">
            <button class="reply-comment-btn" data-cid="${c._id}" data-user="${c.username}" style="background:none; border:none; color:#8e8e93; font-size:11px; font-weight:600; cursor:pointer;">Reply</button>
          </div>
        </div>
        <button class="like-comment-btn" data-cid="${c._id}" style="background:none; border:none; color:#fff; font-size:12px; cursor:pointer; display:flex; align-items:center; gap:4px;">
          <span class="c-heart">${isLiked ? '❤️' : '🤍'}</span>
          <span class="c-count" style="color:#aaa;">${likesArr.length}</span>
        </button>
      </div>
      <div class="replies-box">${repliesHtml}</div>
    </div>
  `;
}

function attachCommentEvents() {
  commentList.querySelectorAll('.hashtag-link').forEach((tagEl) => {
    tagEl.onclick = () => {
      closeAllDrawers();
      filterByHashtag(tagEl.dataset.tag);
    };
  });

  commentList.querySelectorAll('.like-comment-btn').forEach((btn) => {
    btn.onclick = async () => {
      const cid = btn.dataset.cid;
      const res = await fetch(`/api/comments/${cid}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUserId })
      });
      const data = await res.json();
      btn.querySelector('.c-heart').textContent = data.liked ? '❤️' : '🤍';
      btn.querySelector('.c-count').textContent = data.count;
    };
  });

  commentList.querySelectorAll('.reply-comment-btn').forEach((btn) => {
    btn.onclick = async () => {
      const cid = btn.dataset.cid;
      const targetUser = btn.dataset.user;
      const replyText = prompt(`Reply to @${targetUser}:`);
      if (!replyText || !replyText.trim()) return;

      const res = await fetch(`/api/comments/${cid}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: currentUsername, text: replyText.trim() })
      });
      const data = await res.json();
      if (data.success) {
        const parentItem = commentList.querySelector(`.comment-item[data-cid="${cid}"] .replies-box`);
        parentItem.insertAdjacentHTML(
          'beforeend',
          `<div style="margin-left:18px; margin-top:6px; padding-left:10px; border-left:2px solid #333; font-size:13px; color:#d1d1d6;">
            <a href="/user.html?u=${encodeURIComponent(data.reply.username)}" style="color:#ff8a65; font-weight:700; text-decoration:none;">@${data.reply.username}</a>: ${formatRichText(data.reply.text)}
          </div>`
        );
        attachCommentEvents();
      }
    };
  });
}

async function openCommentDrawer(videoId) {
  activeCommentVideoId = videoId;
  commentList.innerHTML = '<p style="color:gray;">Loading comments...</p>';
  commentDrawer.classList.add('open');
  drawerBackdrop.classList.remove('hidden');

  const res = await fetch(`/api/videos/${videoId}/comments`);
  const comments = await res.json();

  if (!comments.length) {
    commentList.innerHTML = '<p style="color:gray;">No comments yet. Be the first!</p>';
    return;
  }

  commentList.innerHTML = comments.map(renderSingleComment).join('');
  attachCommentEvents();
}

commentForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!activeCommentVideoId || !commentInput.value.trim()) return;

  const res = await fetch(`/api/videos/${activeCommentVideoId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: currentUsername, text: commentInput.value.trim() })
  });
  const saved = await res.json();

  if (commentList.innerHTML.includes('No comments yet')) commentList.innerHTML = '';
  commentList.insertAdjacentHTML('beforeend', renderSingleComment(saved));
  attachCommentEvents();
  commentInput.value = '';
  commentList.scrollTop = commentList.scrollHeight;
});
async function openShareDrawer(videoObj) {
  activeShareVideo = videoObj;
  if (shareDrawer) shareDrawer.classList.add('open');
  drawerBackdrop.classList.remove('hidden');

  if (recentDmUsersRow && currentUsername !== 'foodie_guest') {
    try {
      const res = await fetch(`/api/messages/inbox/${encodeURIComponent(currentUsername)}`);
      const data = await res.json();
      const partners = (data.conversations || []).slice(0, 5);
      recentDmUsersRow.innerHTML = partners
        .map(
          (c) =>
            `<button class="mini-pill-btn secondary quick-dm-user" data-user="${c.partner}">@${c.partner}</button>`
        )
        .join('');
      recentDmUsersRow.querySelectorAll('.quick-dm-user').forEach((btn) => {
        btn.onclick = () => {
          shareDmUserInput.value = btn.dataset.user;
          sendReelDmBtn.click();
        };
      });
    } catch (_) {}
  }
}

async function openFolderDrawer(videoId, labelSpan) {
  if (!currentUserId || currentUserId === 'guest_user_1') {
    alert('Please log in to save cravings into folders!');
    window.location.href = '/auth.html';
    return;
  }
  activeFolderVideoId = videoId;
  activeFolderBtnSpan = labelSpan;
  folderDrawer.classList.add('open');
  drawerBackdrop.classList.remove('hidden');
  existingFoldersList.innerHTML = '<span style="color:#888; font-size:12px;">Loading folders...</span>';

  try {
    const res = await fetch(`/api/users/${currentUserId}/profile`);
    const data = await res.json();
    const folders = Object.keys(data.savedFolders || {});
    const defaultFolders = ['Must Try', 'Weekend Cravings', 'Quick Recipes'];
    const allFolders = Array.from(new Set([...defaultFolders, ...folders]));

    existingFoldersList.innerHTML = allFolders
      .map(
        (f) =>
          `<button class="mini-pill-btn secondary folder-pick-btn" data-folder="${f}">📁 ${f}</button>`
      )
      .join('');

    existingFoldersList.querySelectorAll('.folder-pick-btn').forEach((btn) => {
      btn.onclick = () => saveVideoToFolder(btn.dataset.folder);
    });
  } catch (_) {
    existingFoldersList.innerHTML = '';
  }
}

async function saveVideoToFolder(folderName) {
  if (!activeFolderVideoId) return;
  const res = await fetch(`/api/videos/${activeFolderVideoId}/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: currentUserId, folder: folderName })
  });
  const data = await res.json();
  if (data.saved) {
    if (activeFolderBtnSpan) activeFolderBtnSpan.textContent = 'Saved!';
    showPromoToast(`📁 Saved to "${folderName}"!`);
    closeAllDrawers();
  }
}

if (saveToNewFolderBtn) {
  saveToNewFolderBtn.addEventListener('click', () => {
    const name = newFolderInput.value.trim() || 'Favorites';
    newFolderInput.value = '';
    saveVideoToFolder(name);
  });
}

if (quickUnsaveBtn) {
  quickUnsaveBtn.addEventListener('click', async () => {
    if (!activeFolderVideoId) return;
    await fetch(`/api/videos/${activeFolderVideoId}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUserId })
    });
    if (activeFolderBtnSpan) activeFolderBtnSpan.textContent = 'Save';
    showPromoToast('Removed from Saved Cravings');
    closeAllDrawers();
  });
}

function closeAllDrawers() {
  clearInterval(activeCookTimer);
  recipeDrawer.classList.remove('open');
  commentDrawer.classList.remove('open');
  if (shareDrawer) shareDrawer.classList.remove('open');
  if (folderDrawer) folderDrawer.classList.remove('open');
  drawerBackdrop.classList.add('hidden');
}

closeDrawerBtn.addEventListener('click', closeAllDrawers);
closeCommentBtn.addEventListener('click', closeAllDrawers);
if (closeShareBtn) closeShareBtn.addEventListener('click', closeAllDrawers);
if (closeFolderBtn) closeFolderBtn.addEventListener('click', closeAllDrawers);
drawerBackdrop.addEventListener('click', closeAllDrawers);

if (copyLinkBtn) {
  copyLinkBtn.addEventListener('click', async () => {
    if (!activeShareVideo) return;
    const shareUrl = `${window.location.origin}/index.html?video=${activeShareVideo._id}`;
    await navigator.clipboard.writeText(shareUrl);
    copyLinkBtn.textContent = '✅ Link Copied!';
    setTimeout(() => {
      copyLinkBtn.textContent = '🔗 Copy Direct Video Link';
      closeAllDrawers();
    }, 900);
  });
}

if (sendReelDmBtn) {
  sendReelDmBtn.addEventListener('click', async () => {
    if (!activeShareVideo) return;
    const toUser = (shareDmUserInput.value || '').replace(/^@/, '').trim();
    if (!toUser) return alert('Enter a username to send this food short!');
    if (currentUsername === 'foodie_guest') {
      alert('Please log in to send DMs!');
      window.location.href = '/auth.html';
      return;
    }

    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: currentUsername,
        to: toUser,
        text: `Check out @${activeShareVideo.creatorName || 'chef'}'s food short!`,
        msgType: 'video',
        meta: {
          videoId: activeShareVideo._id,
          creatorName: activeShareVideo.creatorName || 'chef',
          caption: activeShareVideo.caption || ''
        }
      })
    });
    if (res.ok) {
      shareDmUserInput.value = '';
      showPromoToast(`📩 Sent reel card to @${toUser}!`);
      closeAllDrawers();
    } else {
      alert('Could not send DM to this user.');
    }
  });
}

if (repostStoryBtn) {
  repostStoryBtn.addEventListener('click', async () => {
    if (!activeShareVideo) return;
    repostStoryBtn.textContent = 'Posting to Story...';
    const res = await fetch('/api/stories/repost', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId: activeShareVideo._id, username: currentUsername })
    });
    const data = await res.json();
    if (data.success) {
      repostStoryBtn.textContent = '✅ Added to 24h Story!';
      loadStories();
    } else {
      repostStoryBtn.textContent = '❌ Failed to Repost';
    }
    setTimeout(() => {
      repostStoryBtn.textContent = '➕ Repost to My 24h Story';
      closeAllDrawers();
    }, 900);
  });
}

// Feed Mode Switch (For You vs Following)
forYouTab.addEventListener('click', () => {
  currentFeedMode = 'foryou';
  forYouTab.style.color = '#fff';
  forYouTab.style.borderBottom = '2px solid #ff5722';
  followingTab.style.color = '#888';
  followingTab.style.borderBottom = 'none';
  loadVideos();
});

followingTab.addEventListener('click', () => {
  currentFeedMode = 'following';
  followingTab.style.color = '#fff';
  followingTab.style.borderBottom = '2px solid #ff5722';
  forYouTab.style.color = '#888';
  forYouTab.style.borderBottom = 'none';
  loadVideos();
});

// Category Filter Clicks
categoryPills.addEventListener('click', (e) => {
  if (!e.target.classList.contains('pill')) return;
  categoryPills.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
  e.target.classList.add('active');
  currentCategory = e.target.dataset.cat;
  loadVideos();
});

// Near Me, Dietary & Budget Filters + Auto-Next Toggle
const nearMeBtn = document.getElementById('nearMeBtn');
if (nearMeBtn) {
  nearMeBtn.addEventListener('click', () => {
    if (currentCity) {
      currentCity = '';
      nearMeBtn.classList.remove('active');
      nearMeBtn.textContent = '📍 Near Me';
    } else {
      const city = prompt('Enter your city or area (e.g., Trichy, Chennai, Hyderabad):');
      if (!city || !city.trim()) return;
      currentCity = city.trim();
      nearMeBtn.classList.add('active');
      nearMeBtn.textContent = `📍 ${currentCity}`;
    }
    loadVideos();
  });
}

document.querySelectorAll('.diet-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    const val = btn.dataset.diet;
    if (currentDietary === val) {
      currentDietary = 'All';
      btn.classList.remove('active');
    } else {
      document.querySelectorAll('.diet-pill').forEach((b) => b.classList.remove('active'));
      currentDietary = val;
      btn.classList.add('active');
    }
    loadVideos();
  });
});

document.querySelectorAll('.price-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    const val = btn.dataset.price;
    if (currentPriceRange === val) {
      currentPriceRange = 'All';
      btn.classList.remove('active');
    } else {
      document.querySelectorAll('.price-pill').forEach((b) => b.classList.remove('active'));
      currentPriceRange = val;
      btn.classList.add('active');
    }
    loadVideos();
  });
});

const autoNextBtn = document.getElementById('autoNextBtn');
if (autoNextBtn) {
  autoNextBtn.addEventListener('click', () => {
    isAutoNextEnabled = !isAutoNextEnabled;
    autoNextBtn.textContent = isAutoNextEnabled ? '⏭️ Auto: ON' : '⏭️ Auto: OFF';
    autoNextBtn.style.borderColor = isAutoNextEnabled ? '#ff5722' : '#333';
    autoNextBtn.style.color = isAutoNextEnabled ? '#ffd180' : '#aaa';
    document.querySelectorAll('.video-card video').forEach((vid) => {
      vid.loop = !isAutoNextEnabled;
    });
  });
}
// Live Search Input (if present in index.html)
const searchInput = document.getElementById('searchInput');
if (searchInput) {
  searchInput.addEventListener('input', (e) => {
    currentSearch = e.target.value.trim();
    loadVideos();
  });
}

// Initial load (auto-scroll to shared ?video=ID if present in URL)
loadVideos().then(() => {
  const sharedVideoId = new URLSearchParams(window.location.search).get('video');
  if (sharedVideoId) {
    const targetCard = document.querySelector(`.video-card[data-video-id="${sharedVideoId}"]`);
    if (targetCard) targetCard.scrollIntoView({ behavior: 'smooth' });
  }
});

// --- 24-HOUR FOOD STORIES LOGIC ---
const storyFileInput = document.getElementById('storyFileInput');
const storyList = document.getElementById('storyList');
const storyViewer = document.getElementById('storyViewer');
const storyProgressFill = document.getElementById('storyProgressFill');
const storyCreatorName = document.getElementById('storyCreatorName');
const storyMediaContainer = document.getElementById('storyMediaContainer');
const storyCaptionText = document.getElementById('storyCaptionText');
const closeStoryBtn = document.getElementById('closeStoryBtn');
let storyTimeout = null;
const storyReplyBar = document.getElementById('storyReplyBar');
const storyReplyForm = document.getElementById('storyReplyForm');
const storyReplyInput = document.getElementById('storyReplyInput');
const storyToast = document.getElementById('storyToast');
let activeStory = null;

if (storyFileInput) {
  storyFileInput.addEventListener('change', async () => {
    const file = storyFileInput.files[0];
    if (!file) return;

    const caption = prompt('Add a quick food story caption (optional):') || '';
    const mediaType = file.type.startsWith('video') ? 'video' : 'image';
    const meta = { username: currentUsername, mediaType, caption };

    await fetch('/api/stories', {
      method: 'POST',
      headers: {
        'Content-Type': file.type,
        'x-story-meta': encodeURIComponent(JSON.stringify(meta))
      },
      body: file
    });

    storyFileInput.value = '';
    loadStories();
  });
}

async function loadStories() {
  if (!storyList) return;
  try {
    const res = await fetch('/api/stories');
    const stories = await res.json();
    storyList.innerHTML = '';

    stories.forEach((s) => {
      const item = document.createElement('div');
      item.className = 'story-item';
      item.innerHTML = `
        <div class="story-ring">
          <div class="story-avatar-inner">${s.creatorName[0].toUpperCase()}</div>
        </div>
        <span>@${s.creatorName}</span>
      `;
      item.addEventListener('click', () => openStory(s));
      storyList.appendChild(item);
    });
  } catch (err) {
    console.error('Failed to load stories', err);
  }
}

function showStoryToast(msg) {
  if (!storyToast) return;
  storyToast.textContent = msg;
  storyToast.style.display = 'block';
  setTimeout(() => {
    storyToast.style.display = 'none';
  }, 1800);
}

async function sendStoryReplyToDM(contentText) {
  if (!activeStory || !contentText.trim()) return;
  const sender = localStorage.getItem('username') || currentUsername;
  if (!sender || sender === 'foodie_guest') {
    alert('Please log in to reply to stories!');
    window.location.href = '/auth.html';
    return;
  }

  const storyLabel = activeStory.caption ? `"${activeStory.caption.slice(0, 30)}"` : 'your 24h food story';
  const dmText = `Replied to ${storyLabel}: ${contentText.trim()}`;

  try {
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: sender,
        to: activeStory.creatorName,
        text: dmText
      })
    });
    if (res.ok) {
      showStoryToast(`Sent to @${activeStory.creatorName}'s DMs!`);
    }
  } catch (err) {
    showStoryToast('Could not send reply.');
  }
}

function openStory(story) {
  clearTimeout(storyTimeout);
  activeStory = story;
  storyCreatorName.textContent = `@${story.creatorName}`;
  storyCaptionText.textContent = story.caption;
  storyCaptionText.style.display = story.caption ? 'block' : 'none';

  const myUsername = localStorage.getItem('username') || currentUsername;
  if (storyReplyBar) {
    storyReplyBar.style.display = story.creatorName === myUsername ? 'none' : 'flex';
  }
  if (storyReplyInput) storyReplyInput.value = '';
  if (storyToast) storyToast.style.display = 'none';

  if (story.mediaType === 'video') {
    storyMediaContainer.innerHTML = `<video src="/stream/${story.filename}" autoplay playsinline></video>`;
  } else {
    storyMediaContainer.innerHTML = `<img src="/stream/${story.filename}" alt="Food Story" />`;
  }

  storyViewer.classList.remove('hidden');
  storyProgressFill.style.transition = 'none';
  storyProgressFill.style.width = '0%';

  setTimeout(() => {
    storyProgressFill.style.transition = 'width 5s linear';
    storyProgressFill.style.width = '100%';
  }, 50);

  storyTimeout = setTimeout(closeStory, 5100);
}
// Quick Emoji Reactions (🔥, 🤤, ❤️, 👏)
document.querySelectorAll('.story-react-btn').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    sendStoryReplyToDM(btn.dataset.emoji);
  });
});

// Pause story auto-close while typing a reply
if (storyReplyInput) {
  storyReplyInput.addEventListener('focus', () => {
    clearTimeout(storyTimeout);
    storyProgressFill.style.transition = 'none';
  });
}

// Text reply form submit
if (storyReplyForm) {
  storyReplyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = storyReplyInput.value.trim();
    if (!text) return;
    await sendStoryReplyToDM(text);
    storyReplyInput.value = '';
    storyTimeout = setTimeout(closeStory, 1600);
  });
}

function closeStory() {
  clearTimeout(storyTimeout);
  storyViewer.classList.add('hidden');
  storyMediaContainer.innerHTML = '';
}

if (closeStoryBtn) closeStoryBtn.addEventListener('click', closeStory);
loadStories();

// --- NOTIFICATIONS ACTIVITY DRAWER & UNREAD DM BADGE ---
const activityBtn = document.getElementById('activityBtn');
const activityDot = document.getElementById('activityDot');
const activityDrawer = document.getElementById('activityDrawer');
const closeActivityBtn = document.getElementById('closeActivityBtn');
const activityList = document.getElementById('activityList');
const navUnreadBadge = document.getElementById('navUnreadBadge');

function timeAgoShort(dateStr) {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

async function checkUnreadActivity() {
  const currentUser = localStorage.getItem('craveshorts_user') || localStorage.getItem('username');
  if (!currentUser || currentUser === 'foodie_guest') return;
  try {
    const res = await fetch(`/api/notifications/${encodeURIComponent(currentUser)}`);
    const items = await res.json();
    const hasUnread = Array.isArray(items) && items.some((n) => !n.read);
    if (activityDot) activityDot.style.display = hasUnread ? 'block' : 'none';
  } catch (_) {}

  try {
    const dmRes = await fetch(`/api/messages/inbox/${encodeURIComponent(currentUser)}`);
    const dmData = await dmRes.json();
    if (navUnreadBadge) {
      if (dmData.totalUnread > 0) {
        navUnreadBadge.textContent = dmData.totalUnread;
        navUnreadBadge.style.display = 'inline-flex';
      } else {
        navUnreadBadge.style.display = 'none';
      }
    }
  } catch (_) {}
}

async function openActivityDrawer() {
  const currentUser = localStorage.getItem('craveshorts_user') || localStorage.getItem('username');
  if (!currentUser) {
    window.location.href = '/auth.html';
    return;
  }

  activityDrawer.style.display = 'flex';
  activityList.innerHTML = '<p style="color:#888; text-align:center; font-size:13px; margin-top:24px;">Loading activity...</p>';

  try {
    const res = await fetch(`/api/notifications/${encodeURIComponent(currentUser)}`);
    const items = await res.json();

    if (!items.length) {
      activityList.innerHTML = '<p style="color:#888; text-align:center; font-size:13px; margin-top:24px;">No activity yet. Post a food reel to start getting likes and follows!</p>';
    } else {
      activityList.innerHTML = items
        .map((item) => {
          const badge = item.type === 'like' ? '❤️' : item.type === 'comment' ? '💬' : '👤';
          const targetUrl = item.videoId ? `/?video=${item.videoId}` : `/user.html?u=${encodeURIComponent(item.fromUser)}`;
          const unreadBg = item.read ? 'transparent' : 'rgba(255, 87, 34, 0.12)';
          return `
            <div onclick="window.location.href='${targetUrl}'" style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-radius:12px; background:${unreadBg}; border:1px solid #242424; cursor:pointer;">
              <div style="display:flex; align-items:center; gap:10px;">
                <span style="font-size:18px;">${badge}</span>
                <div style="font-size:13px; color:#eee; line-height:1.35;">
                  <strong style="color:#ff7043;">@${item.fromUser}</strong> ${item.text}
                  <span style="color:#777; font-size:11px; margin-left:6px;">${timeAgoShort(item.createdAt)}</span>
                </div>
              </div>
              <span style="color:#666; font-size:14px;">›</span>
            </div>
          `;
        })
        .join('');
    }

    if (activityDot) activityDot.style.display = 'none';
    await fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: currentUser })
    });
  } catch (err) {
    activityList.innerHTML = '<p style="color:#ff5252; text-align:center; font-size:13px;">Could not load notifications.</p>';
  }
}

if (activityBtn) activityBtn.addEventListener('click', openActivityDrawer);
if (closeActivityBtn) closeActivityBtn.addEventListener('click', () => {
  activityDrawer.style.display = 'none';
});
if (activityDrawer) activityDrawer.addEventListener('click', (e) => {
  if (e.target === activityDrawer) activityDrawer.style.display = 'none';
});

checkUnreadActivity();
setInterval(checkUnreadActivity, 8000);
