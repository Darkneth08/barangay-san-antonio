# TestFlight Setup

## Before building
1. Create the app in App Store Connect.
2. Copy the real values into `mobile-app/eas.json`:
   - `submit.production.ios.ascAppId`
   - `submit.production.ios.appleTeamId`
3. Make sure `mobile-app/.env` points to the live web backend URL.

## First iOS build
Run this from the project root:

```bash
cmd /c npm run mobile:eas:build:ios
```

The first iOS build usually needs Apple credential setup. If EAS prompts for Apple login or certificate setup, finish that interactive flow.

## TestFlight submission
After the iOS build succeeds:

```bash
cmd /c npm run mobile:eas:submit:ios
```

## Notes
- This repo is ready for TestFlight, but Apple account actions cannot be completed without your Apple Developer access.
- `ITSAppUsesNonExemptEncryption` is already set to `false` in the Expo config.
