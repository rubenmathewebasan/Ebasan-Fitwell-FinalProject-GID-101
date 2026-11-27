# fitwell: HTML, CSS and JavaScript app (from the Figma design)

```
fitwell-app/            (keep ALL of these files together in ONE folder)
├── index.html          all 12 screens (loading, welcome, log in, sign up, fitness level, home,
│                       workouts, progress, community, profile, active workout, workout complete)
├── index.css           styles (colors and type from the Figma file)
├── config.js           put your Supabase URL + anon key here
├── db.js               data layer: Supabase OR demo mode (browser storage)
├── app.js              router, screens, workout timer, progress charts
└── schema.sql          database tables, security rules, starter workouts (run in Supabase, not in the browser)
```
If you only see an empty phone, one of the files is not in the same folder as index.html.

## Try it now (no backend)
Leave `config.js` empty and run a local server (opening the file directly also works):

    cd fitwell-app
    python3 -m http.server 8080      # then open http://localhost:8080

This is **demo mode**: accounts and workouts are saved in your browser only.
Tip: add `?speed=30` to the URL (`http://localhost:8080/?speed=30`) to make the workout timer run 30x faster while testing.
Profile → "Add sample activity" fills the charts with example data (demo mode only).

## Do you need a backend? Yes, for real accounts
Login, sign up and saved workouts need a backend. Supabase gives you all three: authentication, a Postgres database and security rules, with no server of your own.

1. Create a free project at supabase.com.
2. **SQL Editor → New query**, paste `schema.sql`, click **Run**.
3. **Project Settings → API**: copy the *Project URL* and the *anon public* key into `config.js`.
4. **Authentication → Providers → Email**: for quick testing turn **off** "Confirm email". Leave it on for production (the app then tells users to check their email).
5. **Authentication → URL Configuration**: add the address you open the app at (for example `http://localhost:8080`) to Site URL and Redirect URLs.
6. Reload the app. Profile now says "Connected to Supabase".

Google and Apple buttons work after you enable those providers in **Authentication → Providers**.

## Security notes
- The anon key is public by design. Your data is protected by the Row Level Security rules in `schema.sql`: each user can only read and write their own profile and workout logs.
- Never put the `service_role` key in this project.

## Deploy
Any static host works (Netlify, Vercel, GitHub Pages, Cloudflare Pages). Upload the folder as is and add the hosting URL to Supabase → Authentication → URL Configuration.

## Design source
All screens follow the Figma file (`FitWell · Welcome`, `Fitness level`, `Home`, `Active workout`, `Workout complete`, `Progress`, plus the Log in, Sign up and Loading screens). Sizes, colors, fonts and spacing were read from Figma (360 × 800 frames) and then measured in the browser. Differences from Figma:
- The Figma *Fitness level* frame is empty (its content lives inside the Figma *Home* frame), so the onboarding screen shows that same content. Home keeps the "What's your fitness level?" block exactly as in Figma, and picking a level there saves it.
- Figma's video-controls bar overhangs the frame by 12 px; here it sits inside the video area.
- Workouts, Community and Profile are not in Figma. They reuse the same colors, fonts and card styles.
- The fake phone status bar is drawn only in the desktop frame (real phones already have one).

## Figma and the app match
The Figma prototype and this app have the same screens and the same links:
- Loading → Welcome → Sign up (Get Started) or Log in; Sign up → Fitness level → Home; Log in → Home.
- Fitness level has three selectable states, then Continue → Home.
- Home → Start Workout (Active workout), View Plan / View Details (Progress), Browse tiles and View All (Workouts or Community), avatar (Profile).
- Active workout: Pause ↔ Play (Paused state), Next ⏭ finishes the workout → Workout complete, Quit or ← → Home.
- Workout complete: Next workout → Active workout, Back to Home → Home.
- Bottom nav on Home, Workouts, Progress, Community, Profile and Active workout.
- Profile → Log out → Welcome.
Small differences: the app also validates forms and saves data, which a Figma prototype can't do, and it scrolls the Workouts list.

## What is real and what is example content
- Real: sign up, log in, fitness level, workouts, timer, calories, saved history, streaks, charts, achievements.
- Estimated: heart rate (simulated, a browser has no sensor), **steps** (estimated from workout minutes and type) and **distance run** (running minutes at 10 km/h).
- Example only: the friends feed (Sarah, Mike, Lisa, as in Figma). Friend sharing is not built. "Log meal" shows a coming-soon message.
- The weight goal on Progress uses the Start, Now and Goal kg you enter in Profile.
