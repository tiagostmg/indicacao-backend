# Fastify + TypeScript Referral API

This is a generated port of a FastAPI referral system to Fastify + TypeScript.
Features:
- SQLite database stored in `referral.sqlite`
- Endpoints:
  - POST /users
  - POST /login
  - GET /users
  - GET /users/:id
  - DELETE /users

Run:
1. npm install
2. npm run dev

Note: Passwords are stored in plain text here to mirror the sample project. For production, hash passwords.
