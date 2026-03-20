# Render Live Deployment Checklist

This file gives the exact Render setup for this repository.

## Service type
- Blueprint deploy from `render.yaml`
- Environment: `Node`
- Plan: `Free` or higher

## Build settings
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/healthz`

## Required environment variables
Set these in Render exactly:

### 1. NODE_ENV
```text
production
```

### 2. HOST
```text
0.0.0.0
```

### 3. MONGODB_URI
Example format:
```text
mongodb+srv://YOUR_MONGODB_USER:YOUR_MONGODB_PASSWORD@YOUR_CLUSTER/barangaydb
```

### 4. SESSION_SECRET
Use a long random secret. Example format:
```text
replace-this-with-a-long-random-secret-at-least-32-characters
```

### 5. DEFAULT_SUPER_ADMIN_USERNAME
```text
superadmin
```

### 6. DEFAULT_SUPER_ADMIN_PASSWORD
Set a strong production password.
Example format:
```text
ReplaceThisWithYourStrongProductionPassword123!
```

## Optional environment variables
### SESSION_COOKIE_MAX_AGE_MS
```text
86400000
```

## Deploy flow
1. Push the repository to GitHub.
2. In Render, create a new Blueprint deploy.
3. Select this repository.
4. Paste the environment variables above.
5. Click Deploy.

## Post-deploy checks
After the app is live, open:

### Health
```text
https://YOUR-RENDER-URL/healthz
```
Expected result:
- HTTP 200
- JSON response with `ok: true`

### Mobile API health
```text
https://YOUR-RENDER-URL/api/mobile/health
```
Expected result:
- HTTP 200
- JSON response from the mobile API

## After Render goes live
Update this file:
- `mobile-app/.env`

Replace:
```text
EXPO_PUBLIC_API_BASE_URL=https://your-domain.com/api/mobile
```
with:
```text
EXPO_PUBLIC_API_BASE_URL=https://YOUR-RENDER-URL/api/mobile
```

## Important note
Render deployment itself cannot be clicked from here without your Render account access. This repo is now prepared for that live deploy path.
