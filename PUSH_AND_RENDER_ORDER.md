# Push + Render Deployment Order

Use these commands exactly from the project root:

## 1. Check final repo status
```bash
cmd /c git status
```

## 2. Stage everything needed for deployment
```bash
cmd /c git add -A
```

## 3. Commit the deployment-ready state
```bash
cmd /c git commit -m "Prepare Render deployment and mobile store release"
```

## 4. Push to GitHub
If your branch is `main`:
```bash
cmd /c git push origin main
```

If your branch is `master`:
```bash
cmd /c git push origin master
```

## 5. Deploy on Render
In Render:
1. New Blueprint
2. Connect the GitHub repository
3. Use the `render.yaml` file
4. Set the environment variables from `RENDER_LIVE_CHECKLIST.md`
5. Click Deploy

## 6. Verify the live backend
Open these after Render is live:
- `https://YOUR-RENDER-URL/healthz`
- `https://YOUR-RENDER-URL/api/mobile/health`

## 7. Point the mobile app to the live backend
Edit:
- `mobile-app/.env`

Set:
```text
EXPO_PUBLIC_API_BASE_URL=https://YOUR-RENDER-URL/api/mobile
```

## 8. Build Android production
```bash
cmd /c npm run mobile:eas:build:android
```

## 9. Build iOS production
```bash
cmd /c npm run mobile:eas:build:ios
```

## 10. Submit to Google Play internal testing
```bash
cmd /c npm run mobile:eas:submit:android
```

## 11. Submit to TestFlight
```bash
cmd /c npm run mobile:eas:submit:ios
```

## Notes
- The first iOS build usually needs Apple credential setup interactively.
- Android submit needs the real `mobile-app/store/google-play-service-account.json`.
- iOS submit needs real `ascAppId` and `appleTeamId` in `mobile-app/eas.json`.
