# Login and recovery setup

## Password reset

The app now sends reset emails back to `/auth/reset-password` on the deployed web domain. In Supabase **Authentication → URL Configuration**:

- Set **Site URL** to `https://corvok.netlify.app`.
- Add the exact redirect `https://corvok.netlify.app/auth/reset-password`.
- Add `https://corvok.netlify.app/**` for web OAuth and the production deep links `k://auth/callback` and `k://auth/reset-password` if publishing the native app.

The hosting service must serve the Expo SPA for `/auth/reset-password` (SPA fallback to `index.html`). If the email still opens an unavailable address, compare the link's hostname with the deployed Site URL; do not share the full tokenized link.

## Google, Apple, and Facebook

These providers require their own developer-console client credentials. In Supabase **Authentication → Providers**, enable each provider and enter its Client ID and Client Secret. In the provider's developer console, register the Supabase callback URL shown on that Supabase provider page. In Supabase URL Configuration, allow the production K origin and the app's callback links above. The callback URL given to Google/Apple/Facebook is the Supabase `/auth/v1/callback`; the app redirect is a separate setting.

No provider credentials are stored in the app bundle. Until each provider is enabled and configured, its button cannot sign users in.

## Phone and username sign-in

- Enable Phone Auth and **Confirm phone** in Supabase Auth settings, then configure a supported SMS provider and test it with a test phone number first. New password accounts register with a phone and must enter the SMS code.
- After SMS verification, the app links the submitted email. The user must confirm that email if the project's email-confirmation setting requires it.
- The username resolver is an Edge Function. Apply `supabase/migrations/009_username_login.sql`, then deploy it with `supabase functions deploy username-login --no-verify-jwt`. The function uses Supabase's server environment and service key only on the server; never add that key to `EXPO_PUBLIC_*` variables.
- Phone/password sign-in uses Supabase Auth directly; username/password sign-in uses the Edge Function; email/password remains supported.
- On the login screen, entering a confirmed phone number and choosing **Esqueceu sua senha?** opens phone recovery: Supabase sends an SMS OTP (without creating a new account), then the user chooses a new password in K. Configure a working SMS provider and keep phone confirmation enabled.

Social-provider signup currently follows the provider's OAuth flow and does not collect a phone as part of that flow. A verified phone-onboarding step for those accounts can be added after provider credentials are available.
