# LinguaMaster

Welcome to **LinguaMaster**, a fast, clean English learning web application featuring free Beginner courses, clear word pronunciations, easy grammar explanations, daily life sentences, rotating daily vocabulary, interactive exercises, and **LinguaMaster Pro**.

## Key Features

- **Clean Three-Section Flow**: **Home** (`Beginner`, `Intermediate`, `Advanced`), **Lessons**, and **LinguaMaster Pro**.
- **Complete Free Beginner Track (A1 & A2)**:
  - **6 Real Lessons** covering Daily Routines, Home & Family, Shopping & Food, Directions & Time, Past Stories, and Future Plans & Health.
  - **Word Pronunciations**: Easy phonetic guides (`roo-TEEN`), IPA transcription, Somali meanings, and both normal (`1.0x`) and slow (`0.7x`) audio playback.
  - **Easy Grammar & Daily Life Sentences**: Simple grammar patterns plus practical daily-life conversation sentences with Somali translations.
  - **New Words Every Day**: Automatically rotates 4 fresh daily words each day.
  - **Lesson Exercises**: Interactive 5-question exercises with instant explanations in every lesson.
- **LinguaMaster Pro (`$5.00/mo` & `$50.00/yr`)**: Unlocks Intermediate (`B1`/`B2`) and Advanced (`C1`/`C2`) lessons with a 4-step hidden-number EVC Plus checkout and Owner Studio management.

## Getting Started

1. Copy `.env.example` to `.env` and add your `GEMINI_API_KEY` if cloud TTS is enabled.
2. Install dependencies:
   ```bash
   npm install --legacy-peer-deps
   ```
3. Start development server:
   ```bash
   npm run dev
   ```
4. Run typecheck, unit tests, and production build:
   ```bash
   npm run lint
   npx tsx --test src/utils/*.test.ts
   npm run build
   ```
5. Start production server:
   ```bash
   npm start
   ```

## GitHub Push & CI

This repository includes `.github/workflows/ci.yml`, which automatically runs TypeScript checks, unit tests, and `vite build` on every push to `main` or `master`.
