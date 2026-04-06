# Vehicle 3D

Web-based 3D vehicle visualization of a Rimac Nevera, built with Vite, vanilla JavaScript, Three.js, and an Express REST API. The experience combines cinematic rendering, live vehicle-state updates, and webcam-driven hand gestures to create a Jarvis-style inspection interface in the browser.

Live demo: `https://vehicle-3d-demo.vercel.app/`

## Highlights

- Photoreal-style 3D viewer with free camera orbit and preset views
- Live REST API control for brake lights and headlights
- Hologram mode, exploded inspection view, and auto-rotating showcase mode
- MediaPipe-powered hand gesture controls for touchless interaction
- Runs in a standard Chrome browser with no plugins or special extensions

## Requirements

- Node.js 18+
- npm
- Google Chrome
- Webcam access for gesture controls

## Running The Backend

The backend provides the live vehicle state used by the frontend.

```bash
npm install
npm run server
```

Backend base URL: `http://localhost:3000`

Available endpoints:

- `GET /status` returns the current brake/headlight state
- `GET /toggle-brake` toggles brake lights on or off
- `GET /toggle-headlight` toggles headlights on or off

## Running The Frontend

Start the Vite development server in a second terminal:

```bash
npm run dev
```

Default frontend URL: `http://localhost:5173`

Important:

- Keep the backend running while using the frontend
- Chrome will request webcam permission when gesture controls initialize
- Asset sync runs automatically before `dev` and `build`

## User Interface And Controls

### Browser Controls

- Left-click and drag to orbit around the vehicle
- Mouse wheel or trackpad scroll to zoom in and out
- Right-click and drag to pan the camera
- Use the HUD buttons to toggle lights, hologram mode, explode view, assemble view, showcase mode, and preset camera views
- Any manual camera interaction pauses showcase auto-rotation

### Hand Gestures

Gesture control is intentionally gated so accidental movement does not trigger actions.

| Gesture | Condition | Result |
| --- | --- | --- |
| Open palm hold | Hold either open palm for about 0.9s | Activates gesture control |
| Fist hold | Hold a fist for about 0.9s | Deactivates gesture control |
| Left-hand pinch release | Pinch with the left hand, then release | Toggles headlights |
| Right-hand pinch release | Pinch with the right hand, then release | Toggles brake lights |
| V gesture hold | Hold for about 0.3s | Toggles hologram mode |
| Thumbs-up hold | Hold for about 0.9s | Resets the camera to the default view |
| One-hand open palm horizontal movement | Gesture control must be active | Rotates the vehicle left or right |
| Two open palms moving apart/together | Gesture control must be active with both hands tracked | Expands or assembles the exploded view progressively |

Gesture status is surfaced in the HUD through:

- `Gesture Control`
- `Detected Gesture`
- `Gesture Action`

## Available Scripts

- `npm run dev` starts the Vite frontend
- `npm run server` starts the Express backend
- `npm run build` creates a production build
- `npm run preview` serves the production build locally
- `npm test` runs unit tests for gesture and model heuristics
- `npm run sync:assets` copies the source asset bundle into the Vite public folder
- `npm run revert:base` restores files from `backup_baseline/project`
- `npm run baseline:refresh` refreshes the baseline snapshot after intentionally updating the baseline

## Notes

- The default source model lives in `assets/rimac` and is synced into `public/models/rimac`
- The frontend currently expects the backend at `http://localhost:3000`
- MediaPipe hand assets are bundled locally under `public/mediapipe/hands`
- If GLB mesh naming is ambiguous, the viewer falls back to inferred anchors for headlights, brake lights, and exploded grouping

## Production Build

```bash
npm run build
npm run preview
```

This generates an optimized frontend build for local verification before deployment.
