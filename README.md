# AstroDaily — Static Deployment Package for Vercel

AstroDaily is a zero-build, single-page Astronomy and Astrophysics Olympiad practice application modeled after minimalist editorial interfaces.

## Vercel Configuration
- **Framework Preset:** Other (`null`)
- **Build Command:** None (`""`)
- **Output Directory:** `.` (root)
- **Routing:** `vercel.json` routes all paths cleanly to `/index.html` and enforces security headers.

## Security & API Keys
- No API keys are stored in this repository or bundle.
- Users enter their own Gemini API key in the **Generate** tab, which is saved exclusively in their browser's `localStorage`.
