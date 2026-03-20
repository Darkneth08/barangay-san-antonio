# Barangay San Antonio Mobile App

React Native starter app for the existing Barangay San Antonio system.

## What it includes

- Dashboard home
- Announcements screen
- Booking catalog screen
- Notifications screen
- Contact screen
- Real fetch support from `/api/mobile`
- Offline/mock fallback when the API is unavailable

## Configure API base URL

Edit:

`src/config/appConfig.js`

Set `API_BASE_URL` to your computer IP, for example:

`http://192.168.1.141:3000/api/mobile`

## Start

1. In the web project root, run the server.
2. In `mobile-app`, install dependencies:

```bash
npm install
```

3. Start Expo:

```bash
npm start
```

## Start from the main project root

If you are in:

`C:\laragon\www\barangay-san-antonio`

use these commands instead of `npx expo start`:

```bash
npm run mobile:install
npm run mobile:start
```

To start both the website server and Expo together from the main project root:

```bash
npm run workspace:start
```

To start both and clear the Expo cache:

```bash
npm run workspace:start:clear
```

To clear the Expo cache from the main project root:

```bash
npm run mobile:start:clear
```

Do not run `npx expo start` from the web-app root. Expo is installed inside `mobile-app`, not in the main website package.

## Current mobile API endpoints

- `GET /api/mobile/health`
- `GET /api/mobile/bootstrap`
- `GET /api/mobile/announcements`
- `GET /api/mobile/announcements/:id`
- `GET /api/mobile/services`
- `GET /api/mobile/officials`
- `GET /api/mobile/contact`
- `GET /api/mobile/booking-catalog`
- `POST /api/mobile/contact`

## Notes

- This mobile app starter is non-breaking. It does not replace the web system.
- The current mobile app is focused on resident-facing information and inquiry flows.
- Authentication and secure resident transactions can be added next as a dedicated API phase.
