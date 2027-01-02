# Afya Smart visual refresh

This update keeps the existing Afya Smart React application, routes, role-based navigation, service integrations, and dashboard modules in place. It refreshes the visual layer using the portfolio's strong visual hierarchy, generous spacing, polished surfaces, subtle motion, and clear typography, translated into a clinical blue-and-white design language.

## Changes
- Introduced a consistent hospital palette: confident clinical blues, white surfaces, cool neutral backgrounds, and accessible text contrast.
- Refined the authenticated dashboard shell, sidebar, active navigation, workspace identity panel, top bar, content spacing, cards, tables, and form focus states.
- Improved hover and focus feedback while respecting reduced-motion preferences.
- Refined the public-facing site's buttons, navigation, hero background, feature cards, and call-to-action styling.
- Fixed the mobile sidebar open-state class so the existing slide-in navigation styling is applied correctly.

## Scope and verification
- No backend, database, API, authentication, route, or business-logic files were intentionally changed.
- A production build could not be completed in this environment because dependency installation did not finish before the execution timeout. Run `npm install` and `npm run build` from `frontend/` to verify in your environment.
