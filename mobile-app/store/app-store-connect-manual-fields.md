# App Store Connect Manual Fields

Fill these manually in App Store Connect.

## App Information
- App Name: `Barangay San Antonio`
- Subtitle: `Official barangay resident services app`
- Bundle ID: `com.barangaysanantonio.mobile`
- SKU: choose a unique internal value, for example `barangay-san-antonio-ios-001`
- Primary Language: English
- Category: Utilities or Productivity

## Pricing and Availability
- Price: Free
- Availability: select your target countries/regions

## App Privacy
Use the draft in:
- `mobile-app/store/app-store-privacy-answers.md`

## TestFlight
- Add internal testers
- Add external testers later if needed
- Provide beta review information if Apple asks for it

## App Review Information
- Contact First Name
- Contact Last Name
- Contact Phone Number
- Contact Email Address
- Demo Account (optional if needed)
- Review Notes
Use:
- `mobile-app/store/review-notes.md`

## URLs
- Support URL: `https://YOUR-DOMAIN/contact`
- Marketing URL: `https://YOUR-DOMAIN`
- Privacy Policy URL: `https://YOUR-DOMAIN/privacy`

## Age Rating / Content
- Complete Apple questionnaire truthfully
- State there is no user-generated public social feed if that is accurate
- State no gambling / no unrestricted web browsing / no alcohol or tobacco sales if not applicable

## Encryption
- `ITSAppUsesNonExemptEncryption` is already set to `false` in Expo config

## Required EAS placeholders to replace
In `mobile-app/eas.json`, set:
- `submit.production.ios.ascAppId`
- `submit.production.ios.appleTeamId`

## Build and submit commands
Build:
```bash
cmd /c npm run mobile:eas:build:ios
```

Submit:
```bash
cmd /c npm run mobile:eas:submit:ios
```
