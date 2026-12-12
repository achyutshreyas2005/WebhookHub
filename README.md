# WebhookHub — Real-Time Webhook Monitoring & Debugging Platform

WebhookHub is a full-stack webhook monitoring and debugging platform that allows developers to create webhook endpoints, receive HTTP requests, inspect captured payloads, and monitor incoming events in real time.

The platform provides persistent webhook capture storage, an interactive request inspector, and real-time event delivery using Socket.IO.
## Screenshots

### 1. Login Page
![Login Page](screenshots/login.png)

### 2. Endpoint Dashboard
![Endpoint Dashboard](screenshots/dashboard.png)

### 3. Capture Inspector
![Capture Inspector](screenshots/capture-inspector.png)

### 4. Capture Details
![Capture Details](screenshots/capture-details.png)

### 5. Real-time Webhook Updates
![Real-time Updates](screenshots/realtime-updates.png)

## Features

### Authentication
- User registration and login.
- Password hashing using bcrypt.
- JWT-based authentication.
- Protected API endpoints.

### Endpoint Management
- Create unique webhook endpoints.
- Generate cryptographically random endpoint tokens.
- List endpoints belonging to the authenticated user.
- Copy webhook URLs.
- Delete endpoints and their associated captures.

### Webhook Capture
- Accept GET, POST, PUT, PATCH, and DELETE requests.
- Capture request headers, query parameters, HTTP method, content type, and payload.
- Support JSON, plain-text, malformed JSON, binary, and empty payloads.
- Enforce a 64 KB request-body limit.
- Redact sensitive request headers.
- Persist captures in MongoDB before acknowledging requests.
- Automatically expire captures after seven days using MongoDB TTL indexes.

### Request Inspector
- View captured webhook requests.
- Inspect request headers, query parameters, and payloads.
- View individual capture details.
- Paginate captured requests.

### Real-Time Monitoring
- Socket.IO integration.
- JWT-authenticated socket connections.
- Endpoint ownership verification before subscription.
- Automatic capture updates without refreshing the dashboard.

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React 19, Vite 8 |
| Backend | Node.js, Express 5 |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs |
| Real-time communication | Socket.IO |
| HTTP client | Axios |
| Validation | Zod |
| Testing | Vitest, Supertest |

## Architecture

```text
                 React + Vite
                      |
                      | REST API
                      |
                 Express Server
                      |
          +-----------+-----------+
          |           |           |
       Auth API   Endpoint API  Webhook API
          |           |           |
          +-----------+-----------+
                      |
                  MongoDB
                      |
                Capture Storage
                      |
                 Socket.IO
                      |
              React Dashboard
             (Live Capture Updates)
```

## Project Structure

```text
webhook/
│
├── client/
│   ├── public/
│   ├── src/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── sockets/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   └── package.json
│
├── .gitignore
└── README.md
```

## Getting Started

### Prerequisites

- Node.js
- npm
- MongoDB Atlas account or a reachable MongoDB instance
- Git

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd webhook
```

### 2. Configure the backend

```bash
cd server
npm install
```

Create a `.env` file inside the `server` directory:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_random_secret
JWT_EXPIRES_IN=1h
```

Use your own secure credentials. Never commit the actual `.env` file.

Request limits can be adjusted with these optional backend environment
variables. Values must be positive integers.

| Variable | Default | Description |
|---|---:|---|
| `AUTH_REGISTER_RATE_WINDOW_MS` | `3600000` | Registration rate-limit window in milliseconds |
| `AUTH_REGISTER_RATE_MAX` | `10` | Registrations allowed per client IP in the window |
| `AUTH_LOGIN_RATE_WINDOW_MS` | `900000` | Login rate-limit window in milliseconds |
| `AUTH_LOGIN_RATE_MAX` | `30` | Login attempts allowed per client IP in the window |
| `WEBHOOK_RATE_WINDOW_MS` | `60000` | Webhook rate-limit window in milliseconds |
| `WEBHOOK_RATE_MAX` | `600` | Requests allowed per endpoint token in the window |
| `CLIENT_URL` | `http://localhost:5173` | Allowed frontend origin for Socket.IO connections |

Limits are maintained in memory per server process. Multi-instance deployments
should use a shared rate-limit store to enforce a common quota. Requests over a
limit receive HTTP `429 Too Many Requests` with a `Retry-After` header.

Start the backend:

```bash
npm run dev
```

The backend runs on:

```text
http://localhost:5000
```

### 3. Configure the frontend

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file inside the `client` directory:

```env
VITE_API_URL=http://localhost:5000
```

Start the frontend:

```bash
npm run dev
```

The frontend runs at the local Vite development URL, normally:

```text
http://localhost:5173
```

## API Documentation

Base URL:

```text
http://localhost:5000
```

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a user |
| POST | `/api/auth/login` | Authenticate a user |
| GET | `/api/auth/test-protected` | Verify authenticated access |

### Endpoint Management

All endpoint-management routes require JWT authentication.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/endpoints` | Create an endpoint |
| GET | `/api/endpoints` | List owned endpoints |
| DELETE | `/api/endpoints/:id` | Delete an endpoint and its captures |

### Webhook Receiver

| Method | Endpoint | Description |
|---|---|---|
| GET, POST, PUT, PATCH, DELETE | `/hooks/:token` | Receive and persist a webhook request |

Successful webhook requests return HTTP `202 Accepted` after persistence.

### Capture Management

These routes require JWT authentication and endpoint ownership.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/endpoints/:id/captures` | List captures |
| GET | `/api/endpoints/:id/captures/:captureId` | Retrieve capture details |
| DELETE | `/api/endpoints/:id/captures/:captureId` | Delete a capture |

Capture listing supports pagination and HTTP-method filtering.
The page size is capped at 100 and pagination offsets are capped at 10,000
captures; excessively large page numbers are clamped to this maximum offset.

## Real-Time Events

Socket.IO connections authenticate using a JWT supplied in the connection authentication object.

### Client events

| Event | Description |
|---|---|
| `subscribe:endpoint` | Subscribe to an owned endpoint |

### Server events

| Event | Description |
|---|---|
| `subscription:success` | Subscription accepted |
| `subscription:error` | Subscription rejected |
| `webhook:received` | New webhook capture notification |

Endpoint ownership is verified before allowing a subscription.

## Rate Limits and Deletion Behavior

Authentication limits are applied by the client IP reported by Express.
Webhook ingestion limits are applied independently per endpoint token, allowing
one endpoint's traffic to remain isolated from another's. Rate-limit counters
are process-local and reset when a server process restarts.

Deleting an endpoint first marks it as deleting, which hides it from endpoint
and capture APIs and rejects new webhook requests and socket subscriptions.
Captures are removed before the endpoint record is removed. If database cleanup
fails, the endpoint remains unavailable and the DELETE request returns an error;
retry the same DELETE request to complete cleanup.

## Testing

Run the backend automated test suite:

```bash
cd server
npm test
```

Run tests in watch mode:

```bash
npm run test:watch
```

The test suite covers authentication, endpoint ownership, webhook payload handling, capture persistence, and error cases.

### Frontend quality checks

```bash
cd client
npm run lint
npm run build
```

The frontend ESLint check and production build have been successfully verified during development.

## Security Considerations

- Passwords are hashed before storage.
- Protected API routes use JWT authentication.
- Endpoint tokens are generated using cryptographically secure random bytes.
- Endpoint ownership is checked before accessing protected resources.
- Standard and credential-bearing request headers are replaced with
  `[REDACTED]` before capture persistence and are therefore also redacted in REST
  responses and Socket.IO notifications.
- Webhook payload size is limited to 64 KB.
- Authentication and webhook ingestion have configurable per-process rate
  limits; multi-instance deployments need a shared rate-limit store.
- Environment files and dependencies are excluded through Git ignore rules.

Treat webhook URLs as bearer capabilities. Avoid sharing them publicly or sending sensitive personal information through test requests.

## Current Scope

WebhookHub currently focuses on webhook endpoint management, request capture, inspection, persistence, and real-time monitoring.

Additional capabilities such as webhook replay and export can be considered future extensions.

## License

This project is currently provided for technical assessment and demonstration purposes.