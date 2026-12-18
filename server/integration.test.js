const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { io } = require('../client/node_modules/socket.io-client');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');

test(
  'local replica set: account, dispatch, settlement and cancellation',
  { timeout: 30000 },
  async (t) => {
    const uri = 'mongodb://127.0.0.1:27193/eco_test_' + randomUUID() + '?replicaSet=ecoTest';
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
    const adminId = new mongoose.Types.ObjectId();
    await mongoose.connection.db
      .collection('users')
      .insertOne({
        _id: adminId,
        email: 'admin@example.org',
        name: 'Admin',
        phone: '9876500000',
        password: await require('bcryptjs').hash('AdminTest9', 10),
      });
    const api = spawn(process.execPath, ['server.js'], {
      cwd: __dirname,
      env: {
        ...process.env,
        MONGODB_URI: uri,
        JWT_SECRET: randomUUID(),
        PORT: '5098',
        EMAIL_USER: '',
        EMAIL_PASS: '',
        GOOGLE_CLIENT_ID: '',
        ADMIN_USER_IDS: String(adminId),
      },
    });
    api.stderr.pipe(process.stderr);
    t.after(async () => {
      api.kill();
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    for await (const chunk of api.stdout) {
      if (chunk.toString().includes('Server running')) break;
    }
    const base = 'http://127.0.0.1:5098';
    async function call(path, token, body, method = body ? 'POST' : 'GET', expected = 200) {
      const response = await fetch(base + '/api/' + path, {
        method,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (expected) assert.equal(response.status, expected, path + ': ' + data.message);
      return { ...data, code: response.status };
    }
    const account = (i) => ({
      name: 'Tester',
      email: 'test' + i + '@example.org',
      phone: '987654321' + i,
      password: 'Secure123!',
      vehicleNumber: 'DL1234',
      licenseNumber: 'DL123',
      vehicleType: 'cargo_bike',
    });
    const [user, a, b] = await Promise.all(
      ['users', 'riders', 'riders'].map((role, i) =>
        call(role + '/signup', null, account(i), 'POST', 201),
      ),
    );
    for (const role of ['users', 'riders']) {
      const i = role === 'users' ? 0 : 1;
      await call(role + '/login', null, {
        email: account(i).email.toUpperCase(),
        password: account(i).password,
      });
      await call(
        role + '/login',
        null,
        { email: account(i).email, password: 'wrong' },
        'POST',
        401,
      );
      for (const bad of [
        { email: 'bad' },
        { phone: '123456789x' },
        { phone: '12345678900' },
        { phone: '123' },
        { password: 'short' },
      ])
        await call(role + '/signup', null, { ...account(i), ...bad }, 'POST', 400);
      await call(role + '/signup', null, account(i), 'POST', role === 'users' ? 409 : 400);
      await call(role + '/forgot', null, { email: account(i).email }, 'POST', 503);
      await call(role + '/google', null, { credential: 'invalid' }, 'POST', 503);
    }
    await call('users/profile', a.token, undefined, 'GET', 403);
    await call('riders/profile', user.token, undefined, 'GET', 403);
    await call('users/profile', null, undefined, 'GET', 401);
    await call('admin', user.token, undefined, 'GET', 403);
    for (const rider of [a, b])
      await call('riders/availability', rider.token, { isAvailable: true }, 'PUT');
    const sockets = await Promise.all(
      [user, a, b].map(async ({ token }) => {
        const s = io(base, { auth: { token }, transports: ['websocket'] });
        t.after(() => s.disconnect());
        await once(s, 'socket:ready');
        return s;
      }),
    );
    const create = async (coordinates) =>
      (
        await call(
          'users/schedule-pickup',
          user.token,
          {
            coordinates,
            address: 'Test street',
            quantity: '5 kg',
            scrapType: 'paper',
            preferredDate: '2030-10-12',
            preferredTime: 'Morning',
          },
          'POST',
          201,
        )
      ).pickup._id;
    const received = sockets.slice(1).map((s) => once(s, 'pickup:new_request'));
    const id = await create();
    for (const [p] of await Promise.all(received)) assert.equal(p._id, id);
    const accepted = once(sockets[0], 'pickup:accepted');
    const accept = (r, pickupId) => call('riders/accept-pickup', r.token, { pickupId }, 'POST', 0);
    const results = await Promise.all([accept(a, id), accept(b, id)]);
    assert.deepEqual(results.map((r) => r.code).sort(), [200, 409]);
    const winner = results[0].code === 200 ? a : b;
    assert.equal((await accepted)[0].riderId, winner.rider._id);
    assert.equal((await accept(winner, id)).code, 409);
    const status = (status, code = 200) =>
      call(
        'riders/pickups/' + id + '/status',
        winner.token,
        { status, actualWeight: 5 },
        'PATCH',
        code,
      );
    await status('COMPLETED', 400);
    for (const step of require('./utils/pickupLifecycle').ACTIVE_PICKUP_STATUSES.slice(1))
      await status(step);
    await status('COMPLETED');
    await status('COMPLETED', 400);
    assert.equal(
      (await mongoose.connection.db.collection('users').findOne({ email: account(0).email }))
        .walletBalance,
      70,
    );
    const other = await create();
    await call('riders/reject-pickup', a.token, { pickupId: other });
    assert.equal((await accept(a, other)).code, 409);
    await call('riders/availability', b.token, { isAvailable: false }, 'PUT');
    assert.equal((await accept(b, other)).code, 409);
    await call('users/pickups/' + other + '/cancel', user.token, {}, 'PUT');
    await call('riders/availability', b.token, { isAvailable: true }, 'PUT');
    assert.equal((await accept(b, other)).code, 409);
    const coordinates = { lat: 19, lng: 73 };
    await call('riders/availability', a.token, { isAvailable: true, coordinates }, 'PUT');
    const pinned = await create(coordinates);
    assert.equal((await accept(b, pinned)).code, 409);
    assert.equal((await accept(a, pinned)).code, 200);
    const admin = await call('users/login', null, {
      email: 'admin@example.org',
      password: 'AdminTest9',
    });
    const { stats } = await call('admin', admin.token);
    assert.equal(stats.completed, 1);
    assert.equal(stats.cancelled, 1);
    assert.equal(stats.riders, 2);
    await call('admin/pickups/' + pinned + '/cancel', admin.token, {}, 'PUT');
    await call('admin/rider/' + b.rider._id, admin.token, { disabled: true }, 'PATCH');
    await call('riders/profile', b.token, undefined, 'GET', 401);
    const token = 'a'.repeat(64);
    const resetHash = require('node:crypto').createHash('sha256').update(token).digest('hex');
    const users = mongoose.connection.db.collection('users');
    const reset = (code) =>
      call('users/reset', null, { token, newPassword: 'Replacement1' }, 'POST', code);
    await users.updateOne(
      { email: account(0).email },
      { $set: { resetHash, resetUntil: new Date(0) } },
    );
    await reset(400);
    await users.updateOne(
      { email: account(0).email },
      { $set: { resetUntil: new Date(Date.now() + 60000) } },
    );
    await reset(200);
    await reset(400);
    await call('users/profile', user.token, undefined, 'GET', 401);
    await call('users/login', null, { email: account(0).email, password: 'Replacement1' });
  },
);
