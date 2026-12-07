# TMDB Matcher & Review Tool Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an admin-facing TMDB Matcher & Review Tool that resolves missing TMDB IDs and enriches metadata for unlinked media using name, type, and year, while strictly requiring human review for any ambiguous match or collision.

**Architecture:** A pure string cleaning utility strips torrent noise and detects series markers. A scoring service classifies TMDB candidates into High Confidence vs. Ambiguous/Unmatched. Dedicated API routes handle streaming batch evaluation, conflict-aware match application with optional duplicate merging, and persistent skipping. A high-polish Apple-aesthetic modal embedded in the Media Library orchestrates real-time progress, batch approvals, and interactive candidate selection.

**Tech Stack:** Next.js 16 App Router, TypeScript, React 19, Prisma (SQLite), TMDB v3 API, Tailwind CSS, Framer Motion, Lucide Icons, Vitest.

**Spec:** [`docs/superpowers/specs/2026-11-10-tmdb-matcher-design.md`](file:///d:/Kamunati/docs/superpowers/specs/2026-11-10-tmdb-matcher-design.md)

---

## Global Constraints

- **Zero Blind Automation:** Any candidate match with score < 85, score delta < 20 against second candidate, or year mismatch must be categorized as `AMBIGUOUS` and require explicit admin selection.
- **SQLite Safety:** Writes to `prisma.media` and duplicate merging via `mergeMedia` must prevent unique constraint violations on `tmdbId` and `slug`.
- **API Rate Limiting:** Outgoing TMDB API requests must be throttled in batches (maximum 5 concurrent requests with 250ms spacing) to stay well within TMDB's ~40 req/10s limit.
- **Maintainability Ceiling:** No source file may exceed 800 lines; individual functions must be focused and under 50 lines.
- **Design Consistency:** Match existing Kamunati dark glassmorphism styling (`bg-white/[0.02]`, `border-white/[0.08]`, Apple squircles, `text-white/80`).

---

## Review Focus

1. **Dirty Suffixes & Trailing Brackets:** Inputs like `Hammer  [` or `Sightless  [` must clean to `Hammer` and `Sightless` without trailing whitespace or punctuation.
2. **TV Pack Detection in Movie-Typed Records:** Inputs with `S01`, `EP (01-07)`, or `Season 2` stored as `type: 'MOVIE'` must detect `detectedType: 'SERIES'` so the search queries TV endpoints instead of failing on movie searches.
3. **Collision Detection (`P2002`):** When an unlinked item matches a `tmdbId` already owned by an existing movie, the backend must detect this before calling `prisma.media.update`, returning a collision payload with the existing media details instead of crashing SQLite.
4. **Permanent Skip Persistence:** Clicking "Skip" must record `{ skippedTmdbMatch: true }` in `sourceRef` JSON and filter out immediately so it never reappears in subsequent scans.
5. **Slug Formatting:** Applying a match must regenerate `slug` as `[slugified-title]-[tmdbId]` to prevent URL routing collisions with identically titled media.

---

### Task 1: Heuristic Media Title Cleaner

**Files:**
- Create: `src/lib/mediaTitleCleaner.ts`
- Test: `src/lib/mediaTitleCleaner.test.ts`

**Interfaces:**
- Produces:
  ```typescript
  export interface CleanedTitleResult {
    cleanedTitle: string;
    extractedYear?: number;
    detectedType?: 'MOVIE' | 'SERIES';
  }
  export function cleanMediaTitle(rawTitle: string): CleanedTitleResult;
  ```

- [ ] **Step 1: Write the failing tests**
  Create `src/lib/mediaTitleCleaner.test.ts` covering:
  - Trailing unclosed brackets (`Hammer  [` $\to$ `Hammer`)
  - Suffix noise and dots (`Iron.Man.2008.1080p.BluRay.x264` $\to$ title: `Iron Man`, year: `2008`)
  - Web release prefixes and TV episode markers (`www.1TamilMV.yt - Reacher S01 EP (01-08)` $\to$ title: `Reacher`, type: `SERIES`)
  - 4-digit year extraction (`Interstellar (2014)` $\to$ title: `Interstellar`, year: `2014`)
  - Clean fallbacks for clean titles (`Superbad` $\to$ title: `Superbad`)

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/lib/mediaTitleCleaner.test.ts`
  Expected: FAIL (module not found)

- [ ] **Step 3: Implement `cleanMediaTitle` in `src/lib/mediaTitleCleaner.ts`**
  Implement regex cleanups for:
  - Website domain prefixes (`www\.\w+\.\w+\s*[-_]?\s*`)
  - Bracketed groups (`\[.*?\]`, `\(.*?\)`, `\{.*?\}`) while preserving isolated 4-digit years `(19\d\d|20\d\d)`
  - Season/Episode patterns (`S\d+`, `EP\s*\(?\d+.*?\)?`, `Season\s*\d+`) to set `detectedType = 'SERIES'`
  - Common torrent release tags (`1080p`, `720p`, `2160p`, `4k`, `BluRay`, `WEB-DL`, `x264`, `x265`, `HEVC`, `AAC`, `DDP5\.1`)
  - Trailing and hanging punctuation (`[\s\-_[\]().]+$`)

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run src/lib/mediaTitleCleaner.test.ts`
  Expected: PASS

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/mediaTitleCleaner.ts src/lib/mediaTitleCleaner.test.ts
  git commit -m "feat(matcher): add heuristic media title cleaner utility"
  ```

---

### Task 2: TMDB Matcher Scoring & Confidence Classifier

**Files:**
- Create: `src/services/tmdbMatcherService.ts`
- Test: `src/services/tmdbMatcherService.test.ts`

**Interfaces:**
- Consumes: `CleanedTitleResult` from `src/lib/mediaTitleCleaner.ts`
- Produces:
  ```typescript
  export interface TMDBMatchCandidate {
    id: number;
    title: string;
    releaseDate: string | null;
    posterPath: string | null;
    backdropPath: string | null;
    overview: string;
    mediaType: 'MOVIE' | 'SERIES';
    voteAverage: number;
    voteCount: number;
    score: number;
  }

  export type MatchCategory = 'HIGH_CONFIDENCE' | 'AMBIGUOUS' | 'UNMATCHED';

  export interface MatchEvaluationResult {
    category: MatchCategory;
    bestMatch: TMDBMatchCandidate | null;
    candidates: TMDBMatchCandidate[];
  }

  export function calculateCandidateScore(
    candidate: Omit<TMDBMatchCandidate, 'score'>,
    target: { title: string; year?: number | null; type?: 'MOVIE' | 'SERIES' }
  ): number;

  export function evaluateCandidates(
    candidates: Omit<TMDBMatchCandidate, 'score'>[],
    target: { title: string; year?: number | null; type?: 'MOVIE' | 'SERIES' }
  ): MatchEvaluationResult;
  ```

- [ ] **Step 1: Write the failing tests**
  Create `src/services/tmdbMatcherService.test.ts` asserting:
  - Exact normalized title + exact year produces `score >= 90` and `category: 'HIGH_CONFIDENCE'`.
  - Two candidates with identical or very close titles from different years produce `category: 'AMBIGUOUS'`.
  - Top candidate having score < 85 produces `category: 'AMBIGUOUS'`.
  - Top candidate score exceeding second candidate by < 20 points produces `category: 'AMBIGUOUS'`.
  - Empty or low-similarity (< 50) candidates return `category: 'UNMATCHED'`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/services/tmdbMatcherService.test.ts`
  Expected: FAIL

- [ ] **Step 3: Implement scoring and evaluation logic in `src/services/tmdbMatcherService.ts`**
  - Implement normalized Levenshtein/Dice title similarity (up to 50 pts).
  - Implement year alignment (+30 pts exact, +15 pts $\pm1$, +10 pts unknown).
  - Implement vote count / popularity dampening (+0 to +20 pts).
  - Implement threshold logic ($\ge 85$ and $\ge 20$ delta for `HIGH_CONFIDENCE`, $50-84$ or close delta for `AMBIGUOUS`, $< 50$ for `UNMATCHED`).

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run src/services/tmdbMatcherService.test.ts`
  Expected: PASS

- [ ] **Step 5: Commit**
  ```bash
  git add src/services/tmdbMatcherService.ts src/services/tmdbMatcherService.test.ts
  git commit -m "feat(matcher): add TMDB candidate scoring and confidence classifier"
  ```

---

### Task 3: Backend API Routes: Scan & Evaluate

**Files:**
- Create: `src/app/api/admin/media/matcher/unlinked/route.ts`
- Create: `src/app/api/admin/media/matcher/evaluate/route.ts`
- Test: `src/app/api/admin/media/matcher/matcherScan.test.ts`

**Interfaces:**
- Consumes: `prisma.media`, `cleanMediaTitle`, `evaluateCandidates`
- Produces:
  - `GET /api/admin/media/matcher/unlinked` $\to$ `{ items: Array<{ id: string, title: string, releaseYear: number | null, type: string, torrentCount: number }> }`
  - `POST /api/admin/media/matcher/evaluate` $\to$ `{ results: Array<{ mediaId: string, cleanedTitle: string, detectedType: string, extractedYear?: number, evaluation: MatchEvaluationResult, existingCollision?: { id: string, title: string, posterPath: string | null } | null }> }`

- [ ] **Step 1: Write the failing tests**
  Create `src/app/api/admin/media/matcher/matcherScan.test.ts` testing:
  - `GET /unlinked` returns only items with `tmdbId: null` and filters out items with `sourceRef` containing `skippedTmdbMatch: true`.
  - `POST /evaluate` takes an array of items, checks for DB `tmdbId` collisions against already-linked records, and attaches candidate scores.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/app/api/admin/media/matcher/matcherScan.test.ts`
  Expected: FAIL

- [ ] **Step 3: Implement `unlinked` and `evaluate` route handlers**
  - Implement `GET /api/admin/media/matcher/unlinked/route.ts` querying `prisma.media.findMany({ where: { tmdbId: null }, include: { _count: { select: { torrents: true } } } })` and filtering skipped entries.
  - Implement `POST /api/admin/media/matcher/evaluate/route.ts` executing title cleaning, querying TMDB search with throttled concurrency, running candidate evaluation, and running `prisma.media.findUnique({ where: { tmdbId: candidate.id } })` to detect collisions.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run src/app/api/admin/media/matcher/matcherScan.test.ts`
  Expected: PASS

- [ ] **Step 5: Commit**
  ```bash
  git add src/app/api/admin/media/matcher/unlinked/route.ts src/app/api/admin/media/matcher/evaluate/route.ts src/app/api/admin/media/matcher/matcherScan.test.ts
  git commit -m "feat(matcher): add unlinked scan and evaluate API routes"
  ```

---

### Task 4: Match Application, Duplicate Merging & Skip APIs

**Files:**
- Create: `src/app/api/admin/media/matcher/apply/route.ts`
- Create: `src/app/api/admin/media/matcher/skip/route.ts`
- Test: `src/app/api/admin/media/matcher/matcherApply.test.ts`

**Interfaces:**
- Consumes: `prisma.media`, `fetchDetails` (`src/services/tmdbService.ts`), `mergeMedia` (`src/lib/mediaMerge.ts`)
- Produces:
  - `POST /api/admin/media/matcher/apply`: Body `{ mediaId: string, tmdbId: number, type: 'MOVIE' | 'SERIES', forceMerge?: boolean }`
  - `POST /api/admin/media/matcher/skip`: Body `{ mediaId: string }`

- [ ] **Step 1: Write the failing tests**
  Create `src/app/api/admin/media/matcher/matcherApply.test.ts` asserting:
  - Applying a match on a clean item updates `tmdbId`, `title`, `overview`, `posterPath`, `releaseYear`, and formats `slug` as `${slugified}-${tmdbId}`.
  - Applying a match when `tmdbId` already exists and `forceMerge: false` returns `{ collision: true, existingMedia: { id, title } }`.
  - Applying a match with `forceMerge: true` executes `mergeMedia(unlinkedId, existingMediaId)` transferring torrents and deleting the unlinked duplicate.
  - Calling `skip` adds `{ skippedTmdbMatch: true }` to the media's `sourceRef`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/app/api/admin/media/matcher/matcherApply.test.ts`
  Expected: FAIL

- [ ] **Step 3: Implement `apply` and `skip` route handlers**
  - In `apply/route.ts`:
    - Check if `tmdbId` already belongs to another media record.
    - If collision and `forceMerge: true`, call `mergeMedia(mediaId, existingMedia.id)` and return merged status.
    - If collision and `!forceMerge`, return 409 Conflict with collision details.
    - Otherwise, fetch full details via `fetchDetails(tmdbId, type)`, extract metadata and artwork, format unique slug, and update `prisma.media.update`.
  - In `skip/route.ts`:
    - Read existing `sourceRef`, merge `{ skippedTmdbMatch: true }`, and save via `prisma.media.update`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run src/app/api/admin/media/matcher/matcherApply.test.ts`
  Expected: PASS

- [ ] **Step 5: Commit**
  ```bash
  git add src/app/api/admin/media/matcher/apply/route.ts src/app/api/admin/media/matcher/skip/route.ts src/app/api/admin/media/matcher/matcherApply.test.ts
  git commit -m "feat(matcher): add match application, collision merge, and skip APIs"
  ```

---

### Task 5: Interactive Admin Matcher Modal & Media Library Integration

**Files:**
- Create: `src/components/admin/TMDBMatcherModal.tsx`
- Modify: `src/app/admin/media/page.tsx`
- Test: `src/components/admin/TMDBMatcherModal.test.tsx`

**Interfaces:**
- Consumes: Backend routes (`/unlinked`, `/evaluate`, `/apply`, `/skip`), `useNotification`
- Produces: Rendered modal in Media Library with "Match TMDB IDs (N Unlinked)" launcher button.

- [ ] **Step 1: Write component tests for TMDBMatcherModal**
  Create `src/components/admin/TMDBMatcherModal.test.tsx` testing:
  - Renders progress bar and switches between "High Confidence" and "Needs Review" tabs.
  - "Approve All High Confidence" button triggers sequential apply for all confident matches.
  - Ambiguous cards display candidate posters, release years, vote ratings, and an editable search input.
  - Collision state renders "Merge into Existing Media" button.
  - "Skip / Keep Manual" button removes the item from the active triage list.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/components/admin/TMDBMatcherModal.test.tsx`
  Expected: FAIL

- [ ] **Step 3: Implement `TMDBMatcherModal.tsx` and attach to `src/app/admin/media/page.tsx`**
  - Build `TMDBMatcherModal.tsx` using Tailwind CSS, Apple squircle aesthetics, Lucide icons (`Sparkles`, `CheckCircle`, `AlertCircle`, `ArrowRight`, `Merge`, `EyeOff`, `Search`, `Loader2`).
  - Implement client-orchestrated streaming evaluation (chunks of 4 items with 250ms spacing).
  - Implement tabbed layout:
    - Tab 1: **High Confidence ($N$)** with "Approve All" and row-by-row approve buttons.
    - Tab 2: **Needs Review ($N$)** with candidate cards, manual query override, collision banner, and skip button.
  - Add button in `src/app/admin/media/page.tsx` header next to "Merge Duplicates" showing count of unlinked media and launching `TMDBMatcherModal`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run src/components/admin/TMDBMatcherModal.test.tsx`
  Expected: PASS

- [ ] **Step 5: Run full test suite to verify no regressions**
  Run: `npm run test`
  Expected: All 21+ test suites pass.

- [ ] **Step 6: Commit**
  ```bash
  git add src/components/admin/TMDBMatcherModal.tsx src/app/admin/media/page.tsx src/components/admin/TMDBMatcherModal.test.tsx
  git commit -m "feat(matcher): add TMDBMatcherModal UI and media library integration"
  ```
