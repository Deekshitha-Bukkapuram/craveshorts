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

const currentUserId = localStorage.getItem('userId') || 'guest_user_1';
const currentUsername = localStorage.getItem('username') || 'foodie_guest';
let activeCommentVideoId = null;
let currentCategory = 'All';
let currentFeedMode = 'foryou';

// Auto-play visible video & pause off-screen videos
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      const video = entry.target.querySelector('video');
      if (!video) return;
      if (entry.isIntersecting) {
        video.play().catch(() => {});
      } else {
        video.pause();
        video.currentTime = 0;
      }
    });
  },
  { threshold: 0.7 }
);

async function loadVideos() {
  videoFeed.innerHTML = '<p style="padding:20px;text-align:center;">Loading food shorts...</p>';
  try {
    const url = `/api/videos?category=${encodeURIComponent(currentCategory)}&feed=${currentFeedMode}&userId=${encodeURIComponent(currentUserId)}&search=${encodeURIComponent(currentSearch)}`;
    const res = await fetch(url);
    const videos = await res.json();

    if (!videos.length) {
      const emptyMsg =
        currentFeedMode === 'following'
          ? 'You are not following anyone yet, or they have not posted in this category.'
          : 'No videos in this category yet. Tap "+ Post" to upload one!';
      videoFeed.innerHTML = `<p style="padding:60px 20px;text-align:center;color:gray;">${emptyMsg}</p>`;
      return;
    }

    videoFeed.innerHTML = '';
    videos.forEach((v) => {
      const card = document.createElement('div');
      card.className = 'video-card';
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
      const locationBadge = v.location ? `<span class="badge">📍 ${v.location}</span>` : '';
      const priceBadge = v.priceTag ? `<span class="badge">💰 ${v.priceTag}</span>` : '';
      const hasRecipe = (v.ingredients && v.ingredients.length) || (v.steps && v.steps.length);
      const showFollowBtn = v.creatorId && v.creatorId !== currentUserId;

               </div>
      `;
      const offerBanner = v.promoOffer
        ? `<div style="background:rgba(245,133,41,0.22); border:1px solid #f58529; color:#ffd180; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:600; margin-bottom:6px; display:inline-block;">🎁 ${v.promoOffer}</div>`
        : '';

      // ⬇️ --- PASTE pollHtml HERE --- ⬇️
      const pollHtml = v.poll
        ? `<div class="poll-box" style="background:rgba(20,20,24,0.85); border:1px solid rgba(255,255,255,0.2); border-radius:12px; padding:8px 10px; margin-bottom:8px; backdrop-filter:blur(8px);">
             <div style="font-size:12px; font-weight:700; margin-bottom:6px;">📊 ${v.poll.question}</div>
             <div style="display:flex; gap:6px;">
               <button class="poll-opt" data-opt="0" style="flex:1; background:rgba(255,255,255,0.15); border:none; color:#fff; padding:5px; border-radius:8px; font-size:11px; cursor:pointer;">${v.poll.optionA} (${v.poll.votesA})</button>
               <button class="poll-opt" data-opt="1" style="flex:1; background:rgba(255,255,255,0.15); border:none; color:#fff; padding:5px; border-radius:8px; font-size:11px; cursor:pointer;">${v.poll.optionB} (${v.poll.votesB})</button>
             </div>
           </div>`
        : '';
      // ⬆️ --- END OF pollHtml --- ⬆️

      card.innerHTML = `
        <video src="/stream/${v.filename}" loop playsinline muted></video>

        <div class="video-info">
          <div class="creator-name" style="display:flex; align-items:center; gap:8px;">
            ...
          </div>
          ${pollHtml} <!-- ⬅️ ADD THIS LINE RIGHT ABOVE .caption -->
          <div class="caption">${v.caption}</div>

      // ⬇️ --- REPLACE EVERYTHING BETWEEN HERE --- ⬇️
      const videoEl = card.querySelector('video');
      let tapTimer = null;

      videoEl.addEventListener('click', () => {
        if (tapTimer) {
          // 2nd tap within 250ms = Double Tap Like
          clearTimeout(tapTimer);
          tapTimer = null;

          const heart = document.createElement('div');
          heart.className = 'double-tap-heart';
          heart.textContent = '❤️';
          card.appendChild(heart);
          setTimeout(() => heart.remove(), 800);

          card.querySelector('.like-btn').click();
          .poll-opt
        } else {
          // 1st tap = Wait 250ms, then Pause or Start Video
          tapTimer = setTimeout(() => {
            tapTimer = null;
            if (videoEl.paused) {
              videoEl.muted = false;
              videoEl.play().catch(() => {});
            } else {
              videoEl.pause();
            }
          }, 250);
        }
      });
      // ⬆️ --- AND HERE --- ⬆️

      // Like toggle
      card.querySelector('.like-btn').addEventListener('click', async (e) => {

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

      // Save to Cravings toggle
      card.querySelector('.save-btn').addEventListener('click', async (e) => {
        const span = e.currentTarget.querySelector('span');
        const res = await fetch(`/api/videos/${v._id}/save`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUserId })
        });
        const data = await res.json();
        span.textContent = data.saved ? 'Saved!' : 'Save';
      });

      // Open Recipe Drawer
      const recipeBtn = card.querySelector('.recipe-btn');
      if (recipeBtn) {
        recipeBtn.addEventListener('click', () => openRecipeDrawer(v));
      }

      videoFeed.appendChild(card);
      observer.observe(card);
    });
  } catch (err) {
    videoFeed.innerHTML = '<p style="padding:20px;text-align:center;">Failed to load feed.</p>';
  }
}

function openRecipeDrawer(video) {
  const ingList = (video.ingredients || []).map((i) => `<li>${i}</li>`).join('');
  const stepList = (video.steps || []).map((s) => `<li>${s}</li>`).join('');

  drawerBody.innerHTML = `
    <p><strong>${video.caption}</strong></p>
    ${video.location ? `<p>📍 Location: ${video.location}</p>` : ''}
    ${video.priceTag ? `<p>💰 Price: ${video.priceTag}</p>` : ''}
    ${ingList ? `<h4>Ingredients</h4><ul>${ingList}</ul>` : ''}
    ${stepList ? `<h4>Cooking Steps</h4><ol>${stepList}</ol>` : ''}
  `;
  recipeDrawer.classList.add('open');
  drawerBackdrop.classList.remove('hidden');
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

  commentList.innerHTML = comments
    .map((c) => `<p style="margin-bottom:10px;"><strong>@${c.username}:</strong> ${c.text}</p>`)
    .join('');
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
  commentList.insertAdjacentHTML(
    'beforeend',
    `<p style="margin-bottom:10px;"><strong>@${saved.username}:</strong> ${saved.text}</p>`
  );
  commentInput.value = '';
  commentList.scrollTop = commentList.scrollHeight;
});

function closeAllDrawers() {
  recipeDrawer.classList.remove('open');
  commentDrawer.classList.remove('open');
  drawerBackdrop.classList.add('hidden');
}

closeDrawerBtn.addEventListener('click', closeAllDrawers);
closeCommentBtn.addEventListener('click', closeAllDrawers);
drawerBackdrop.addEventListener('click', closeAllDrawers);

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
  document.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
  e.target.classList.add('active');
  currentCategory = e.target.dataset.cat;
  loadVideos();
});

// Initial load
loadVideos();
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

// Upload a new 24h story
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

// Fetch and render active story circles
async function loadStories() {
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

function openStory(story) {
  clearTimeout(storyTimeout);
  storyCreatorName.textContent = `@${story.creatorName}`;
  storyCaptionText.textContent = story.caption;
  storyCaptionText.style.display = story.caption ? 'block' : 'none';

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

function closeStory() {
  clearTimeout(storyTimeout);
  storyViewer.classList.add('hidden');
  storyMediaContainer.innerHTML = '';
}

closeStoryBtn.addEventListener('click', closeStory);
loadStories();
