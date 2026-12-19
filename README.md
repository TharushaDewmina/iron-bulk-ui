# IRON BULK

Full-stack hypertrophy, macro telemetry, and lean-bulking web application built for metric-driven training and nutrition tracking.

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, Axios, Lucide Icons
- **Backend:** Spring Boot, REST APIs, JWT Authentication
- **Database:** MySQL

## Key Features

- **Authentication & Session Reliability:** JWT-based auth, `axiosClient` interceptors, `401`/`403` auto-logout with `ironbulk:unauthorized` sync, and global React `ErrorBoundary`.
- **Daily Macro Telemetry (`MacroDashboard.jsx`):** Weighed meal logging, presets, progress tracking, multi-day trend rows, and CSV export.
- **Workout Telemetry (`WorkoutTracker.jsx`):** Session logging, draft set builder (move, duplicate, remove), Epley 1RM & PR detection, repeat-session flow, filtering, and CSV export.
- **Body Weight Telemetry (`BodyWeightTracker.jsx`):** Local `YYYY-MM-DD` weigh-ins, rolling averages, SVG trend chart with 7-log rolling overlay, and JSON backup export.
- **Athlete Targets (`AthleteProfile.jsx`):** Configurable daily calorie and protein targets synced across the header.

## Project Structure (Frontend)

```text
src/
├── api/
│   └── axiosClient.js
├── components/
│   ├── AthleteProfile.jsx
│   ├── AuthPage.jsx
│   ├── BodyWeightTracker.jsx
│   ├── ErrorBoundary.jsx
│   ├── MacroDashboard.jsx
│   └── WorkoutTracker.jsx
├── context/
│   └── AuthContext.jsx
├── App.jsx
└── main.jsx