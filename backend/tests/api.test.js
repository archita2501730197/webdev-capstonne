process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_chatbuddy';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_chatbuddy';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/chatbuddy_test';

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const Report = require('../models/Report');

describe('ChatBuddy API (Auth, RBAC, Chats, Messages)', () => {
  let userToken;
  let userRefreshCookie;
  let adminToken;
  let otherUserId;
  let chatId;
  let messageId;

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI, {
      directConnection: true,
      serverSelectionTimeoutMS: 5000,
      driverInfo: { name: 'chatbuddy-test', version: '1.0.0' },
    });
    await Promise.all([
      User.deleteMany({}),
      Chat.deleteMany({}),
      Message.deleteMany({}),
      Report.deleteMany({}),
    ]);

    const adminUser = await User.create({
      name: 'Test Admin',
      username: 'test_admin',
      email: 'admin@test.edu',
      password: 'Password123!',
      role: 'admin',
    });
    expect(adminUser.role).toBe('admin');

    const peerUser = await User.create({
      name: 'Peer User',
      username: 'peer_user',
      email: 'peer@test.edu',
      password: 'Password123!',
      role: 'user',
    });
    otherUserId = String(peerUser._id);
  }, 20000);

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }, 20000);

  test('POST /api/auth/register creates user with httpOnly refresh cookie', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Archita Test',
      username: 'archita_test',
      email: 'archita@test.edu',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.password).toBeUndefined();
    expect(res.headers['set-cookie']).toBeDefined();

    userToken = res.body.accessToken;
    userRefreshCookie = res.headers['set-cookie'];
  });

  test('POST /api/auth/refresh rotates refresh token and revokes old one', async () => {
    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', userRefreshCookie);

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    userToken = res.body.accessToken;

    // Reusing old refresh token should fail with 401
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', userRefreshCookie);
    expect(reuseRes.status).toBe(401);
  });

  test('RBAC blocks regular user from /api/admin/stats (403) and allows admin (200)', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'archita@test.edu',
      password: 'Password123!',
    });
    userToken = loginRes.body.accessToken;

    const denied = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${userToken}`);
    expect(denied.status).toBe(403);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@test.edu',
      password: 'Password123!',
    });
    adminToken = adminLogin.body.accessToken;

    const allowed = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.stats.totalUsers).toBe(3);
  });

  test('Chat & Message lifecycle: create chat, send, cursor paginate, edit, react, search, delete', async () => {
    const chatRes = await request(app)
      .post('/api/chats')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ userId: otherUserId });
    expect(chatRes.status).toBe(201);
    chatId = chatRes.body.chat._id;

    const msgRes = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ chatId, content: 'Testing MongoDB cursor pagination and search' });
    expect(msgRes.status).toBe(201);
    messageId = msgRes.body.message._id;

    const listRes = await request(app)
      .get(`/api/messages/${chatId}?limit=20`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.messages.length).toBe(1);
    expect(listRes.body.hasMore).toBe(false);

    const editRes = await request(app)
      .patch(`/api/messages/${messageId}/edit`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ content: 'Edited MongoDB cursor pagination message' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.message.isEdited).toBe(true);

    const reactRes = await request(app)
      .patch(`/api/messages/${messageId}/react`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ emoji: '🔥' });
    expect(reactRes.status).toBe(200);
    expect(reactRes.body.message.reactions[0].emoji).toBe('🔥');

    const searchRes = await request(app)
      .get(`/api/messages/${chatId}/search?q=cursor`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.messages.length).toBe(1);

    const delRes = await request(app)
      .delete(`/api/messages/${messageId}?mode=everyone`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.message.isDeleted).toBe(true);
  });
});
