# Vehicle 3D

Premium web-based Rimac Nevera visualization built with Vite, vanilla JavaScript, Three.js, and an Express backend.

## Commands

```bash
npm install
node server.js
npm run dev
npm run revert:base
```

## Notes

- The default model source lives at `assets/rimac` and is synced into `public/models/rimac` before `npm run dev` and `npm run build`.
- Chrome webcam permission is required for MediaPipe hand gesture controls.
- The frontend expects the Express backend to be running on `http://localhost:3000`.
- If the GLB mesh naming is ambiguous, the app falls back to inferred anchors for headlights, brake lights, and exploded grouping.

## Available Scripts

- `npm run dev` starts the Vite frontend
- `npm run server` starts the Express backend
- `npm run build` creates a production build
- `npm test` runs unit tests for gesture and model heuristics
- `npm run sync:assets` copies the source asset bundle into the Vite public folder
- `npm run revert:base` restores files from `backup_baseline/project`
- `npm run baseline:refresh` refreshes the baseline snapshot after you intentionally update the starting point
