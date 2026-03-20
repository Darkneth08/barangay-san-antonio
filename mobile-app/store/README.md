# Mobile Store Submission

This folder holds the files needed for Play Store and TestFlight release.

## Google Play
- Copy `google-play-service-account.json.example` to `google-play-service-account.json`
- Fill it with your real Google Play service account key
- That real JSON file is ignored by git
- Use `cmd /c npm run mobile:eas:submit:android` after the Android build is ready

## TestFlight / App Store Connect
- Create the app in App Store Connect first
- Replace the placeholders in `mobile-app/eas.json`:
  - `submit.production.ios.ascAppId`
  - `submit.production.ios.appleTeamId`
- Run the first iOS build interactively so EAS can set up Apple credentials:
  - `cmd /c npm run mobile:eas:build:ios`
- If EAS says credentials are not set up, run the same command again and follow the Apple login prompts

## Recommended contents
- `google-play-listing.md`
- `app-store-connect-listing.md`
- `release-checklist.md`
- `screenshots/`
