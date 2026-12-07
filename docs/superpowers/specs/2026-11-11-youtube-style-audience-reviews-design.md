# Design Document: YouTube-Style Audience Reviews

**Date:** 2026-11-11  
**Status:** Approved for Planning  
**Target:** Web application watch page (`/watch/[id]`) and title page (`/title/[id]`)

---

## 1. Intent & Purpose

Transform the audience review experience in Kamunati from a static star-rating form into a dynamic, engaging, and familiar **YouTube-style comments and discussion section**. Viewers will be able to leave top-level reviews (with optional star ratings), like and dislike comments, engage in threaded nested replies, view relative timestamps, and sort comments by popularity or date—all while retaining Kamunati's sleek dark aesthetic and spoiler protection safeguards.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **YouTube UX Paradigm:** Mimic YouTube's comment section design and interactions:
  - Sticky/focused comment input box with user avatar and dynamic "Cancel" / "Comment" buttons.
  - Thumbs up (like) and thumbs down (dislike) interactions with live counts.
  - Threaded replies under top-level comments with collapsible "▼ {N} replies" accordion.
  - Inline reply input directly under the target comment with automatic `@username` mention.
  - Relative timestamps ("just now", "15 minutes ago", "3 days ago", "(edited)").
  - Sorting by "Top comments" (ranked by likes and rating) and "Newest first".
  - Pinned comments support ("📌 Pinned by Kamunati").
- **Hybrid Star Rating Support:** Allow users to optionally attach a 1–5 star rating when posting a top-level review. This maintains aggregate movie scores while removing friction for users who just want to discuss the film.
- **Spoiler Protection:** Provide clean spoiler tagging and blur/shield overlays that users can reveal with a single click.
- **Performance & Responsiveness:** Fast loading via SWR, lazy loading of nested replies on demand, and responsive design for mobile, tablet, and desktop (including theater mode on `/watch/[id]`).

### Non-Goals
- Full rich-text/WYSIWYG editor (keep to sanitized plain text with standard line breaks and links).
- Real-time WebSockets/live chat (SWR revalidation is sufficient for comments).
- Nested reply depth beyond 2 levels (replies to replies stay flat within the parent thread, exactly like YouTube's reply structure).

### Anti-Goals
- Never allow rating ballot-stuffing: a user can only have **1 star rating per title**. Subsequent comments by the same user are discussion comments (or update their existing score).
- Do not require mandatory 1–5 star rating for every discussion comment or reply.

---

## 3. Approaches Considered

### Approach 1: Hybrid YouTube Comments + Star Ratings (Chosen)
- **Concept:** Full YouTube-style comment interface with threaded replies and like/dislike buttons, where top-level comments can optionally include a 1–5 star rating badge.
- **Pros:** Combines community conversation with title scoring; highly familiar to all web users; supports multiple comments per user while preserving rating integrity.
- **Cons:** Requires schema additions (parent-child relationship, reactions table).

### Approach 2: Pure YouTube Comments (No Star Ratings)
- **Concept:** Remove star ratings completely from comments and rely strictly on TMDB score or separate thumbs up/down for the title.
- **Why rejected:** Loses user community scoring and breaks existing aggregate score displays in cards and hero banners.

---

## 4. Technical Architecture & Engineering Decisions

### 4.1 Rating Cardinality & Aggregate Integrity (Builder Decision)
- **One Star Rating Per User Per Media:** A user can post multiple comments on a movie, but can only attach a star rating to **one** top-level review per title.
- If a user who previously rated the movie posts another comment with a new star rating, the API updates their official rating score and recalibrates `Media.reviewAvgRating`. Subsequent comments without stars are purely discussion comments.
- `Media.reviewCount` represents the total count of rated reviews for `reviewAvgRating`. An additional `Media.commentCount` or dynamic count represents total discussion comments + replies.

### 4.2 Reply Hierarchy & Threading (Builder Decision)
- **Flat 2-Level Tree:** `parentId` in `Review` always points to the root (top-level) comment.
- When replying to another reply, the client automatically inserts `@username` into the reply text, and the backend sets `parentId` to the root parent comment.
- Replies never accept star ratings (`rating` is `null` for all rows with `parentId !== null`).

### 4.3 Comment Deletion Semantics (Builder Decision)
- **YouTube/Reddit-Style Soft Deletion:**
  - If a deleted comment has active replies, its `status` is set to `"REMOVED"`, `body` is masked as `"[comment deleted]"`, and its rating (if any) is retracted from media aggregates. Nested replies remain visible and navigable.
  - If a deleted comment has zero replies, it is permanently removed from the database.

### 4.4 "Top Comments" Ranking Formula (Builder Decision)
- Sorted by:
  `ORDER BY isPinned DESC, likeCount DESC, createdAt DESC`
- Indexed by `@@index([mediaId, parentId, status, isPinned, likeCount, createdAt])`.

### 4.5 Comment Pinning Policy (Builder Decision)
- Restricted to users with `role: "ADMIN"`.
- At most 1 comment can be pinned per media item. Pinning a comment automatically unpins any previously pinned comment for that title.

---

## 5. Database Schema Changes (`prisma/schema.prisma`)

```prisma
model Review {
  id               String          @id @default(uuid())
  mediaId          String
  media            Media           @relation(fields: [mediaId], references: [id], onDelete: Cascade)
  userId           String?
  user             User?           @relation(fields: [userId], references: [id], onDelete: SetNull)
  parentId         String?         // null = top-level review/comment, non-null = reply
  parent           Review?         @relation("ReviewReplies", fields: [parentId], references: [id], onDelete: Cascade)
  replies          Review[]        @relation("ReviewReplies")
  rating           Int?            // 1–5 (optional; null for replies and discussion comments)
  body             String          // 1–2000 chars
  containsSpoilers Boolean         @default(false)
  status           String          @default("VISIBLE") // VISIBLE | HIDDEN | REMOVED
  isEditorial      Boolean         @default(false)
  authorLabel      String?         // e.g. "Editor's pick", "Verified Swarm"
  isPinned         Boolean         @default(false)
  likeCount        Int             @default(0)
  dislikeCount     Int             @default(0)
  editedAt         DateTime?
  moderatedById    String?
  moderatedBy      User?           @relation("ModeratedReviews", fields: [moderatedById], references: [id], onDelete: SetNull)
  moderationNote   String?
  createdAt        DateTime        @default(now())
  updatedAt        DateTime        @updatedAt

  reports          ReviewReport[]
  reactions        ReviewReaction[]

  @@index([mediaId, parentId, status, isPinned, likeCount, createdAt])
  @@index([userId])
}

model ReviewReaction {
  id        String   @id @default(uuid())
  reviewId  String
  review    Review   @relation(fields: [reviewId], references: [id], onDelete: Cascade)
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  type      String   // LIKE | DISLIKE
  createdAt DateTime @default(now())

  @@unique([reviewId, userId])
  @@index([reviewId, type])
}
```

---

## 6. API Endpoints

1. **`GET /api/titles/[slug]/reviews`**
   - Query params: `sort` (`top` | `newest`), `parentId` (optional for fetching replies), `limit`, `cursor`.
   - Returns: List of comments with `_count: { replies: true }`, author info, current session user reaction (`userReaction: 'LIKE' | 'DISLIKE' | null`), and media rating summary.
2. **`POST /api/titles/[slug]/reviews`**
   - Body: `{ body: string, rating?: number, parentId?: string, isSpoiler?: boolean }`
   - Validates input, rate limits, restrictions. If `parentId` is provided, ensures it points to a root comment and forbids `rating`.
3. **`POST /api/reviews/[id]/reaction`**
   - Body: `{ type: 'LIKE' | 'DISLIKE' | 'NONE' }`
   - Atomically updates user reaction and decrements/increments `likeCount` and `dislikeCount`.
4. **`POST /api/reviews/[id]/pin`**
   - Admin-only endpoint to toggle pin status.
5. **`PATCH /api/reviews/[id]`**
   - Body: `{ body: string, rating?: number, isSpoiler?: boolean }`
   - Updates comment and sets `editedAt`.
6. **`DELETE /api/reviews/[id]`**
   - Soft or hard deletes depending on whether replies exist.

---

## 7. Component Architecture (`src/components/title/ReviewsSection.tsx`)

Decompose into clean, modular sub-components:
- `ReviewsSection.tsx` (Container with SWR fetcher, sorting state, and comment list)
- `CommentInput.tsx` (YouTube-style avatar + expanding text input, optional star rating pill selector, spoiler checkbox, action buttons)
- `CommentItem.tsx` (Single comment item with author avatar, username, relative timestamp, badges, spoiler shield, like/dislike buttons, reply trigger, and 3-dots menu)
- `CommentReplies.tsx` (Collapsible replies thread with "▼ X replies", indented reply list, and inline reply box)
- `useRelativeTime.ts` (Utility formatting timestamps like "just now", "5m ago", "2h ago", "3d ago")

---

## 8. Verification Plan

1. **Automated Vitest Tests:**
   - Unit tests for relative timestamp formatter (`useRelativeTime.test.ts`).
   - API tests for comments & replies (`reviews.test.ts`):
     - Creating top-level comment with/without star rating.
     - Creating reply with `@mention` and root `parentId`.
     - Like and dislike toggling.
     - Deletion semantics (soft delete with replies, hard delete leaf).
2. **Manual End-to-End Verification:**
   - Verify on `/watch/[id]` and `/title/[id]`.
   - Verify keyboard interactions and responsive layout in theater mode.
