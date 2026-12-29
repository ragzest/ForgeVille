# PG-02 — Sync issues and pull requests from GitHub

Status: done
Epic: Projects and GitHub (milestone 0.7)
Depends on: PG-01

## Story

As the owner, I want each project's connected repository to feed the office with its real issues and pull requests, kept fresh while the app is open.

## What landed

- `src/services/github/client.ts`: reads the 100 most recently updated issues and pull requests over GitHub's REST API, from the browser. Read-only. Uses ETags so unchanged lists come back as 304. Failures become plain sentences (not found or private, bad token, rate limit with minutes to reset, offline, server error).
- `src/office/repoSync.ts`: one sync state per connected repo (`loading`, `ok`, `error`; the last good data is kept through errors). Syncs at once when a repo is connected, then polls: every 60 s with a token, and without one slowly enough to stay under GitHub's 60 requests an hour (2 min for one repo, longer for more). Waits out a used-up limit, pauses while the tab is hidden, drops data for disconnected repos.
- `src/office/useOfficeState.ts`: the hook views use; combines the simulated snapshot, the user's projects and repo sync into `OfficeState`.
- `App` starts the sync.

## Tokens

Public repositories need no token. For private ones, or a higher rate limit, the user can paste a fine-grained, read-only token. It is kept only in this browser's local storage (`forgeville.github-token`), sent only to api.github.com as a header, and never written into the repo or the build.

## Verification

- `client.test.ts`: URL, mapping, PRs filtered out of the issues list, token only as a header, 304 reuse, each failure message.
- `repoSync.test.ts`: sync on connect, drop on disconnect, last good data kept through errors, no fetching while hidden, poll intervals within the limit, token storage.
- Manual: ragzest/ForgeVille's real issues and PRs, fetched with `gh api` and passed through the mapping, give open PRs in In Review and merged PRs in Done.
