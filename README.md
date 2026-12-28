# ST Scholarship & Fellowship Management System

A working prototype of a portal where Scheduled Tribe students apply for the National Fellowship (NFST), upload documents and track their status, and administrators review applications.

> **Status:** Prototype. Not an official government service and not ready for real personal data.

## Features
- Applicant registration and login (JWT, bcrypt-hashed passwords)
- Rule-based eligibility check that explains its result
- Document upload with OCR-based field comparison (OCR.space and pattern matching)
- Duplicate flagging (reused file, or same name and date of birth)
- Admin dashboard, approve/reject with notes, and basic analytics

## Tech stack
HTML, CSS, JavaScript · Node.js, Express · SQLite (`node:sqlite`) · JWT · Multer

## Run locally
Requires Node.js 22.13 or newer.

```bash
cd backend
npm install
cp .env.example .env   # then edit the values
npm start
```

Then open `frontend/index.html` in a browser.

## Project structure
```
backend/    API, database setup, auth and routes
frontend/   Single-page interface
```

## Limitations and next steps
- OCR extraction uses simple patterns and needs manual review
- Without an OCR key, no fields are extracted
- Add automated tests, rate limiting and stronger server-side validation
- Move the login token out of browser storage
