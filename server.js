const express = require('express');
const fs = require('fs');
const path = require('path');
const { connectDB, getDB, ObjectId, hashPassword, verifyPassword } = require('./db');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 1. AUTH ROUTES
app.post('/api/signup', async (req, res) => {
  try {
    const { username, password, bio } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    const db = getDB();
    const existing = await db.collection('users').findOne({ username });
    if (existing) return res.status(400).json({ error: 'Username already taken' });

    const newUser = {
      username,
      passwordHash: hashPassword(password),
      bio: bio || 'Food lover 🍜',
      followers: [],
      following: [],
      savedVideos: [],
      createdAt: new Date()
    };

    const result = await db.collection('users').insertOne(newUser);
    res.json({ userId: result.insertedId, username: newUser.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const db = getDB();
    const user = await db.collection('users').findOne({ username });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    res.json({ userId: user._id, username: user.username, savedVideos: user.savedVideos });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. VIDEO UPLOAD (Streams raw binary video + metadata passed via headers)
app.post('/api/upload', (req, res) => {
  const filename = `${Date.now()}-${Math.round(Math.random() * 1e6)}.mp4`;
  const filePath = path.join(__dirname, 'uploads', filename);
  const writeStream = fs.createWriteStream(filePath);

  let uploadedBytes = 0;
  const MAX_BYTES = 20 * 1024 * 1024; // 20MB limit

  req.on('data', (chunk) => {
    uploadedBytes += chunk.length;
    if (uploadedBytes > MAX_BYTES) {
      writeStream.destroy();
      fs.unlink(filePath, () => {});
      return res.status(413).json({ error: 'File exceeds 20MB limit' });
    }
    writeStream.write(chunk);
  });

  req.on('end', async () => {
    writeStream.end();
    try {
      const metadata = JSON.parse(decodeURIComponent(req.headers['x-video-meta'] || '{}'));
      const db = getDB();

      const videoDoc = {
        creatorId: metadata.userId || 'guest',
        creatorName: metadata.username || 'chef_user',
        filename,
        caption: metadata.caption || '',
        category: metadata.category || 'All',
        location: metadata.location || '',
        priceTag: metadata.priceTag || '',
        ingredients: metadata.ingredients || [], // Array of strings
        steps: metadata.steps || [],             // Array of strings
        actionLink: metadata.actionLink || '',
        poll: metadata.poll || null,
        likes: [],
        createdAt: new Date()
      };

      const result = await db.collection('videos').insertOne(videoDoc);
      res.json({ success: true, videoId: result.insertedId });
    } catch (err) {
      res.status(500).json({ error: 'Failed to save video metadata' });
    }
  });
});

// 3. HTTP RANGE VIDEO STREAMING
app.get('/stream/:filename', (req, res) => {
  const filePath = path.join(__dirname, 'uploads', path.basename(req.params.filename));
  if (!fs.existsSync(filePath)) return res.status(404).send('Video not found');

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunksize = end - start + 1;

    const file = fs.createReadStream(filePath, { start, end });
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': 'video/mp4'
    });
    file.pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': fileSize, 'Content-Type': 'video/mp4' });
    fs.createReadStream(filePath).pipe(res);
  }
});

// 4. GET FEED VIDEOS (Supports Category, Following, Search, and Content Preferences)
app.get('/api/videos', async (req, res) => {
  try {
    const { category, feed, userId, search } = req.query;
    const db = getDB();
    const query = {};

    if (category && category !== 'All') {
      query.category = category;
    } else if (userId && ObjectId.isValid(userId)) {
      const user = await db.collection('users').findOne({ _id: new ObjectId(userId) });
      if (user && user.preferences && user.preferences.length) {
        query.category = { $in: user.preferences };
      }
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ caption: regex }, { location: regex }, { creatorName: regex }];
    }

    if (feed === 'following' && userId && ObjectId.isValid(userId)) {
      const user = await db.collection('users').findOne({ _id: new ObjectId(userId) });
      const followingList = user && user.following ? user.following : [];
      query.creatorId = { $in: followingList };
    }

    const videos = await db.collection('videos').find(query).sort({ createdAt: -1 }).toArray();
    res.json(videos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



// 5. LIKE / UNLIKE VIDEO
app.post('/api/videos/:id/like', async (req, res) => {
  try {
    const { userId } = req.body;
    const db = getDB();
    const videoId = new ObjectId(req.params.id);
    const video = await db.collection('videos').findOne({ _id: videoId });

    const alreadyLiked = video.likes.includes(userId);
    const update = alreadyLiked ? { $pull: { likes: userId } } : { $addToSet: { likes: userId } };

    await db.collection('videos').updateOne({ _id: videoId }, update);
    res.json({ liked: !alreadyLiked });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. SAVE TO CRAVINGS (BOOKMARK)
app.post('/api/videos/:id/save', async (req, res) => {
  try {
    const { userId } = req.body;
    const db = getDB();
    const userObjectId = new ObjectId(userId);
    const videoId = req.params.id;

    const user = await db.collection('users').findOne({ _id: userObjectId });
    const alreadySaved = user.savedVideos.includes(videoId);
    const update = alreadySaved ? { $pull: { savedVideos: videoId } } : { $addToSet: { savedVideos: videoId } };

    await db.collection('users').updateOne({ _id: userObjectId }, update);
    res.json({ saved: !alreadySaved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. GET USER PROFILE, UPLOADED SHORTS & SAVED CRAVINGS
app.get('/api/users/:id/profile', async (req, res) => {
  try {
    const db = getDB();
    const userId = req.params.id;
    let user = null;

    if (ObjectId.isValid(userId)) {
      user = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    }

    const myVideos = await db.collection('videos').find({ creatorId: userId }).sort({ createdAt: -1 }).toArray();

    let savedVideos = [];
    if (user && user.savedVideos && user.savedVideos.length) {
      const savedObjectIds = user.savedVideos.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
      savedVideos = await db.collection('videos').find({ _id: { $in: savedObjectIds } }).toArray();
    }

    res.json({
      username: user ? user.username : 'guest_chef',
      bio: user ? user.bio : 'Exploring delicious food shorts!',
      myVideos,
      savedVideos
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. GET COMMENTS FOR A VIDEO
app.get('/api/videos/:id/comments', async (req, res) => {
  try {
    const comments = await getDB()
      .collection('comments')
      .find({ videoId: req.params.id })
      .sort({ createdAt: 1 })
      .toArray();
    res.json(comments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
  await db.collection('notifications').insertOne({
  toUser: video.creatorName,
  text: `@${req.body.username || 'Someone'} interacted with your food short!`,
  createdAt: new Date()
});

// 9. POST A NEW COMMENT
app.post('/api/videos/:id/comments', async (req, res) => {
  try {
    const { username, text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ error: 'Comment text required' });

    const newComment = {
      videoId: req.params.id,
      username: username || 'foodie_guest',
      text: text.trim(),
      createdAt: new Date()
    };

    const result = await getDB().collection('comments').insertOne(newComment);
    res.json({ _id: result.insertedId, ...newComment });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
await db.collection('notifications').insertOne({
  toUser: video.creatorName,
  text: `@${req.body.username || 'Someone'} interacted with your food short!`,
  createdAt: new Date()
});

// 10. FOLLOW / UNFOLLOW CREATOR
app.post('/api/users/:creatorId/follow', async (req, res) => {
  try {
    const { userId } = req.body;
    const { creatorId } = req.params;

    if (!userId || !ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'Please log in to follow creators' });
    }

    const db = getDB();
    const userObjId = new ObjectId(userId);
    const user = await db.collection('users').findOne({ _id: userObjId });

    const alreadyFollowing = user.following && user.following.includes(creatorId);
    const update = alreadyFollowing
      ? { $pull: { following: creatorId } }
      : { $addToSet: { following: creatorId } };

    await db.collection('users').updateOne({ _id: userObjId }, update);
    res.json({ following: !alreadyFollowing });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 11. DELETE A VIDEO (Removes DB record + local .mp4 file)
app.delete('/api/videos/:id', async (req, res) => {
  try {
    const db = getDB();
    const videoId = new ObjectId(req.params.id);
    const video = await db.collection('videos').findOne({ _id: videoId });
    if (!video) return res.status(404).json({ error: 'Video not found' });

    const filePath = path.join(__dirname, 'uploads', video.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await db.collection('videos').deleteOne({ _id: videoId });
    await db.collection('comments').deleteMany({ videoId: req.params.id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 12. DELETE ACCOUNT (Removes user, their videos, files, comments & messages)
app.delete('/api/users/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    if (!ObjectId.isValid(userId)) return res.status(400).json({ error: 'Invalid user' });

    const db = getDB();
    const userVideos = await db.collection('videos').find({ creatorId: userId }).toArray();
    userVideos.forEach((v) => {
      const filePath = path.join(__dirname, 'uploads', v.filename);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    });

    await db.collection('videos').deleteMany({ creatorId: userId });
    await db.collection('users').deleteOne({ _id: new ObjectId(userId) });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 13. SAVE CONTENT PREFERENCES
app.post('/api/users/:id/preferences', async (req, res) => {
  try {
    const { preferences } = req.body; // Array of categories e.g. ['Street Food', 'Spicy']
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Log in first' });

    await getDB()
      .collection('users')
      .updateOne({ _id: new ObjectId(req.params.id) }, { $set: { preferences } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 14. DIRECT MESSAGING (Fetch & Send Messages)
app.get('/api/messages/:user1/:user2', async (req, res) => {
  try {
    const { user1, user2 } = req.params;
    const messages = await getDB()
      .collection('messages')
      .find({
        $or: [
          { from: user1, to: user2 },
          { from: user2, to: user1 }
        ]
      })
      .sort({ createdAt: 1 })
      .toArray();
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/messages', async (req, res) => {
  try {
    const { from, to, text } = req.body;
    if (!from || !to || !text || !text.trim()) return res.status(400).json({ error: 'Message required' });

    const msg = { from, to, text: text.trim(), createdAt: new Date() };
    const result = await getDB().collection('messages').insertOne(msg);
    res.json({ _id: result.insertedId, ...msg });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 15. UPLOAD A 24-HOUR FOOD STORY (Image or Short Video)
app.post('/api/stories', (req, res) => {
  const meta = JSON.parse(decodeURIComponent(req.headers['x-story-meta'] || '{}'));
  const ext = meta.mediaType === 'video' ? '.mp4' : '.jpg';
  const filename = `story-${Date.now()}-${Math.round(Math.random() * 1e5)}${ext}`;
  const filePath = path.join(__dirname, 'uploads', filename);
  const writeStream = fs.createWriteStream(filePath);

  req.pipe(writeStream);
  writeStream.on('finish', async () => {
    try {
      const storyDoc = {
        creatorName: meta.username || 'foodie_chef',
        filename,
        mediaType: meta.mediaType || 'image',
        caption: meta.caption || '',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // Auto-expires in 24 hours
        createdAt: new Date()
      };
      const result = await getDB().collection('stories').insertOne(storyDoc);
      res.json({ success: true, storyId: result.insertedId });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
});

// 16. GET ACTIVE STORIES (Only those not yet expired)
app.get('/api/stories', async (req, res) => {
  try {
    const activeStories = await getDB()
      .collection('stories')
      .find({ expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(activeStories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 18. GET USER NOTIFICATIONS (Likes, Comments, Follows)
app.get('/api/users/:username/notifications', async (req, res) => {
  try {
    const notes = await getDB()
      .collection('notifications')
      .find({ toUser: req.params.username })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();
    res.json(notes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 19. VOTE ON A VIDEO FOOD POLL
app.post('/api/videos/:id/vote', async (req, res) => {
  try {
    const { optionIndex } = req.body; // 0 or 1
    const field = optionIndex === 0 ? 'poll.votesA' : 'poll.votesB';
    const db = getDB();
    const videoId = new ObjectId(req.params.id);

    await db.collection('videos').updateOne({ _id: videoId }, { $inc: { [field]: 1 } });
    const updated = await db.collection('videos').findOne({ _id: videoId });
    res.json(updated.poll);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 20. INCREMENT 24H STORY VIEW COUNT
app.post('/api/stories/:id/view', async (req, res) => {
  try {
    await getDB()
      .collection('stories')
      .updateOne({ _id: new ObjectId(req.params.id) }, { $inc: { views: 1 } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 21. EXPLORE TRENDING VIDEOS (Sorted by Most Likes)
app.get('/api/explore', async (req, res) => {
  try {
    const videos = await getDB()
      .collection('videos')
      .aggregate([
        { $addFields: { likeCount: { $size: { $ifNull: ['$likes', []] } } } },
        { $sort: { likeCount: -1, createdAt: -1 } },
        { $limit: 30 }
      ])
      .toArray();
    res.json(videos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

connectDB().then(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
});
