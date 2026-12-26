# Workout Planner at Home

Static React app (Vite) on GitHub Pages, data in Supabase.

| Command | Does |
|---|---|
| `npm ci` | install |
| `npm run dev` | local site |
| `npm test` | generator and weekly flow tests |
| `npm run build` | type check and build to `dist/` |

Every push to `main` tests, builds and deploys (`.github/workflows/deploy.yml`).

- `src/plan/exercises.ts`: exercise texts, start and max amounts
- `src/plan/generator.ts`: how next week is built from the answers
- `src/plan/week.ts`: calendar weeks and when the next plan is made
- `src/figure/scenes.ts`: figure movements
- `src/config.ts`: Supabase URL and publishable key (public by design)
- `supabase.sql`: tables and access rules, already run once (`plans.approved` is no longer used)

Never commit the Supabase secret key, database password, or any personal or health information: this repo is public.
