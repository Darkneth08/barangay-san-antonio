# Deployment Guide

This repository is prepared for two release targets:

1. Web app deployment on Render
2. Mobile app release builds for Google Play and TestFlight

This repo is now configured for Render and Expo EAS, but the final live publish still requires your own hosting and store accounts.

## 1. Web App Deployment on Render

### Required production values
Set these in Render:

- `NODE_ENV=production`
- `HOST=0.0.0.0`
- `PORT=3000`
- `MONGODB_URI=...`
- `SESSION_SECRET=...`
- `DEFAULT_SUPER_ADMIN_PASSWORD=...`

### Render files already prepared
- `render.yaml`
- `server.js`
- `.env.example`
- `Procfile`
- `Dockerfile` (optional local container use only)

### Render live deploy flow
1. Push this repository to GitHub.
2. In Render, create a new Blueprint deployment.
3. Select this repository.
4. Set the secret env vars:
   - `MONGODB_URI`
   - `SESSION_SECRET`
   - `DEFAULT_SUPER_ADMIN_PASSWORD`
5. Deploy.

### Render post-deploy checks
After Render finishes, open these in the browser:

- `https://your-render-url/healthz`
- `https://your-render-url/api/mobile/health`

If both work, the backend is ready for the mobile app.

## 2. Mobile App Deployment (Play Store and TestFlight)

### Expo / EAS values already wired into the app
These are already configured in `mobile-app/app.config.js` and `mobile-app/.env`:

- `EXPO_OWNER=kenneth2003`
- `EXPO_PROJECT_ID=40c8974b-d95f-4527-830c-e4c254ab2e9b`
- Android package: `com.barangaysanantonio.mobile`
- iOS bundle identifier: `com.barangaysanantonio.mobile`

### Set the real live backend URL
After the Render deploy is live, update:

- `mobile-app/.env`

Set:

- `EXPO_PUBLIC_API_BASE_URL=https://your-render-url/api/mobile`

### Android build
From the project root:

```bash
cmd /c npm run mobile:eas:build:android
```

### iOS build
From the project root:

```bash
cmd /c npm run mobile:eas:build:ios
```

### Expo account commands
From the project root:

```bash
cmd /c npm run eas:login
cmd /c npm run eas:whoami
```

## 3. Google Play preparation

Prepared files:
- `mobile-app/store/google-play-listing.md`
- `mobile-app/store/google-play-service-account.json.example`
- `mobile-app/store/release-checklist.md`
- `mobile-app/store/screenshots/README.md`

Before submitting to Google Play, add the real file:
- `mobile-app/store/google-play-service-account.json`

Then run:

```bash
cmd /c npm run mobile:eas:submit:android
```

## 4. TestFlight / App Store Connect preparation

Prepared files:
- `mobile-app/store/app-store-connect-listing.md`
- `mobile-app/store/release-checklist.md`
- `mobile-app/store/screenshots/README.md`

Before submitting to Apple, replace these placeholders in `mobile-app/eas.json`:
- `submit.production.ios.ascAppId`
- `submit.production.ios.appleTeamId`

Then run:

```bash
cmd /c npm run mobile:eas:submit:ios
```

## 5. Important limitation

I can make the codebase deployment-ready and fix the build configuration, but I cannot actually publish live to:

- Render
- Google Play
- Apple App Store

without your:

- Render account access
- Expo account session
- Google Play Console account
- Apple Developer account
- production MongoDB credentials
- final store metadata and screenshots

## 6. Recommended release order

1. Deploy the web app to Render.
2. Verify `/healthz` and `/api/mobile/health` live.
3. Set the live mobile API URL in `mobile-app/.env`.
4. Build Android production.
5. Build iOS production.
6. Submit Android to Google Play internal testing.
7. Submit iOS to TestFlight.
