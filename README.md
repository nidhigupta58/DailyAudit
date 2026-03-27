# Audit - 30-Day Life Audit Tool

A daily life audit tool designed to help you spot patterns in your life and make meaningful changes over 30 days.

## Setup Guide

### 1. Environment Variables

Create a `.env` file in the root directory (based on `.env.example`) and add your Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

*Note: In AI Studio, this is handled via the Secrets panel.*

### 2. Firebase Configuration

This project uses Firebase for Authentication and Firestore.

1.  **Firebase Project**: Create a new project in the [Firebase Console](https://console.firebase.google.com/).
2.  **Firestore**: Enable Firestore Database in your project.
3.  **Authentication**: Enable **Google Sign-In** in the Authentication section.
4.  **Config File**: Create a `firebase-applet-config.json` in the root directory with your project credentials:

```json
{
  "apiKey": "...",
  "authDomain": "...",
  "projectId": "...",
  "appId": "...",
  "firestoreDatabaseId": "(default or your custom id)"
}
```

### 3. Google OAuth Setup

To enable Google Login, you must add the application's origin to the authorized list in the Google Cloud Console:

1.  Go to the [Google Cloud Console Credentials page](https://console.cloud.google.com/apis/credentials).
2.  Find the **OAuth 2.0 Client IDs** used by your Firebase project.
3.  Add the following to **Authorized JavaScript origins**:
    - `https://ais-dev-l4qkbvzlrk76ollukmmtwi-584249363443.asia-southeast1.run.app` (Development)
    - `https://ais-pre-l4qkbvzlrk76ollukmmtwi-584249363443.asia-southeast1.run.app` (Production/Shared)

### 4. Installation & Running

Install dependencies and start the development server:

```bash
# Install dependencies
npm install

# Start the development server
npm run dev
```

The app will be available at `http://localhost:3000`.

## Features

- **Nightly Audit**: Step-by-step reflection on your day.
- **30-Day Journey**: Visual progress tracking.
- **AI Pattern Analysis**: Gemini-powered insights into your habits (unlocks after 3 entries).
- **Secure Data**: Private Firestore storage with strict security rules.
