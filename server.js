const express = require('express');
const fs = require('fs');
const path = require('path');
const { ObjectId } = require('mongodb');
const { connectDB, getDB, hashPassword, verifyPassword } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// 1. SIGN UP
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    const db = getDB();
    const existing = await db.collection('users').findOne({ $or: [{ email }, { username }] });
    if (existing) return res.status(400).json({ error: 'Username or email already exists' });

    const newUser = {
      username: username.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hashPassword(password),
      bio: 'Foodie & creator on CraveShorts 🍽️',
      profilePic: '',
      followers: [],
      following: [],
      savedVideos: [],
      savedFolders: {},
      watchHistory: [],
      notInterested: [],
      preferences: [],
      blockedUsers: [],
      isVerified: false,
      createdAt: new Date()
    };

    const result = await db.collection('users').insertOne(newUser);
    res.json({ userId: result.insertedId.toString(), username: newUser.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. LOG IN
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, username, password } = req.body;
    const identifier = (email || username || '').trim();
    const db = getDB();
    const user = await db.collection('users').findOne({
      $or: [
        { email: identifier.toLowerCase() },
        { username: identifier }
      ]
    });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid username/email or password' });
    }
    res.json({ userId: user._id.toString(), username: user.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. RAW .MP4 VIDEO UPLOAD (With Dietary, Spice, Budget & Duet fields)
app.post('/api/videos', (req, res) => {
  const metaHeader = req.headers['x-video-meta'];
  if (!metaHeader) return res.status(400).json({ error: 'Missing video metadata' });

  const meta = JSON.parse(decodeURIComponent(metaHeader));
  const filename = `short-${Date.now()}-${Math.round(Math.random() * 1e5)}.mp4`;
  const filePath = path.join(uploadsDir, filename);
  const writeStream = fs.createWriteStream(filePath);

  req.pipe(writeStream);
  writeStream.on('finish', async () => {
    try {
      const videoDoc = {
        creatorId: meta.creatorId || 'guest_user_1',
        creatorName: meta.creatorName || 'foodie_chef',
        filename,
        caption: meta.caption || '',
        category: meta.category || 'Street Food',
        location: meta.location || '',
        priceTag: meta.priceTag || '',
        priceRange: meta.priceRange || '',
        dietary: meta.dietary || '',
        spiceLevel: meta.spiceLevel || '',
        duetFromId: meta.duetFromId || '',
        duetFromUser: meta.duetFromUser || '',
        ingredients: meta.ingredients || [],
        steps: meta.steps || [],
        poll: meta.poll || null,
        orderLink: meta.orderLink || '',
        isSponsored: Boolean(meta.isSponsored),
        promoOffer: meta.promoOffer || '',
        editMeta: meta.editMeta || null,
        views: 0,
        adClicks: 0,
        ratings: [],
        likes: [],
        reportCount: 0,
        createdAt: new Date()
      };
      const result = await getDB().collection('videos').insertOne(videoDoc);
      res.json({ success: true, videoId: result.insertedId });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  writeStream.on('error', (err) => {
    res.status(500).json({ error: err.message });
  });
});
// 4. HTTP 206 PARTIAL-CONTENT STREAMING (Videos, Avatars, Stories & DM Photos)
app.get('/stream/:filename', (req, res) => {
  const filePath = path.join(uploadsDir, path.basename(req.params.filename));
  if (!fs.existsSync(filePath)) return res.status(404).end();

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'video/mp4';

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunkSize = end - start + 1;
    const file = fs.createReadStream(filePath, { start, end });

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType
    });
    file.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

// 5. GET FEED VIDEOS (Category, Following, Search, Near Me, Dietary, Budget, Verified & Block/NotInterested Filtering)
app.get('/api/videos', async (req, res) => {
  try {
    const db = getDB();
    const { category, feed, userId, search, city, dietary, priceRange } = req.query;
    const query = { reportCount: { $not: { $gte: 3 } } };

    if (userId && ObjectId.isValid(userId)) {
      const me = await db.collection('users').findOne({ _id: new ObjectId(userId) });
      if (me && me.blockedUsers && me.blockedUsers.length) {
        query.creatorName = { $nin: me.blockedUsers };
      }
      if (me && me.notInterested && me.notInterested.length) {
        const hiddenIds = me.notInterested.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
        if (hiddenIds.length) {
          query._id = { $nin: hiddenIds };
        }
      }
    }

    if (category && category !== 'All') query.category = category;
    if (city && city.trim()) {
      query.location = { $regex: city.trim(), $options: 'i' };
    }
    if (dietary && dietary !== 'All') {
      query.dietary = dietary;
    }
    if (priceRange && priceRange !== 'All') {
      query.priceRange = priceRange;
    }
    if (search) {
      query.$or = [
        { caption: { $regex: search, $options: 'i' } },
        { location: { $regex: search, $options: 'i' } },
        { creatorName: { $regex: search, $options: 'i' } }
      ];
    }

    if (feed === 'following' && userId && ObjectId.isValid(userId)) {
      const user = await db.collection('users').findOne({ _id: new ObjectId(userId) });
      const followingList = user && user.following ? user.following : [];
      query.creatorId = { $in: followingList };
    }

    const videos = await db
      .collection('videos')
      .find(query)
      .sort({ isSponsored: -1, createdAt: -1 })
      .limit(50)
      .toArray();

    const verifiedUsers = await db
      .collection('users')
      .find({ isVerified: true })
      .project({ username: 1 })
      .toArray();
    const verifiedSet = new Set(verifiedUsers.map((u) => u.username));

    const enrichedVideos = videos.map((v) => ({
      ...v,
      isVerified: verifiedSet.has(v.creatorName)
    }));

    res.json(enrichedVideos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. LIKE / UNLIKE VIDEO
app.post('/api/videos/:id/like', async (req, res) => {
  try {
    const db = getDB();
    const videoId = new ObjectId(req.params.id);
    const { userId } = req.body;
    const video = await db.collection('videos').findOne({ _id: videoId });
    if (!video) return res.status(404).json({ error: 'Video not found' });

    const alreadyLiked = video.likes && video.likes.includes(userId);
    const update = alreadyLiked ? { $pull: { likes: userId } } : { $addToSet: { likes: userId } };
    await db.collection('videos').updateOne({ _id: videoId }, update);

    if (!alreadyLiked && video.creatorName) {
      let likerName = 'Someone';
      if (userId && ObjectId.isValid(userId)) {
        const liker = await db.collection('users').findOne({ _id: new ObjectId(userId) });
        if (liker && liker.username) likerName = liker.username;
      }
      await createNotification({
        toUser: video.creatorName,
        fromUser: likerName,
        type: 'like',
        text: `liked your food short "${(video.caption || '').slice(0, 30)}"`,
        videoId: video._id.toString()
      });
    }

    res.json({ liked: !alreadyLiked });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// 7. SAVE / UNSAVE VIDEO TO CRAVINGS (WITH OPTIONAL FOLDER)
app.post('/api/videos/:id/save', async (req, res) => {
  try {
    const { userId, folder } = req.body;
    if (!userId || !ObjectId.isValid(userId)) return res.status(400).json({ error: 'Log in to save cravings' });

    const db = getDB();
    const userObjId = new ObjectId(userId);
    const user = await db.collection('users').findOne({ _id: userObjId });
    const videoId = req.params.id;
    const alreadySaved = user.savedVideos && user.savedVideos.includes(videoId);

    if (folder && folder.trim()) {
      const cleanFolder = folder.trim().slice(0, 30);
      await db.collection('users').updateOne(
        { _id: userObjId },
        {
          $addToSet: {
            savedVideos: videoId,
            [`savedFolders.${cleanFolder}`]: videoId
          }
        }
      );
      return res.json({ saved: true, folder: cleanFolder });
    }

    const update = alreadySaved
      ? { $pull: { savedVideos: videoId } }
      : { $addToSet: { savedVideos: videoId } };

    await db.collection('users').updateOne({ _id: userObjId }, update);
    res.json({ saved: !alreadySaved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7B. RECORD WATCH HISTORY (LAST 20 RECENTLY WATCHED)
app.post('/api/users/:id/history', async (req, res) => {
  try {
    const userId = req.params.id;
    const { videoId } = req.body;
    if (!ObjectId.isValid(userId) || !videoId) return res.json({ success: false });

    const db = getDB();
    const userObjId = new ObjectId(userId);
    await db.collection('users').updateOne({ _id: userObjId }, { $pull: { watchHistory: videoId } });
    await db.collection('users').updateOne(
      { _id: userObjId },
      { $push: { watchHistory: { $each: [videoId], $position: 0, $slice: 20 } } }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7C. MARK VIDEO AS NOT INTERESTED
app.post('/api/videos/:id/not-interested', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId || !ObjectId.isValid(userId)) return res.json({ success: true });

    await getDB()
      .collection('users')
      .updateOne({ _id: new ObjectId(userId) }, { $addToSet: { notInterested: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// USER PROFILE (UPLOADED SHORTS, SAVED CRAVINGS, FOLDERS, WATCH HISTORY & ANALYTICS)
app.get('/api/users/:id/profile', async (req, res) => {
  try {
    const db = getDB();
    const userId = req.params.id;
    let user = null;

    if (ObjectId.isValid(userId)) {
      user = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    }

    const rawMyVideos = await db.collection('videos').find({ creatorId: userId }).sort({ createdAt: -1 }).toArray();
    const myVideoIds = rawMyVideos.map((v) => v._id.toString());

    const saveCountsMap = {};
    if (myVideoIds.length) {
      const savers = await db
        .collection('users')
        .find({ savedVideos: { $in: myVideoIds } })
        .project({ savedVideos: 1 })
        .toArray();
      savers.forEach((u) => {
        (u.savedVideos || []).forEach((vid) => {
          if (myVideoIds.includes(vid)) {
            saveCountsMap[vid] = (saveCountsMap[vid] || 0) + 1;
          }
        });
      });
    }

    const myVideos = rawMyVideos.map((v) => ({
      ...v,
      savesCount: saveCountsMap[v._id.toString()] || 0
    }));

    let savedVideos = [];
    if (user && user.savedVideos && user.savedVideos.length) {
      const savedObjectIds = user.savedVideos.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
      savedVideos = await db.collection('videos').find({ _id: { $in: savedObjectIds } }).toArray();
    }

    let historyVideos = [];
    if (user && user.watchHistory && user.watchHistory.length) {
      const histIds = user.watchHistory.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
      const foundHist = await db.collection('videos').find({ _id: { $in: histIds } }).toArray();
      const histMap = new Map(foundHist.map((v) => [v._id.toString(), v]));
      historyVideos = user.watchHistory.map((id) => histMap.get(id)).filter(Boolean);
    }

    res.json({
      username: user ? user.username : 'guest_chef',
      bio: user && user.bio !== undefined ? user.bio : 'Exploring delicious food shorts!',
      profilePic: user && user.profilePic ? user.profilePic : '',
      isVerified: Boolean(user && user.isVerified),
      createdAt: user && user.createdAt ? user.createdAt : new Date(),
      followersCount: user && user.followers ? user.followers.length : 0,
      followingCount: user && user.following ? user.following.length : 0,
      savedFolders: user && user.savedFolders ? user.savedFolders : {},
      myVideos,
      savedVideos,
      historyVideos
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE PROFILE BIO
app.post('/api/users/:id/bio', async (req, res) => {
  try {
    const db = getDB();
    const userId = req.params.id;
    if (!ObjectId.isValid(userId)) return res.status(400).json({ error: 'Please log in to edit your profile' });

    const bio = (req.body.bio || '').trim().slice(0, 150);
    await db.collection('users').updateOne({ _id: new ObjectId(userId) }, { $set: { bio } });
    res.json({ success: true, bio });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPLOAD REAL PROFILE PHOTO
app.post('/api/users/:id/avatar', (req, res) => {
  const userId = req.params.id;
  if (!ObjectId.isValid(userId)) return res.status(400).json({ error: 'Please log in to upload a photo' });

  const contentType = req.headers['content-type'] || 'image/jpeg';
  const ext = contentType.includes('png') ? '.png' : contentType.includes('webp') ? '.webp' : '.jpg';
  const filename = `avatar_${userId}_${Date.now()}${ext}`;
  const filePath = path.join(uploadsDir, filename);

  const writeStream = fs.createWriteStream(filePath);
  req.pipe(writeStream);

  writeStream.on('finish', async () => {
    try {
      const db = getDB();
      await db.collection('users').updateOne(
        { _id: new ObjectId(userId) },
        { $set: { profilePic: filename } }
      );
      res.json({ success: true, profilePic: filename });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  writeStream.on('error', (err) => {
    res.status(500).json({ error: err.message });
  });
});

// PUBLIC CREATOR PROFILE BY USERNAME
app.get('/api/creators/:username', async (req, res) => {
  try {
    const db = getDB();
    const targetUsername = req.params.username;
    const viewerId = req.query.viewerId || '';

    const user = await db.collection('users').findOne({ username: targetUsername });
    const videos = await db
      .collection('videos')
      .find({ creatorName: targetUsername })
      .sort({ createdAt: -1 })
      .toArray();

    const followers = user && user.followers ? user.followers : [];
    const following = user && user.following ? user.following : [];

    res.json({
      userId: user ? user._id.toString() : '',
      username: targetUsername,
      bio: user && user.bio ? user.bio : 'Foodie & creator on CraveShorts 🍽️',
      profilePic: user && user.profilePic ? user.profilePic : '',
      isVerified: Boolean(user && user.isVerified),
      createdAt: user && user.createdAt ? user.createdAt : new Date(),
      followersCount: followers.length,
      followingCount: following.length,
      isFollowing: viewerId ? followers.includes(viewerId) : false,
      videos
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// REPOST AN EXISTING FOOD SHORT TO 24H STORY
app.post('/api/stories/repost', async (req, res) => {
  try {
    const db = getDB();
    const { videoId, username } = req.body;
    if (!ObjectId.isValid(videoId)) return res.status(400).json({ error: 'Invalid video ID' });

    const video = await db.collection('videos').findOne({ _id: new ObjectId(videoId) });
    if (!video) return res.status(404).json({ error: 'Video not found' });

    const newStory = {
      creatorName: username || 'foodie_guest',
      filename: video.filename,
      mediaType: 'video',
      caption: `Reposted @${video.creatorName || 'chef'}: ${video.caption || ''}`.slice(0, 120),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdAt: new Date()
    };

    const result = await db.collection('stories').insertOne(newStory);
    res.json({ success: true, storyId: result.insertedId });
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
      likes: [],
      replies: [],
      createdAt: new Date()
    };

    const db = getDB();
    const result = await db.collection('comments').insertOne(newComment);

    if (ObjectId.isValid(req.params.id)) {
      const video = await db.collection('videos').findOne({ _id: new ObjectId(req.params.id) });
      if (video && video.creatorName) {
        await createNotification({
          toUser: video.creatorName,
          fromUser: username || 'Someone',
          type: 'comment',
          text: `commented: "${text.trim().slice(0, 40)}"`,
          videoId: video._id.toString()
        });
      }
    }

    res.json({ _id: result.insertedId, ...newComment });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9B. LIKE / UNLIKE A COMMENT
app.post('/api/comments/:commentId/like', async (req, res) => {
  try {
    const { commentId } = req.params;
    const { userId } = req.body;
    if (!ObjectId.isValid(commentId)) return res.status(400).json({ error: 'Invalid comment ID' });

    const db = getDB();
    const cObjId = new ObjectId(commentId);
    const comment = await db.collection('comments').findOne({ _id: cObjId });
    if (!comment) return res.status(404).json({ error: 'Comment not found' });

    const alreadyLiked = comment.likes && comment.likes.includes(userId);
    const update = alreadyLiked ? { $pull: { likes: userId } } : { $addToSet: { likes: userId } };
    await db.collection('comments').updateOne({ _id: cObjId }, update);

    const newCount = alreadyLiked
      ? Math.max(0, (comment.likes ? comment.likes.length : 1) - 1)
      : (comment.likes ? comment.likes.length : 0) + 1;

    res.json({ liked: !alreadyLiked, count: newCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9C. REPLY TO A COMMENT
app.post('/api/comments/:commentId/reply', async (req, res) => {
  try {
    const { commentId } = req.params;
    const { username, text } = req.body;
    if (!ObjectId.isValid(commentId) || !text || !text.trim()) {
      return res.status(400).json({ error: 'Reply text required' });
    }

    const replyObj = {
      username: username || 'foodie_guest',
      text: text.trim(),
      createdAt: new Date()
    };

    const db = getDB();
    await db.collection('comments').updateOne(
      { _id: new ObjectId(commentId) },
      { $push: { replies: replyObj } }
    );

    res.json({ success: true, reply: replyObj });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. FOLLOW / UNFOLLOW CREATOR
app.post('/api/users/:creatorId/follow', async (req, res) => {
  try {
    const userId = req.body.userId || req.body.followerId;
    const { creatorId } = req.params;

    if (!userId || !ObjectId.isValid(userId) || !ObjectId.isValid(creatorId)) {
      return res.status(400).json({ error: 'Please log in to follow creators' });
    }

    const db = getDB();
    const userObjId = new ObjectId(userId);
    const creatorObjId = new ObjectId(creatorId);
    const user = await db.collection('users').findOne({ _id: userObjId });
    const creator = await db.collection('users').findOne({ _id: creatorObjId });

    const alreadyFollowing = user.following && user.following.includes(creatorId);
    if (alreadyFollowing) {
      await db.collection('users').updateOne({ _id: userObjId }, { $pull: { following: creatorId } });
      await db.collection('users').updateOne({ _id: creatorObjId }, { $pull: { followers: userId } });
    } else {
      await db.collection('users').updateOne({ _id: userObjId }, { $addToSet: { following: creatorId } });
      await db.collection('users').updateOne({ _id: creatorObjId }, { $addToSet: { followers: userId } });

      if (creator && creator.username && user && user.username) {
        await createNotification({
          toUser: creator.username,
          fromUser: user.username,
          type: 'follow',
          text: 'started following your kitchen'
        });
      }
    }

    res.json({ following: !alreadyFollowing });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 11. DELETE A VIDEO
app.delete('/api/videos/:id', async (req, res) => {
  try {
    const db = getDB();
    const videoId = new ObjectId(req.params.id);
    const video = await db.collection('videos').findOne({ _id: videoId });
    if (!video) return res.status(404).json({ error: 'Video not found' });

    const filePath = path.join(uploadsDir, video.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await db.collection('videos').deleteOne({ _id: videoId });
    await db.collection('comments').deleteMany({ videoId: req.params.id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 12. DELETE ACCOUNT
app.delete('/api/users/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    if (!ObjectId.isValid(userId)) return res.status(400).json({ error: 'Invalid user' });

    const db = getDB();
    const userVideos = await db.collection('videos').find({ creatorId: userId }).toArray();
    userVideos.forEach((v) => {
      const filePath = path.join(uploadsDir, v.filename);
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
    const { preferences } = req.body;
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Log in first' });

    await getDB()
      .collection('users')
      .updateOne({ _id: new ObjectId(req.params.id) }, { $set: { preferences } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// 14. DIRECT MESSAGING SUITE (PART A: Inbox, Search, Typing & Fetch)
const typingStatusMap = new Map();

app.get('/api/messages/inbox/:username', async (req, res) => {
  try {
    const me = req.params.username;
    const db = getDB();
    const msgs = await db
      .collection('messages')
      .find({
        $or: [{ from: me }, { to: me }],
        deletedFor: { $ne: me }
      })
      .sort({ createdAt: -1 })
      .toArray();

    const convMap = new Map();
    let totalUnread = 0;

    msgs.forEach((m) => {
      const partner = m.from === me ? m.to : m.from;
      const isUnread = m.to === me && !m.seen;
      if (isUnread) totalUnread++;

      if (!convMap.has(partner)) {
        const preview = m.msgType === 'photo'
          ? '📷 Photo'
          : m.msgType === 'video'
          ? '🎬 Shared a food short'
          : m.msgType === 'recipe'
          ? '🛒 Shared a recipe list'
          : m.msgType === 'meetup'
          ? '📍 Food meetup invite'
          : m.text;
        convMap.set(partner, {
          partner,
          lastText: preview,
          lastTime: m.createdAt,
          unreadCount: isUnread ? 1 : 0
        });
      } else if (isUnread) {
        convMap.get(partner).unreadCount += 1;
      }
    });

    res.json({
      conversations: Array.from(convMap.values()),
      totalUnread
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/users/search/:query', async (req, res) => {
  try {
    const q = req.params.query.trim();
    if (!q) return res.json([]);
    const users = await getDB()
      .collection('users')
      .find({ username: { $regex: q, $options: 'i' } })
      .project({ username: 1, isVerified: 1, profilePic: 1 })
      .limit(15)
      .toArray();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/messages/typing', (req, res) => {
  const { from, to } = req.body;
  if (from && to) {
    typingStatusMap.set(`${from}->${to}`, Date.now());
  }
  res.json({ success: true });
});

app.get('/api/messages/:user1/:user2', async (req, res) => {
  try {
    const { user1, user2 } = req.params;
    const db = getDB();

    await db.collection('messages').updateMany(
      { from: user2, to: user1, seen: { $ne: true } },
      { $set: { seen: true } }
    );

    const messages = await db
      .collection('messages')
      .find({
        $or: [
          { from: user1, to: user2 },
          { from: user2, to: user1 }
        ],
        deletedFor: { $ne: user1 }
      })
      .sort({ createdAt: 1 })
      .toArray();

    const lastTyped = typingStatusMap.get(`${user2}->${user1}`) || 0;
    const isPartnerTyping = Date.now() - lastTyped < 3500;

    res.json({ messages, isPartnerTyping });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// 14B. DIRECT MESSAGING SUITE (PART B: Send, Photo, Reactions, RSVP, Bulk Delete/Unsend & Clear Chat)
app.post('/api/messages', async (req, res) => {
  try {
    const { from, to, text, msgType = 'text', meta = null, replyTo = null } = req.body;
    if (!from || !to || (!text && !meta)) return res.status(400).json({ error: 'Message required' });

    const db = getDB();
    const recipientUser = await db.collection('users').findOne({ username: to });
    const senderUser = await db.collection('users').findOne({ username: from });
    if (
      (recipientUser && recipientUser.blockedUsers && recipientUser.blockedUsers.includes(from)) ||
      (senderUser && senderUser.blockedUsers && senderUser.blockedUsers.includes(to))
    ) {
      return res.status(403).json({ error: 'Cannot message this user.' });
    }

    typingStatusMap.delete(`${from}->${to}`);

    const msg = {
      from,
      to,
      text: (text || '').trim(),
      msgType,
      meta,
      replyTo,
      reactions: [],
      seen: false,
      deletedFor: [],
      createdAt: new Date()
    };
    const result = await db.collection('messages').insertOne(msg);
    res.json({ _id: result.insertedId, ...msg });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/messages/photo', (req, res) => {
  const contentType = req.headers['content-type'] || 'image/jpeg';
  const ext = contentType.includes('png') ? '.png' : contentType.includes('webp') ? '.webp' : '.jpg';
  const filename = `dm_${Date.now()}_${Math.round(Math.random() * 1e5)}${ext}`;
  const filePath = path.join(uploadsDir, filename);

  const writeStream = fs.createWriteStream(filePath);
  req.pipe(writeStream);
  writeStream.on('finish', () => res.json({ success: true, filename }));
  writeStream.on('error', (err) => res.status(500).json({ error: err.message }));
});

app.post('/api/messages/:id/react', async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid ID' });
    const { username, emoji } = req.body;
    const db = getDB();
    const msgId = new ObjectId(req.params.id);
    const msg = await db.collection('messages').findOne({ _id: msgId });
    if (!msg) return res.status(404).json({ error: 'Not found' });

    const filtered = (msg.reactions || []).filter((r) => r.username !== username);
    if (emoji) filtered.push({ username, emoji });
    await db.collection('messages').updateOne({ _id: msgId }, { $set: { reactions: filtered } });
    res.json({ success: true, reactions: filtered });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/messages/:id/rsvp', async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid ID' });
    const { status } = req.body;
    await getDB()
      .collection('messages')
      .updateOne({ _id: new ObjectId(req.params.id) }, { $set: { 'meta.rsvp': status } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/messages/bulk-action', async (req, res) => {
  try {
    const { messageIds, username, action } = req.body;
    const validIds = (messageIds || []).filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
    if (!validIds.length) return res.json({ success: true });

    const db = getDB();
    if (action === 'unsend') {
      await db.collection('messages').deleteMany({ _id: { $in: validIds }, from: username });
    } else {
      await db.collection('messages').updateMany(
        { _id: { $in: validIds } },
        { $addToSet: { deletedFor: username } }
      );
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/messages/clear-chat', async (req, res) => {
  try {
    const { user1, user2 } = req.body;
    await getDB()
      .collection('messages')
      .updateMany(
        {
          $or: [
            { from: user1, to: user2 },
            { from: user2, to: user1 }
          ]
        },
        { $addToSet: { deletedFor: user1 } }
      );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 15. UPLOAD A 24-HOUR FOOD STORY
app.post('/api/stories', (req, res) => {
  const meta = JSON.parse(decodeURIComponent(req.headers['x-story-meta'] || '{}'));
  const ext = meta.mediaType === 'video' ? '.mp4' : '.jpg';
  const filename = `story-${Date.now()}-${Math.round(Math.random() * 1e5)}${ext}`;
  const filePath = path.join(uploadsDir, filename);
  const writeStream = fs.createWriteStream(filePath);

  req.pipe(writeStream);
  writeStream.on('finish', async () => {
    try {
      const storyDoc = {
        creatorName: meta.username || 'foodie_chef',
        filename,
        mediaType: meta.mediaType || 'image',
        caption: meta.caption || '',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        createdAt: new Date()
      };
      const result = await getDB().collection('stories').insertOne(storyDoc);
      res.json({ success: true, storyId: result.insertedId });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
});

// 16. GET ACTIVE STORIES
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

// 17. TRACK SPONSORED AD CLICKS, VIDEO VIEWS & DISH RATINGS
app.post('/api/videos/:id/ad-click', async (req, res) => {
  try {
    await getDB()
      .collection('videos')
      .updateOne({ _id: new ObjectId(req.params.id) }, { $inc: { adClicks: 1 } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/videos/:id/view', async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid ID' });
    await getDB()
      .collection('videos')
      .updateOne({ _id: new ObjectId(req.params.id) }, { $inc: { views: 1 } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/videos/:id/rate', async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid ID' });
    const userId = req.body.userId || 'guest_user_1';
    const stars = Math.max(1, Math.min(5, parseInt(req.body.stars, 10) || 5));

    const db = getDB();
    const videoId = new ObjectId(req.params.id);
    const video = await db.collection('videos').findOne({ _id: videoId });
    if (!video) return res.status(404).json({ error: 'Video not found' });

    const existingRatings = Array.isArray(video.ratings) ? video.ratings.filter((r) => r.userId !== userId) : [];
    existingRatings.push({ userId, stars });

    await db.collection('videos').updateOne({ _id: videoId }, { $set: { ratings: existingRatings } });

    const totalStars = existingRatings.reduce((sum, r) => sum + r.stars, 0);
    const avgRating = (totalStars / existingRatings.length).toFixed(1);

    res.json({
      success: true,
      avgRating,
      ratingCount: existingRatings.length,
      userStars: stars
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 18. GET USER NOTIFICATIONS (LEGACY ROUTE)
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
    const { optionIndex } = req.body;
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

// 21. EXPLORE TRENDING VIDEOS & FOOD CHALLENGES LEADERBOARD
app.get('/api/explore', async (req, res) => {
  try {
    const emptyArr = new Array();
    const videos = await getDB()
      .collection('videos')
      .aggregate([
        { $match: { reportCount: { $not: { $gte: 3 } } } },
        { $addFields: { likeCount: { $size: { $ifNull: ['$likes', emptyArr] } } } },
        { $sort: { likeCount: -1, createdAt: -1 } },
        { $limit: 30 }
      ])
      .toArray();
    res.json(videos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/challenges', async (req, res) => {
  try {
    const videos = await getDB()
      .collection('videos')
      .find({ reportCount: { $not: { $gte: 3 } }, caption: { $regex: '#', $options: 'i' } })
      .toArray();

    const tagStats = new Map();
    videos.forEach((v) => {
      const tags = (v.caption || '').match(/#[a-zA-Z0-9_]+/g) || [];
      const likes = Array.isArray(v.likes) ? v.likes.length : 0;
      const views = v.views || 0;
      tags.forEach((rawTag) => {
        const key = rawTag.toLowerCase();
        if (!tagStats.has(key)) {
          tagStats.set(key, {
            tag: rawTag,
            entries: 0,
            totalLikes: 0,
            totalViews: 0,
            topCreator: v.creatorName || 'chef',
            topLikes: -1
          });
        }
        const entry = tagStats.get(key);
        entry.entries += 1;
        entry.totalLikes += likes;
        entry.totalViews += views;
        if (likes > entry.topLikes) {
          entry.topLikes = likes;
          entry.topCreator = v.creatorName || 'chef';
        }
      });
    });

    const leaderboard = Array.from(tagStats.values())
      .sort((a, b) => b.totalLikes + b.entries * 2 - (a.totalLikes + a.entries * 2))
      .slice(0, 10);

    res.json(leaderboard);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// Helper function to save a notification (skips notifying yourself)
async function createNotification({ toUser, fromUser, type, text, videoId = null }) {
  if (!toUser || !fromUser || toUser === fromUser) return;
  await getDB().collection('notifications').insertOne({
    toUser,
    fromUser,
    type,
    text,
    videoId,
    read: false,
    createdAt: new Date()
  });
}

// 22. GET USER NOTIFICATIONS (ACTIVITY FEED)
app.get('/api/notifications/:username', async (req, res) => {
  try {
    const items = await getDB()
      .collection('notifications')
      .find({ toUser: req.params.username })
      .sort({ createdAt: -1 })
      .limit(40)
      .toArray();
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 23. MARK ALL NOTIFICATIONS AS READ
app.post('/api/notifications/read', async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) return res.status(400).json({ error: 'Username required' });
    await getDB()
      .collection('notifications')
      .updateMany({ toUser: username, read: false }, { $set: { read: true } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 24. VERIFY / UNVERIFY CREATOR OR RESTAURANT
app.post('/api/admin/verify', async (req, res) => {
  try {
    const { username, verified = true } = req.body;
    if (!username) return res.status(400).json({ error: 'Username required' });

    const result = await getDB()
      .collection('users')
      .updateOne({ username: username.trim() }, { $set: { isVerified: Boolean(verified) } });

    if (!result.matchedCount) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true, username: username.trim(), isVerified: Boolean(verified) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 25. REPORT A VIDEO (AUTO-HIDES AT 3 REPORTS)
app.post('/api/videos/:id/report', async (req, res) => {
  try {
    const { userId, reason } = req.body;
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: 'Invalid video ID' });

    const db = getDB();
    const videoId = new ObjectId(req.params.id);
    const video = await db.collection('videos').findOne({ _id: videoId });
    if (!video) return res.status(404).json({ error: 'Video not found' });

    const reporters = Array.isArray(video.reportedBy) ? video.reportedBy : new Array();
    if (userId && reporters.includes(userId)) {
      return res.json({ success: true, alreadyReported: true });
    }

    await db.collection('videos').updateOne(
      { _id: videoId },
      {
        $addToSet: { reportedBy: userId || 'anonymous' },
        $inc: { reportCount: 1 },
        $push: { reportReasons: { userId, reason: reason || 'Abuse / Spam', createdAt: new Date() } }
      }
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 26. BLOCK / UNBLOCK USER
app.post('/api/users/block', async (req, res) => {
  try {
    const { userId, targetUsername } = req.body;
    if (!userId || !ObjectId.isValid(userId) || !targetUsername) {
      return res.status(400).json({ error: 'Log in to block users' });
    }

    const db = getDB();
    const me = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    if (!me) return res.status(404).json({ error: 'User not found' });

    const alreadyBlocked = me.blockedUsers && me.blockedUsers.includes(targetUsername);
    const update = alreadyBlocked
      ? { $pull: { blockedUsers: targetUsername } }
      : { $addToSet: { blockedUsers: targetUsername } };

    await db.collection('users').updateOne({ _id: new ObjectId(userId) }, update);
    res.json({ blocked: !alreadyBlocked });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

connectDB().then(() => {
  app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
});
