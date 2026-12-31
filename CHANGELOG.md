# Changelog

All notable user-facing changes are documented here.

## [4.1.0] - 2026-12-31

ARR SAC Tool v4.1.0 adds PyPI distribution alongside GitHub Releases. You can install or upgrade the dashboard without downloading the wheel by hand.

### What's new

- Select **Update available** to compare versions, read release notes and copy an upgrade command. If PyPI does not have the advertised version yet, choose **Use GitHub instead**.
- In Colab, the update guide links to the notebook for the new release and explains which cells to run.

### Fixed

- Safari can now sign in and out when the dashboard opens from a link that suppresses the referrer.

## [4.0.0] - 2026-12-29

ARR SAC Tool v4.0.0 ships as a Python wheel with the web interface included. No Node.js, npm, or Git required.

### What's new

- The dashboard runs directly in Colab without a public tunnel.
- **Update available** links to the latest GitHub release.
- ARR now lists the numbers of assigned papers missing from the OpenReview response.

### Reliability improvements

- Corrected commitment-stage paper lists for both named and anonymous chair groups, including when the last paper assigned to an area chair is reassigned.
- Excel export prompts you to refresh if another tab or an interrupted request updated the data.
- Signing out or switching accounts now prevents late responses from restoring the previous workspace.
- If charts fail to load, **Retry** downloads them again without leaving the Analytics tab.
- ARR papers remain available if the area chair contact lookup times out.

### Moving from v3.x

Use `arr-sac-tool` instead of `npm start`. No data migration is required.

## [3.0.0] - 2026-12-29

### Changed

- Introduced the new ARR SAC Tool logo and a redesigned desktop interface with system fonts, illustrated sign-in and venue selection, and consistent loading and empty states.
- Grouped venues into stacked ARR and Commitment panels. The account menu now lists one venue per row and shows the last sync time below **Load / Refresh**.
- Made paper titles easier to scan with single-line rows, aligned scores, and compact status indicators. Alerts now highlight only nonzero counts.
- Moved OpenReview links into thread headers, tightened discussion spacing, and added visual feedback when copying area chair emails.
- Named commitment-stage Excel exports using the displayed venue name and local export date.

### Added

- Added summary cards above Papers, Area Chairs, Alerts, Comments, and Recommendation, with explanations of how key metrics are counted.
- Restored the last venue and active tab when you reload the same browser tab, after checking your OpenReview session. Signing out now requires confirmation.

### Fixed

- Kept the logout controls visible when the header wraps and the venue list needs to scroll.
- Preserved the saved workspace through temporary network failures and rate limits. Retrying an unlisted venue checks assignments again, and a failed refresh no longer returns old data as a successful load.

## [2.13.0] - 2026-12-28

### Added

- Discover eligible venues from your OpenReview group memberships after signing in. A single match opens automatically.
- Choose a venue or switch workspaces from cards grouped into ARR Stage and Commitment Stage. Each card shows your OpenReview role.

### Changed

- Simplified sign-in to email and password. You can still enter a venue ID manually if the venue is missing or discovery fails.
- Remember recent venues separately for each OpenReview profile and place the last successfully opened venue first within its stage.

## [2.12.3] - 2026-12-28

### Changed

- Shortened chart animations in Analytics and made scatter plots appear immediately.
- Kept dashboard panels from redrawing when only the loading progress changes.
- Reused unchanged Markdown in expanded Comments and Alerts threads.
- Sped up ARR assignment processing by looking up anonymous group members directly.

## [2.12.2] - 2026-12-28

### Fixed

- Kept the last successful load for each venue available for Excel export throughout the session, even after the three-minute cache expires. A successful refresh now clears earlier export errors.
- Excluded withdrawn and desk-rejected papers from commitment rankings, analytics, and exports when either the commitment entry or the linked ARR submission has that status.
- Included meta-review issue reports in Comments and the Issue Report flag. Reports about reviews and meta-reviews no longer count toward author responses.
- Kept the meta-review score visible and clarified when the review text is unavailable.
- Extended Excel filters to cover all exported paper rows.

## [2.12.1] - 2026-12-28

### Changed

- Collapsed paper access warnings into a compact summary. Open **Details** to see affected papers and their OpenReview links, or dismiss the warning and reopen it from the count in the header.
- Kept dismissed warnings hidden across tabs and refreshes until the affected papers or access details change.
- Updated Next.js from 16.2.10 to 16.4.6.

### Fixed

- Kept wide paper tables inside their scroll area so the warning controls stay visible.

## [2.12.0] - 2026-08-11

### Added

- Added a Best Paper column to the commitment-stage Recommendation page, showing Yes, No, or N/A from venue-provided recommendation posts.
- Added SAC Recommendation analytics for recommendation and presentation-form distributions plus a full-width recommendation, meta-review, and overall-assessment relationship chart.

### Changed

- Kept recommendation categories in a stable strongest-to-weakest order and used outlined, distinct chart markers while preserving the selected venue colors.
- Displayed presentation-form values at regular font weight in the Recommendation table.

## [2.11.0] - 2026-08-06

### Added

- Added a dedicated commitment-stage Recommendation page showing each paper's raw SAC recommendation, confidence, and presentation form.
- Added paper-specific warnings and direct OpenReview links when commitment assignments reference invalid or inaccessible papers.
- Added Linux, macOS, and Windows CI coverage for the root development and production launch scripts.

### Changed

- Kept the commitment Papers page focused on review progress by removing its recommendation column and counter and moving Overall and Meta to the final columns.
- Defaulted new sessions to the EMNLP 2026 Conference venue.

### Fixed

- Loaded all accessible commitment papers when another assigned paper is unavailable instead of failing the entire dashboard.
- Made npm child-process launching portable across POSIX and Windows environments.

## [2.10.0] - 2026-08-05

### Added

- Added a commitment-stage Recommendation column and filtered `posted/total` counter based on submitted meta-reviews.
- Added recent Venue ID suggestions to the login form and accessible Venue ID help tooltips to both venue selectors.

### Changed

- Defaulted commitment-stage assignment discovery to the OpenReview Area Chairs role, with Senior Area Chairs retained as a fallback.
- Reworked assigned-paper, reply, assignment, group, and profile retrieval into bounded bulk requests and exact multi-forum streams to reduce OpenReview quota usage.
- Centered status and score columns while emphasizing only the Meta and Overall body-cell values.
- Updated the supported `openreview-py` range to 2.3.1 through the 2.3 release line.

### Fixed

- Reported OpenReview rate limits immediately with reset guidance instead of retrying 429 responses or starting browser recovery loads.
- Prevented recent-venue dropdowns and Venue ID help overlays from stretching the login or account panels.
- Restored commitment-stage paper loading for SACs represented as Area Chairs in the conference venue.

## [2.9.0] - 2026-07-28

### Added

- Added full meta-review text and its score to expanded paper details, with a scrollable reading panel and a clear empty state.

### Changed

- Rebalanced expanded paper details around reviewer scores and meta-review content, and moved the OpenReview link into a compact title-row action.

## [2.8.2] - 2026-07-17

### Added

- Added a direct saved-venue recovery panel when a signed-in browser refresh has not yet loaded workspace data.
- Added exact per-type counts to the Comments and Alerts filters, with alert declarations kept distinct from contextual thread entries.

### Fixed

- Positioned the recovery panel consistently with the login panel and preserved account-name descenders at high browser zoom.

## [2.8.1] - 2026-07-13

### Fixed

- Aligned API alert totals with the interface by counting Emergency and Delay declarations without counting contextual Official Comment replies.
- Rejected malformed restored viewer sessions before they reach account controls while preserving the profile-ID fallback for valid viewers without a display name.
- Added semantic determinate and indeterminate loading progress, reliable phase/completion/error announcements, and correct zero-width failed bars.
- Committed loaded workspace data and its completion announcement together so assistive technology cannot report success against stale content.

## [2.8.0] - 2026-07-11

### Added

- Added an inline one-step OpenReview sign-in flow that authenticates and loads a venue from the same form.
- Added an account menu with venue switching, recent-venue suggestions, refresh, and standalone logout controls.
- Added title count pills for Papers, Area Chairs, Alerts, and Comments, plus a restored full-width venue-loading progress bar.

### Changed

- Removed the persistent venue panel, moved last-sync context into the header, renamed AC Dashboard to Area Chairs, and made the May 2026 ARR venue the default.
- Redesigned and tightened the login, navigation, account, footer, and Comments layouts while preserving responsive behavior.

### Fixed

- Prevented account controls from rendering under workspace content, kept recent-venue suggestions hidden until interaction, and restored reliable logout behavior.
- Prevented stale venue data and incorrect venue context during failed switches and retries, and avoided flashing the login form while restoring a saved session.
- Corrected alert totals to count declarations rather than contextual replies, stopped failed progress bars from animating, and respected reduced-motion preferences.
- Normalized navigation and username-control heights, constrained long viewer names, and moved keyboard focus into the account dialog when it opens.

## [2.7.1] - 2026-07-11

### Changed

- Aligned OpenReview token lifetime with the local session lifetime and reported the package version through the API metadata.
- Documented the supported Node.js version, made direct API development bootstrap its Python environment, and made Colab startup fail clearly when the app does not become ready.

### Fixed

- Expired OpenReview sessions now clear local state and consistently return users to login without swallowing upstream authentication failures.
- Commitment-stage assignment-group outages now fail closed instead of silently producing incomplete dashboards.
- Bounded dashboard, login, export, and progress requests across both headers and response bodies, stopped overlapping polls, and ignored stale load responses.
- Corrected Reviews column sort direction across Papers, Alerts, and AC Dashboard tables.
- Added keyboard navigation for recent venues and focus trapping, initial focus, and focus restoration for the login dialog.
- Terminated complete development and production process trees on POSIX and Windows so reloaders and child servers do not keep ports open.

## [2.7.0] - 2026-07-10

### Added

- Added score statistics for overall assessment, excitement, soundness, and reviewer confidence, including minimum, maximum, average, and median values.

### Changed

- Reorganized Analytics into a full-width score-statistics row followed by two rows of paired charts.

## [2.6.1] - 2026-07-10

### Changed

- Scoped ARR submission and reply loading to the signed-in SAC's assigned paper numbers before fetching detailed forum data.
- Upgraded Next.js to 16.2.10 and replaced the build-time API rewrite with a runtime proxy that respects production host and port settings.
- Embedded the empty-state illustration directly in the interface so it remains crisp and self-contained.

### Fixed

- Rejected blank credential submissions without falling back to environment credentials, reported MFA and upstream login failures accurately, and preserved an existing session when a replacement login fails.
- Added OpenReview request deadlines, bounded duplicate-load waits, proactive session and cache cleanup, and secure cookies for HTTPS and forwarded HTTPS deployments.
- Prevented missing commitment links, unavailable forums, reply failures, and assignment-group failures from producing or caching incomplete dashboards.
- Kept assigned papers with no area chair visible as `Unassigned` instead of silently dropping them.
- Blocked images embedded in OpenReview-authored Markdown to prevent automatic requests to remote or local URLs.
- Cleared stale venue data and filters, recovered dashboard loads after proxy and invalid-body failures, bounded pending requests, and kept the client session intact when logout fails.
- Made Python environment validation version-aware, added Windows-compatible interpreter paths, returned nonzero startup failures, and corrected the Colab background startup flow.

## [2.6.0] - 2026-07-09

### Added

- Added reviewer score overlays to the overall assessment distribution chart for excitement, soundness, and reviewer confidence.
- Added an individual overall-score distribution chart for raw reviewer overall assessment scores.
- Added meta-review confidence parsing and charting alongside meta-review score distributions.
- Added a Ready `x/y` summary pill to the Alerts tab.
- Added overall score context beside each paper number in the Comments tab.

### Changed

- Reorganized Analytics into a two-row chart layout with consistent legends, colors, tooltip labels, and empty states.
- Kept meta-review confidence hidden when no meta-review confidence scores are available.
- Refined Paper Stats chart height so the paper type and completed-review panels align better.

## [2.5.2] - 2026-07-09

### Fixed

- Bypassed the local Next.js API proxy for browser sessions on `localhost` or `127.0.0.1` so long dashboard loads are less likely to be dropped by the web proxy.
- Passed the runtime API origin from the Next.js server page to the dashboard client so production starts with custom API ports use the correct backend.
- Derived FastAPI CORS origins from the configured local web port so custom local ports continue to support direct API calls.
- Kept raw browser connection errors in the progress card while showing actionable recovery guidance in the dashboard alert.

## [2.5.1] - 2026-07-08

### Fixed

- Recovered initial dashboard loads when a long OpenReview request finishes on the API but the local web proxy drops the browser request.
- Replaced raw browser connection errors with actionable dashboard guidance to refresh the page, sign in again if needed, and retry Load / Refresh.

## [2.5.0] - 2026-07-08

### Added

- Added sortable column headers to the AC Dashboard table, matching the Papers and Alerts table interaction pattern.
- Sorted AC Dashboard count-pair columns by completed count first, then total count, so values such as `2 / 3` and `3 / 4` order consistently.

## [2.4.2] - 2026-07-08

### Changed

- Coalesced overlapping dashboard loads for the same SAC and venue so repeated refreshes reuse the in-flight API work instead of starting duplicate OpenReview scans.
- Parallelized area chair contact lookups and reused bulk commitment-stage group data for faster dashboard assembly.
- Memoized derived dashboard data across Papers, AC Dashboard, Alerts, Comments, and Analytics to reduce repeated browser-side table and chart work.

### Fixed

- Preserved commitment-stage group fallback behavior when an expected primary assignment group exists but is empty.

## [2.4.1] - 2026-07-07

### Fixed

- Fixed Reviews column sorting in the Papers and Alerts tables so it sorts by finished review count first, then total assigned reviews.

## [2.4.0] - 2026-07-07

### Added

- Added sortable column headers to the Alerts table, matching the Papers table interaction pattern.
- Defaulted the Alerts table to sort by Ready status so papers not ready for rebuttal appear first.

## [2.3.3] - 2026-07-07

### Fixed

- Recovered dashboard refreshes when a long-running refresh finishes on the API but the local web proxy drops the browser request.
- Guarded refresh recovery against stale progress from previous loads so the app does not silently reuse old cached data.
- Changed failed load progress labels from Done to Failed.

## [2.3.2] - 2026-07-05

### Added

- Added Program Chair official comments to the Comments tab as a distinct Program Chairs type.
- Added a Program Chairs comment badge and filter support.

### Fixed

- Fixed the no-content illustration background so it blends cleanly into empty states.
- Widened empty-state helper text to avoid awkward wrapping on spacious layouts.

## [2.3.1] - 2026-07-04

### Changed

- Refined empty states across Comments, Alerts, Analytics, and lazy-loaded Analytics with softer layout and clearer wording.
- Added a polished no-content illustration for empty states.
- Rendered the no-content illustration as a real SVG image without blur filters so it stays crisp when scaled in the app.

## [2.3.0] - 2026-07-04

### Added

- Added a Paper Stats panel before the existing Analytics section.
- Added a paper type mix donut chart with Long, Short, and Other counts plus percentages.
- Added a completed-reviews distribution chart to show how many papers have each review count.
- Added percentage labels to review-count tooltips and the zero-review warning badge.

### Changed

- Refined the Paper Stats chart layout with a larger donut, side legend on wide screens, and responsive stacking on narrower screens.

## [2.2.1] - 2026-07-04

### Added

- Added compact venue summary cards for paper count and AC count after a dashboard is loaded.
- Added a Ready column to the Alerts table.

### Changed

- Combined the venue Load and Refresh controls into one Load / Refresh action.
- Changed unavailable score wording from Pending to N/A and showed individual overall scores in the Alerts table.
- Pointed the update-available badge directly to the changelog.
- Refined footer placement and venue summary styling.

## [2.2.0] - 2026-07-03

### Added

- Added an ARR-only Alerts tab for review-chasing emergencies, including reviewer delay notifications and emergency declarations.
- Added an Alerts table with paper number, area chair, paper type, review completion, emergency count, delay count, and overall score.
- Added expandable alert rows with structured alert text, official follow-up comments, and OpenReview links.
- Added alert totals in the Alerts header and dashboard API summary.
- Added a small footer with the GitHub repository link and local app version.
- Added the latest version number to the update-available badge.

### Changed

- Kept alert threads separate from the normal Comments tab so delay and emergency notices do not create duplicate or orphaned comment entries.
- Kept standalone official SAC comments out of the normal Comments tab.
- Bumped the dashboard cache version for the new API response shape.

## [2.1.4] - 2026-06-10

### Fixed

- Fixed ARR scoping for public-readable submissions whose OpenReview readers include `everyone`.
- Added per-submission SAC group metadata to keep assigned ARR papers in scope even when readers alone are not sufficient.
- Added regression tests for public-readable ARR submission scope handling.

## [2.1.3] - 2026-05-16

### Added

- Added an update-available indicator that checks the latest GitHub `package.json` version.
- Added frontend version helpers for local version display and GitHub repository links.

## [2.1.2] - 2026-05-15

### Added

- Added a production `npm run start` flow for running the API and web app together.
- Added configurable web/API hosts and ports for local, remote, and notebook-style deployments.
- Added support for using a system Python interpreter instead of the local virtual environment.
- Added Colab-oriented setup documentation.

### Changed

- Routed frontend API calls through the web app proxy instead of directly targeting the backend port from the browser.
- Expanded README setup, venue, usage, privacy, and feedback documentation.

## [2.1.1] - 2026-05-13

### Added

- Added area chair display names and email addresses to the dashboard data.
- Added AC Dashboard controls to copy all area chair emails or a single area chair email.
- Added a missing meta-review summary badge to the AC Dashboard.
- Added comment type badges and per-paper comment type breakdowns.

### Changed

- Simplified the Comments tab filters to search and type.
- Improved Comments and AC Dashboard header layouts.
- Showed missing meta-reviews with the same boolean-icon treatment used elsewhere in tables.

## [2.1.0] - 2026-05-08

### Added

- Added commitment-stage support alongside ARR-stage dashboard use.
- Added commitment-stage XLSX export support for offline SAC ranking.
- Added recent venue reuse and clearer stage-specific README guidance.
- Added the project license.

### Changed

- Compacted commitment-stage XLSX column sizing for easier offline review.
- Removed the bundled notebook from the main branch and ignored notebook files going forward.
