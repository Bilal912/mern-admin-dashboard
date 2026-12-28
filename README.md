# MERN Admin Dashboard

A project management console built with React, Express, Node.js and MongoDB. It demonstrates a responsive admin interface, role-based access and a project change history.

## Features

- Sign in with an admin or viewer account
- View project counts and status distribution
- Search and filter the project register
- Create and update projects as an admin
- Review recent project changes in the admin audit log
- Responsive layout with keyboard-accessible controls

## Architecture

```mermaid
flowchart LR
  Browser[React dashboard] --> API[Express API]
  API --> Auth[JWT verification and role checks]
  Auth --> Store[Mongoose repository]
  Store --> DB[(MongoDB)]
```

The API checks the user's current role in MongoDB on each authenticated request. Project changes and their audit events are stored together in the same document. The browser keeps the short-lived access token in memory, so refreshing the page signs the user out.

## Local setup

Requirements are Node.js 24 or later and MongoDB.

```sh
npm ci
cp .env.example .env
```

Edit `.env` with your MongoDB connection string, a random JWT secret of at least 32 characters and a unique seed password of 12–128 characters. Generate a secret with `openssl rand -hex 32`. Do not commit the file.

```sh
npm run seed
npm run dev
```

Open the Vite URL printed in the terminal. The development server proxies `/api` to the Express server on port 4000. If you change the API port, update `web/vite.config.mjs` too.

To create a viewer, change `SEED_EMAIL`, `SEED_PASSWORD` and `SEED_ROLE=viewer` in your local environment, then run `npm run seed` again. Existing users are left unchanged.

## Production build

```sh
npm run build
NODE_ENV=production npm start
```

The Express server serves the built interface on `http://127.0.0.1:4000`. Put it behind a properly configured TLS reverse proxy for remote access.

## API routes

| Method | Route | Access |
|---|---|---|
| POST | /api/login | Public |
| GET | /api/me | Authenticated |
| GET | /api/projects | Admin or viewer |
| POST | /api/projects | Admin |
| PATCH | /api/projects/:id | Admin |
| GET | /api/audit | Admin |

## Verification

```sh
npm test
npm run build
```

Tests cover password hashing, token verification, role restrictions, input validation and project changes using an in-memory repository. CI runs the tests and builds the interface. A running MongoDB instance is required for end-to-end verification.

## Security and scope

Passwords are hashed with scrypt and unique salts. Tokens expire after one hour. Login attempts are limited per direct peer address in memory, which is suitable for a single local instance. For multiple instances or a reverse proxy, use a shared limiter and configure trusted proxy handling. Add TLS, secret management, backups and monitoring before handling real customer data.

The project register is limited to 500 records and the audit view to the latest 100 events. Audit events are stored with project documents and are not a tamper-evident compliance log. This is a portfolio demonstration.
