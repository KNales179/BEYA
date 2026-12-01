# BEYA — frontend

The BEYA app, built with React, TypeScript and Vite. See the
[project README](../README.md) for what BEYA is.

This folder is published so the work can be **viewed**. Running, copying,
changing or deploying it requires the owner's prior written permission. See
[LICENSE](LICENSE).

## Status

Prototype 1: the app runs in the browser on sample data kept in IndexedDB, with
no backend yet. Signing out wipes the device's copy.

## Structure

```text
src/
  app/          layout and route guards
  components/   brand (the stamp), charts, grades, UI pieces
  data/         types, the app's data provider, changes to the data
  db/           IndexedDB storage
  domain/       grades, analytics, calendar, attendance (pure and tested)
  features/     theme: appearance and the Notebook lines switch
  lib/          the grading engine, dates, wording
  pages/        one file per page
  sample/       the demo school year
```

## Development

For the owner and people with written permission only.

```bash
npm install
npm run dev     # start the app on http://localhost:5173
npm test        # run the tests (Vitest)
npm run lint    # lint (oxlint)
npm run build   # type-check and build into dist/
```

Hosted on Vercel; `vercel.json` sends every route to `index.html` so pages
survive a refresh.

## License

All rights reserved. Viewing and reading only. See [LICENSE](LICENSE).
