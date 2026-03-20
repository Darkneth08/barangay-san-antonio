# Google Play Internal Test Submission Checklist

## Before submission
- [ ] Render backend is live
- [ ] `https://YOUR-RENDER-URL/api/mobile/health` returns 200
- [ ] `mobile-app/.env` points to the live Render backend
- [ ] Android production build succeeded on EAS
- [ ] App icon and splash assets are final
- [ ] Privacy policy URL is live
- [ ] Terms URL is live
- [ ] Contact/support email is final

## Required manual Google Play fields
### App access
- State whether all features require login
- If reviewer credentials are needed, provide a resident test account

### App content
- Privacy Policy URL
- Data Safety form
- Content Rating questionnaire
- Ads declaration: `No` if no ads
- Target audience / families declaration
- Government app declaration if applicable

### Store listing
- App name
- Short description
- Full description
- App icon
- Feature graphic
- Phone screenshots
- Tablet screenshots if you support tablets
- Contact email
- Website URL
- Privacy policy URL

## Service account file for submit
Create this real file before submit:
- `mobile-app/store/google-play-service-account.json`

## Submit command
```bash
cmd /c npm run mobile:eas:submit:android
```

## Recommended first track
- Internal testing
- Release status: draft or completed after review
