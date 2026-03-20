# Release Checklist

## Web app
- [ ] Production MongoDB connection works
- [ ] Render environment variables are set
- [ ] Domain is connected
- [ ] HTTPS is working
- [ ] /healthz returns 200
- [ ] /api/mobile/health returns 200

## Mobile app
- [ ] EXPO_PUBLIC_API_BASE_URL points to the live web app
- [ ] EAS project ID is correct
- [ ] Android build succeeds
- [ ] iOS build succeeds
- [ ] App icon and splash are final
- [ ] Screenshots are prepared
- [ ] Privacy policy URL is public
- [ ] Terms URL is public

## Google Play
- [ ] Service account JSON created
- [ ] Internal test track configured
- [ ] Content rating completed
- [ ] Data safety form completed
- [ ] Android AAB uploaded successfully

## Apple / TestFlight
- [ ] Apple Developer account active
- [ ] App Store Connect app created
- [ ] Apple Team ID and ASC App ID placed in `mobile-app/eas.json`
- [ ] First iOS build completed with Apple credentials
- [ ] App privacy answers completed
- [ ] TestFlight internal testers added
