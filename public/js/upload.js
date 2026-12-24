const uploadForm = document.getElementById('uploadForm');
const videoFileInput = document.getElementById('videoFile');
const videoPreview = document.getElementById('videoPreview');
const submitBtn = document.getElementById('submitBtn');
const statusMsg = document.getElementById('statusMsg');

let selectedFile = null;

// Preview video & validate size + duration before uploading
videoFileInput.addEventListener('change', () => {
  statusMsg.textContent = '';
  const file = videoFileInput.files[0];
  if (!file) return;

  const MAX_SIZE = 20 * 1024 * 1024; // 20MB
  if (file.size > MAX_SIZE) {
    statusMsg.textContent = 'File is too large! Please pick a video under 20MB.';
    videoFileInput.value = '';
    videoPreview.style.display = 'none';
    selectedFile = null;
    return;
  }

  const fileURL = URL.createObjectURL(file);
  videoPreview.src = fileURL;
  videoPreview.style.display = 'block';

  videoPreview.onloadedmetadata = () => {
    if (videoPreview.duration > 60) {
      statusMsg.textContent = 'Video is over 60 seconds! Please choose a shorter clip.';
      videoFileInput.value = '';
      videoPreview.style.display = 'none';
      selectedFile = null;
    } else {
      selectedFile = file;
    }
  };
});

// Send raw video binary + metadata header to /api/upload
uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!selectedFile) {
    statusMsg.textContent = 'Please select a valid .mp4 video.';
    return;
  }

  submitBtn.disabled = true;
  statusMsg.textContent = 'Uploading food short...';

  const ingredients = document
    .getElementById('ingredients')
    .value.split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const steps = document
    .getElementById('steps')
    .value.split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const metadata = {
    userId: localStorage.getItem('userId') || 'guest_user_1',
    username: localStorage.getItem('username') || 'foodie_chef',
    caption: document.getElementById('caption').value.trim(),
    category: document.getElementById('category').value,
    location: document.getElementById('location').value.trim(),
    priceTag: document.getElementById('priceTag').value.trim(),
    actionLink: document.getElementById('actionLink').value.trim(),
    ingredients,
    steps
  };

  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'video/mp4',
        'x-video-meta': encodeURIComponent(JSON.stringify(metadata))
      },
      body: selectedFile
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');

    statusMsg.textContent = 'Uploaded! Redirecting to feed...';
    setTimeout(() => {
      window.location.href = '/index.html';
    }, 800);
  } catch (err) {
    statusMsg.textContent = err.message;
    submitBtn.disabled = false;
  }
});
