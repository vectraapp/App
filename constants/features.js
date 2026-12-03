/**
 * Features that are built but not switched on yet.
 * Turn a flag on to show the feature; while it is off, the screen shows "coming soon".
 */
export const FEATURES = {
  ai: false,            // AI chat, quick actions and course AI tools
  transcription: false, // transcribing recorded lectures
  codeLogin: false,     // sign in with a one-time code sent by email (backend switch: OTP_LOGIN_ENABLED)
  googleSignIn: false,  // "Continue with Google" on the login screen (needs Google client setup)
};
