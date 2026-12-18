const { chromium } = require('playwright');
const { spawn } = require('child_process'),
  m = require('./server/node_modules/mongoose');
async function run() {
  const uri =
    'mongodb://127.0.0.1:27193/ui_' + require('crypto').randomUUID() + '?replicaSet=ecoTest';
  await m.connect(uri, { serverSelectionTimeoutMS: 2500 });
  const adminId = new m.Types.ObjectId();
  await m.connection.db.collection('users').insertOne({
    _id: adminId,
    name: 'Admin',
    email: 'ops@example.org',
    phone: '9876521000',
    password: await require('./server/node_modules/bcryptjs').hash('TestAdmin9', 10),
  });
  const base = 'http://localhost:5187';
  const api = spawn(process.execPath, ['server.js'], {
    cwd: 'server',
    env: {
      ...process.env,
      MONGODB_URI: uri,
      ADMIN_USER_IDS: adminId.toString(),
      JWT_SECRET: require('crypto').randomUUID(),
      PORT: '5097',
      CLIENT_URL: base,
      EMAIL_USER: '',
      EMAIL_PASS: '',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', '--port', '5187', '--strictPort'],
    {
      cwd: 'client',
      env: { ...process.env, VITE_API_URL: 'http://localhost:5097', VITE_GOOGLE_CLIENT_ID: '' },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  let browser;
  try {
    function ready(child, match) {
      return new Promise((resolve, reject) => {
        child.on('exit', () => reject(Error('Test service exited')));
        child.stdout.on('data', (c) => {
          if (c.toString().includes(match)) resolve();
        });
      });
    }
    await Promise.all([ready(vite, '5187'), ready(api, 'Server running')]);
    browser = await chromium.launch();
    const problems = [];
    const pages = [];
    async function layout(page, view) {
      const original = page.viewportSize();
      if (!(await page.locator('style[data-layout-test]').count())) {
        const style = await page.addStyleTag({
          content: '*{transition:none!important;animation:none!important}',
        });
        await style.evaluate((el) => (el.dataset.layoutTest = 'true'));
      }
      for (const width of [320, 375, 430, 768, 1024, 1198, 1440]) {
        await page.setViewportSize({ width, height: width === 768 ? 490 : 840 });
        const failures = await page.evaluate(() => {
          const errors = [];
          if (document.documentElement.scrollWidth > innerWidth + 1)
            errors.push('body ' + document.documentElement.scrollWidth);
          for (const el of document.querySelectorAll(
            'button,h1,h2,h3,.member-since,.value,.stat-label,select,input,textarea,.stepper-label,.profile-avatar,.notif-dropdown,.form-group,.history-item,.stat-card',
          )) {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height || el.matches('input[type=checkbox]')) continue;
            const label = el.className + ' ' + el.textContent.trim().slice(0, 18);
            if (r.left < -2 || r.right > innerWidth + 2) errors.push(label + ' offscreen');
            if (
              el.clientWidth &&
              el.scrollWidth > el.clientWidth + 3 &&
              !el.matches('input,textarea')
            )
              errors.push(label + ' clipped ' + el.scrollWidth + '/' + el.clientWidth);
            if (
              el.matches('.header-buttons button,.member-since,.profile-info h2,.nav-button') &&
              r.height > 75
            )
              errors.push(label + ' squeezed');
          }
          for (const track of document.querySelectorAll('.rider-orders .pickup-stepper')) {
            const bounds = track.getBoundingClientRect();
            const card = track.parentElement;
            if (bounds.width < card.clientWidth * 0.75 || track.scrollWidth > track.clientWidth + 1)
              errors.push('Collapsed rider tracker: ' + bounds.width);
            for (const node of track.querySelectorAll('.stepper-dot,.stepper-label')) {
              const rect = node.getBoundingClientRect();
              if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)
                errors.push('Tracker content clipped');
            }
          }
          return errors;
        });

        if (failures.length) problems.push(view + ' ' + width + ': ' + failures.join('; '));
      }
      await page.setViewportSize(original);
    }
    for (let i = 0; i < 3; i++) {
      const p = await browser.newPage({ viewport: { width: i === 2 ? 1280 : 375, height: 840 } });
      pages.push(p);
      p.setDefaultTimeout(5000);
      p.on('pageerror', (e) => problems.push(e.message));
      p.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('net::')) problems.push(m.text());
      });
      p.on('response', (r) => {
        if (r.status() >= 400) problems.push(r.status() + ' ' + r.url().split('?')[0]);
      });
      await p.route(/^https:/, (route) => route.abort());
      await p.goto(base);
      if (!i) await layout(p, 'landing');
      if (!i) {
        await p.setViewportSize({ width: 820, height: 1024 });
        console.log('tablet', await p.evaluate(() => document.body.scrollWidth));
        await p.setViewportSize({ width: 375, height: 840 });
      }
      await p.locator(i ? 'header a' : 'a.go').click();
      if (!i) {
        await layout(p, 'login');
        await p.getByText('Forgot password?').click();
        await layout(p, 'recovery');
        await p.getByText('Back to sign in').click();
      }
      await p.getByText('Create an account').click();
      if (i < 2) await layout(p, 'signup' + i);
      for (const [key, val] of Object.entries({
        name: 'Person ' + i,
        email: 'person' + i + '@example.org',
        phone: '987654320' + i,
        password: 'Password9',
        confirm: 'Password9',
        ...(i ? { licenseNumber: 'DL1', vehicleNumber: 'DL2' } : {}),
      }))
        await p.locator('[name=' + key + ']').fill(val);
      await p.locator('button.go').click();
      await p.locator('nav').waitFor();
      await p
        .getByText(/Live Tracking Connected|Dispatch Connected|Connected/i)
        .first()
        .waitFor()
        .catch(() => {});
      await p.reload();
      await p.locator('nav').waitFor();
      if (i) {
        await p.locator('.switch .slider').first().click();
        await p.getByText(/Online .*Accepting/i).waitFor();
        await p.locator('nav button').filter({ hasText: 'Profile' }).click();
        await p.locator('h2').filter({ hasText: 'Person' }).waitFor();
        if (i === 1) await layout(p, 'riderProfile');
        await p.locator('nav button').filter({ hasText: 'Dashboard' }).click();
      }
      console.log(
        'dashboard',
        i,
        await p.evaluate(() => document.body.scrollWidth),
        await p
          .locator('body')
          .innerText()
          .then((x) => x.slice(0, 160)),
      );
    }
    const [u, a, b] = pages;
    await layout(u, 'customer');
    await layout(a, 'rider');
    await a.locator('nav button').filter({ hasText: 'Pickups' }).click();
    await layout(a, 'orders');
    await a.locator('nav button').filter({ hasText: 'Dashboard' }).click();
    for (const label of ['Rates', 'Rewards', 'Profile', 'Pickups', 'Schedule Pickup']) {
      await u.locator('nav button').filter({ hasText: label }).first().click();
      if (label === 'Profile')
        await u.locator('.profile-info h2').filter({ hasText: 'Person' }).waitFor();
      await layout(u, 'user' + label);
      if (label === 'Profile') {
        await u.getByText('Edit Profile', { exact: true }).click();
        await layout(u, 'edit');
        await u.locator('.header-buttons .cancel').click();
        await u.locator('.header-buttons').getByText('Change Password').click();
        await layout(u, 'password');
        await u.locator('.close-button').click();
      }
      console.log(label, await u.evaluate(() => document.body.scrollWidth));
    }
    await u.locator('#address').fill('Test pickup street');
    await u.getByText('Save address', { exact: true }).click();
    await u.locator('.address-chip').first().waitFor();
    for (const name of ['scrapType', 'quantity', 'preferredTime'])
      await u.locator('#' + name).selectOption({ index: 1 });
    await u.locator('#preferredDate').fill('2030-01-01');
    await u.locator('form button[type=submit]').click();
    for (const p of [a, b]) await p.locator('[role=dialog]').waitFor();
    await layout(a, 'incoming');
    await a.locator('[role=dialog] button').filter({ hasText: 'Accept' }).click();
    await b.locator('[role=dialog]').waitFor({ state: 'hidden' });
    await u.locator('nav button').filter({ hasText: 'Pickups' }).click();
    await u
      .getByText(/Accepted/i)
      .first()
      .waitFor();
    await layout(u, 'tracking');
    await layout(a, 'active');
    async function checkOrder(tab) {
      await a.locator('nav button').filter({ hasText: 'Pickups' }).click();
      await a.locator('.order-tabs button').filter({ hasText: tab }).click();
      await a.locator('.rider-orders .pickup-stepper').waitFor();
      await layout(a, tab);
      await a.locator('nav button.theme').click();
      await layout(a, tab + ' dark');
      await a.locator('nav button.theme').click();
      await a.locator('nav button').filter({ hasText: 'Dashboard' }).click();
    }
    await checkOrder('Active');
    console.log('accepted', await u.evaluate(() => document.body.scrollWidth));
    for (const label of [
      'Start Heading',
      'Mark as Arrived',
      'Start Pickup',
      'Mark Waste',
      'Delivered to Recycling',
      'Complete & Settle',
    ]) {
      await a.locator('.lifecycle-advance-btn').filter({ hasText: label }).click();
    }
    await layout(a, 'completion');
    await a.locator('#actualQuantity').fill('5');
    await a.getByText('Confirm Completion').click();
    await u
      .getByText(/Completed/i)
      .first()
      .waitFor();
    await u.locator('nav button').filter({ hasText: 'Rewards' }).click();
    await u.getByText('50 points', { exact: true }).waitFor();
    await checkOrder('Completed');
    console.log('settled');
    await u.locator('nav button.theme').click();
    await layout(u, 'rewardsDark');
    await u.locator('nav button').filter({ hasText: 'Dashboard' }).click();
    await u.locator('.eco-toast').first().waitFor({ state: 'hidden', timeout: 12000 });

    await u.locator('.notif-bell-btn').click();
    await layout(u, 'inbox');
    await u.locator('.inbox-close').click();
    await u.goto(base + '/user/login');
    await u.locator('input[name=email]').fill('ops@example.org');
    await u.locator('input[name=password]').fill('TestAdmin9');
    await u.locator('button.go').click();
    await u.locator('nav').waitFor();
    await u.goto(base + '/admin');
    await u.locator('.operations article').first().waitFor();
    await layout(u, 'admin');
    for (const page of pages)
      if (await page.evaluate(() => document.body.scrollWidth > innerWidth))
        problems.push('Horizontal overflow');
    if (problems.length) throw Error(problems.join('\n'));
  } finally {
    await browser?.close();
    api.kill();
    vite.kill();
    await m.connection.dropDatabase();
    await m.disconnect();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
