# EcoSaathi

[Customer and rider site](https://eco-saathi-vaxw-client.vercel.app/) · [API health](https://eco-saathi-2.onrender.com/api/health)

EcoSaathi connects households and offices to recycling riders. The React 19 / Vite client uses React Router, context and Socket.IO. Express 5, Mongoose 8, MongoDB, bcrypt, JWT and Nodemailer power the long-running API.

## How it works

- Customers schedule by address, time, material and quantity. They can save addresses, track status, cancel eligible pickups and see wallet credit and rewards. This is a ledger, not an external payment transfer.
- Riders start offline. Going online requests a location snapshot. A pinned pickup is offered only to online riders with a location within PICKUP_RADIUS_KM (15 by default). Without permission riders can still receive address-only pickups, which are not distance-filtered. Toggle offline and online to refresh position. Tracking is by collection stage, not continuous GPS.
- The first eligible claimant wins. Assignment, order and rider count are transactional. Legacy assigned pickups missing an order appear under the assigned rider and get an order on their next transition. Rejection is per rider. Settlement updates order, pickup, customer and rider together. Rates come from [the lifecycle module](server/utils/pickupLifecycle.js).
- Administrators sign in as customers and visit /admin. Only customer IDs listed in ADMIN_USER_IDS may view totals, suspend or restore accounts and cancel eligible collections. There is no public admin signup.

## Local setup

Use Node 22, npm and a MongoDB replica set (Atlas or local). Standalone MongoDB cannot run the transactions. Use a separate development database, not production. Install with npm ci in each directory. The server dependencies were historically tracked; use a clean checkout for installs and do not stage dependency churn.

Create client/.env:

```dotenv
VITE_API_URL=http://localhost:5000
# VITE_GOOGLE_CLIENT_ID=your-web-client-id
```

Create server/.env:

```dotenv
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27193/ecosaathi_dev?replicaSet=ecoTest
JWT_SECRET=replace-with-a-random-secret
PICKUP_RADIUS_KM=15
# ADMIN_USER_IDS=comma-separated-customer-object-ids
# GOOGLE_CLIENT_ID=your-web-client-id
# EMAIL_USER=sender-mailbox
# EMAIL_PASS=app-password
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=465
```

Generate a unique secret per environment with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. MONGO_URI is a legacy fallback. Use exact origins without trailing slashes. Never put secrets in VITE_ variables. Keep both environment files ignored. Rotate any credentials previously committed; untracking does not clear history.

From the repository root run `npm --prefix server start` and in another terminal `npm --prefix client run dev`. Open http://localhost:5173. API health: http://localhost:5000/api/health.

### Optional integrations

1. Google Cloud: configure the consent screen, create a Web application OAuth client and add the exact local and deployed frontend origins as authorized JavaScript origins. Set GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID to the same public client ID. Rebuild the client and restart the API. No client secret is required. Register normally, then link the same verified Google email under Profile before using Google sign-in. The server verifies signature, issuer, audience, expiry and subject.
2. Email: set EMAIL_USER and EMAIL_PASS for an authorized SMTP sender. Gmail requires an app password. Configure SMTP_HOST and SMTP_PORT for other providers (465 implicit TLS or 587 STARTTLS). Confirm outbound SMTP access from the hosting plan. Test both roles using a controlled mailbox. Reset links expire after 20 minutes; only hashes are stored. A generic success response does not guarantee delivery.

## Verification

For an isolated local replica set install MongoDB Community and mongosh. Create a fresh empty directory outside the repo and run:

```sh
mongod --dbpath <empty-directory> --bind_ip 127.0.0.1 --port 27193 --replSet ecoTest
```

Once per new directory, connect with `mongosh --port 27193` and execute:

```js
rs.initiate({_id:'ecoTest',members:[{_id:0,host:'127.0.0.1:27193'}]})
```

Wait for PRIMARY. From the root:

```sh
npm --prefix server test
npm --prefix client run lint
npm --prefix client run build
# Optional browser QA from the repository root
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node browser-smoke.cjs
```

Tests use random local databases on port 27193, never the configured Atlas URI. Keep 5098, 5097 and 5187 free. The API suite covers validation, authorization, reset consumption, rider contention, eligibility, cancellation, notifications and settlement. The Chromium smoke test drives three isolated sessions with external network resources blocked. Real Google and mailbox delivery require separate staging checks.

## Release: Render + Vercel

1. Review the diff and staged removal of server/.env. Confirm neither environment file is tracked. Push the reviewed release to the branch connected to both hosts. Check the branch in each dashboard rather than assuming the local Upgrade branch deploys. Back up the target database before rollout.
2. Render: select the Web Service whose domain is eco-saathi-2.onrender.com. Root server, build npm ci, start npm start, health path /api/health. Set Node 22 and the server settings above, using the Atlas URI and CLIENT_URL=https://eco-saathi-vaxw-client.vercel.app. Let Render supply PORT. Allow the service's outbound addresses in Atlas. Use one instance: rooms and rate limits are process-local. Deploy and verify health returns status ok.
3. Vercel: select eco-saathi-vaxw-client, root client, Vite, install npm ci, build npm run build, output dist. Set VITE_API_URL=https://eco-saathi-2.onrender.com and optionally the Google ID. Redeploy after setting variables. The SPA rewrite supports direct dashboard and reset links.
4. Verify direct navigation, sign-in, WebSocket connection and role restrictions. On staging, run a customer and two riders through acceptance and completion, confirm exactly one ledger credit, then check reset delivery and Google linking. Do not seed test records in production. Roll back both hosts to the previous release if verification fails.

## Contributing

Use a feature branch and submit a pull request with test results and any new configuration requirements.
