# SmogWise AI — Code Quality Improvement & Regression Protection Report

**Repository:** `c:\Users\DELL\SmogWise_AI` (`rachit101-cell/SmogAI`, branch `main`)  
**Date:** 2026-11-29  
**Baseline Reference Commits:** Initial `fe1f1cc`, Deployment fixes `dd8a8df` / `7b4bb8a`, First-pass refactoring `450534a`, plus targeted optimization and contract alignment changes verified in this session.

---

## 1. Original Evaluation Scores & Optimization Target

| Evaluation Criterion | Starting Score | Target / Minimum Requirement | Verification Status |
|---|---:|---:|---|
| **Code Quality** | 88 / 100 | Target **100 / 100** | All internal static, typing, modularity, contract, and lint gates passing (official evaluator unavailable; see Section 17) |
| **Security** | 99 / 100 | Maintain **>= 99 / 100** | Preserved — Bandit 0 findings, strict `extra="forbid"` response schemas added, all security tests passing |
| **Efficiency** | 99 / 100 | Maintain **>= 99 / 100** | Preserved/improved — `/environment` p50 = `4.59 ms`, p95 = `5.35 ms`; Next.js shared JS = `103 kB` |
| **Testing** | 99 / 100 | Maintain **>= 99 / 100** | Improved — Backend `76/76` (`94%` cov), Vitest `10/10`, Playwright Chromium `25/25` |
| **Accessibility** | 99 / 100 | Maintain **>= 99 / 100** | Preserved — `8/8` WCAG 2.2 AA axe-core route scans pass with `0` critical/serious violations; Escape handling added to action log dialog |
| **Problem Statement Alignment** | 99 / 100 | Maintain **>= 99 / 100** | Improved — Fixed Community Hub UI↔API field mismatches and verified full E2E create/publish/enroll/log/delete journey |

> **Important Note on Official Scoring:** Because the external automated AI evaluator is not executable in this local environment, this report strictly separates **verified local tool outputs** from **official score targets** and does not assert an unmeasured official score.

---

## 2. Baseline Verification Results

### 2.1 Pre-Refactor Baseline (`fe1f1cc` / `docs/EVALUATION_REPORT.md` / prior session)
- **Backend tests:** `74/74` passed, `91%` total coverage
- **Frontend tests:** Vitest `7/7` passed; Playwright `24/24` passed (`16` E2E + `8` WCAG 2.2 AA axe-core scans)
- **Measured HTTP latency:** `/api/v1/health` `5.53 ms` p50 / `19.39 ms` p95; `/api/v1/environment?city_id=demo:new-delhi` `9.24 ms` p50 / `12.08 ms` p95
- **Identified pre-`450534a` quality issues:** High cyclomatic complexity in `generate_routine_plan` (`C901=12`) and `log_challenge_action` (`C901=20`), monolithic pages (`routine/page.tsx` at 659 lines, `community/page.tsx` at 781 lines), `# type: ignore` suppressions (3), bare `assert` statements triggering 6 Bandit B101 Low findings (`backend/bandit_report.json`), unused `argon2-cffi` requirement, unformatted test file, and missing CI workflow.

### 2.2 Session Baseline Verified on Commit `450534a`
- `ruff check app tests` (`max-complexity = 10`): 0 errors (42 Python files)
- `ruff check app --select D --ignore D100,D104,D105,D107,D203,D213`: **30 `D101` public-class docstring warnings**
- `mypy app` (strict): 0 errors across 31 files
- `bandit -r app -q`: 0 findings
- `pytest --cov=app --cov-report=term-missing -q`: `74/74` passed, **92%** coverage (`1778` statements, `95` missed, `394` branches, `83` partial), with `PytestDeprecationWarning` (`asyncio_default_fixture_loop_scope` unset)
- `npm run typecheck`: 0 errors
- `npm run lint`: 0 errors, with **1 `eslint-disable-next-line react-hooks/exhaustive-deps` suppression** in `frontend/src/lib/context/AppContext.tsx:245`
- `npm test`: 3 files, `7/7` passed

---

## 3. Identified Code Quality Deficiencies & Root Causes

| # | Severity | Location | Deficiency | Root Cause |
|---|---|---|---|---|
| 1 | **Critical** | `frontend/src/lib/types.ts`, `api.ts`, `app/community/page.tsx`, `ChallengeCard.tsx`, `ActionLogModal.tsx` | **Community Hub UI ↔ Backend API contract drift:** Frontend expected `id`, `privacy_threshold`, `aggregate.status`, `contributor_count`, `min_threshold`, `action_count`, `log_date`, `estimated_co2_saved_kg`, `{ community }`, `{ challenge }`, `{ log }`, and wrong `buildActionFields` payload keys (`round_trip_km`, `shared_trip_ref`, `avoided_km`, `vehicle_type`), plus `ApiErrorDetail.field_errors` was typed as an array instead of a map. Also `ActionLogModal` lacked required safety checkboxes (`safely_parked`, `no_safety_critical_need`) for `reduce_idling`. | Community API endpoints in `backend/app/api/community.py` returned untyped `dict[str, Any]` without Pydantic `response_model` schemas, allowing frontend types to drift silently without compiler detection. |
| 2 | **High** | `backend/app/api/community.py`, `plans.py`, `home.py`, `assistant.py` | **Missing typed response schemas on 17 FastAPI endpoints:** Routes returned `dict[str, Any]` instead of strict Pydantic `BaseModel` response schemas (unlike `session.py`, `environment.py`, and `profile.py`). | Response contracts were left implicit as raw dictionaries during initial rapid endpoint delivery. |
| 3 | **High** | `backend/app/api/plans.py` (`create_plan` 110L, `compare_impact` 61L), `backend/app/api/assistant.py` (`ask_assistant` 80L) | **Business/orchestration logic embedded directly in FastAPI route handlers:** DB queries, profile revision validation, Gemini context building, override application, and persistence lived directly in HTTP handlers. | No dedicated service module existed for planning/assistant orchestration (unlike `services/environment.py` and `services/community.py`). |
| 4 | **Medium** | `frontend/src/lib/context/AppContext.tsx` | **Linter suppression (`eslint-disable-next-line react-hooks/exhaustive-deps`) and impure state updater:** `selectCity` called `setPlan`/`setAcceptedActionIds` inside `setCity(prev => ...)` and mount initialization relied on suppressed hook dependencies. | `refreshEnvironment` closed over reactive `city` and `handleApiError` (which changes with language), preventing honest hook dependencies without re-fetching on EN/HI toggle. |
| 5 | **Medium** | `backend/app/domain/home_advice.py` | **Monolithic 179-line function:** `generate_home_advice` constructed all 5 conditional action cards inline in one long function. | All card variants were written sequentially in a single function rather than focused card builders. |
| 6 | **Medium** | `backend/app/domain/aqi.py`, `impact.py`, `main.py`, `frontend/src/app/*.tsx`, `AppShell.tsx` | **Repeated logic across backend and UI:** Duplicated float parsing in `aqi.py`; duplicated delta/percent logic in `impact.py`; duplicated 413 response construction in `main.py`; duplicated alert/status/missing-city banners across 7 React pages; duplicated desktop/mobile nav mapping and mismatched demo badge color check in `AppShell.tsx`. | Shared helper extraction had not been performed on smaller UI patterns and utility blocks. |
| 7 | **Medium** | `backend/app/domain/optimizer.py`, `impact.py`, `services/community.py` | **Weakened inner typing (`Any` on `Decimal` / `EmissionFactor`) and magic numbers:** `optimizer.py` annotated `base_exp`/`base_co2` as `Any`; `impact.py` typed `factor_registry` as `dict[str, Any]`; constants (`1440`, `20`, `24`, `60`, `30`, `7`, `50`) were inline literals. | Quick signatures were left over from prototyping. |
| 8 | **Medium** | `backend/app/api/*.py`, `providers/*.py`, `services/cache.py`, `main.py`, `alembic/env.py`, `pyproject.toml` | **30 public classes missing docstrings (`D101`), dead-import suppression `_ = pool.NullPool`, un-disposed Alembic engine, and pytest deprecation warning:** Docstring rule `D` was disabled in Ruff, `alembic/env.py` retained `_ = pool.NullPool`, and `asyncio_default_fixture_loop_scope` was unset. | Missing lint rule enforcement for docstrings and minor config cleanup. |
| 9 | **Low** | `frontend/src/app/page.tsx`, `settings/page.tsx`, `community/page.tsx` | **Hardcoded fallback metrics & unconditional demo text:** `HomePage` displayed fallback `318 / 242 / 368 / HAZARDOUS` when `snapshot` was null, `HomePage`/`SettingsPage` showed `offlineDemoNote` even in Live Mode, and `community/page.tsx` retained header/dialog markup inline (472 lines). | Leftover UI placeholders from initial demo scaffolding. |

---

## 4. Files Modified & Created

### 4.1 Prior Refactoring Commit (`450534a`, verified in repo history)
- Split `backend/app/domain/optimizer.py` and `backend/app/services/community.py` to enforce Ruff `C901 <= 10`.
- Decomposed `frontend/src/app/routine/page.tsx` into `components/routine/{HouseholdProfileFieldset,ActivityEditorList,ProposedPlanSection}.tsx` and `frontend/src/app/community/page.tsx` into `components/community/{CommunityOnboarding,PublishChallengeForm,ChallengeCard,ActionLogModal}.tsx`.
- Removed `# type: ignore` from `backend/app/services/environment.py` and `backend/app/main.py` using `TypedDict` (`DemoForecastPayload`) and proper callable annotations.
- Replaced production `assert` statements with explicit `RuntimeError` / `AppError`, removed unused `argon2-cffi`, added `GZipMiddleware` / SQLite pragmas / `Cache-Control`, and added `.github/workflows/ci.yml`.

### 4.2 Optimization & Alignment Changes Executed in Current Cycle

#### Backend
- **[New]** `backend/app/services/planning.py`: Extracted `create_routine_plan`, `recompute_plan_impact`, `answer_household_question`, `_load_validated_profile`, `_resolve_accepted_activities`, and `_apply_activity_overrides` from route handlers.
- `backend/app/api/plans.py`: Added strict Pydantic response models (`RecommendationResponse`, `ComparisonMetricResponse`, `PlanExplanationItemResponse`, `PlanExplanationsBlock`, `PlanResponse`, `ImpactResponse`) and delegated route logic to `services/planning.py`.
- `backend/app/api/assistant.py`: Added `AssistantResponse` model with docstrings and delegated route logic to `services/planning.py`.
- `backend/app/api/home.py`: Added `HomeActionCardResponse` and `HomeAdviceResponse` strict Pydantic models and docstrings.
- `backend/app/api/community.py`: Added strict `ConfigDict(extra="forbid")` response models for all 13 Community Hub endpoints (`ChallengeTemplateResponse`, `ChallengeTemplatesResponse`, `ChallengeAggregateResponse`, `ChallengeResponse`, `ChallengesListResponse`, `CommunitySummaryResponse`, `MyCommunityResponse`, `CreateCommunityResponse`, `JoinCommunityResponse`, `RotateInviteResponse`, `EnrollResponse`, `ActionLogResponse`, `MyLogsResponse`, `DeleteResponse`, `LeaveResponse`).
- `backend/app/api/environment.py`, `profile.py`, `providers/demo.py`, `providers/gemini.py`, `services/cache.py`: Added concise class docstrings (`D101`).
- `backend/app/domain/aqi.py`: Extracted `_parse_non_negative_float` and converted `classify_us_aqi` to a table-driven `_US_AQI_BREAKPOINTS` mapping.
- `backend/app/domain/home_advice.py`: Decomposed `generate_home_advice` into `_build_indoor_smoke_card`, `_build_cooking_card`, `_build_damp_cleaning_card`, `_build_ventilation_card`, and `_build_filtration_card`.
- `backend/app/domain/impact.py`: Added `HOURS_PER_DAY`, `MINUTES_PER_HOUR`, `PERCENT_SCALE`, `DISPLAY_QUANTUM`; extracted `_summarize_metric_delta`; replaced `dict[str, Any]` with `Mapping[str, EmissionFactor]`.
- `backend/app/domain/optimizer.py`: Added `MAX_ACTIVITIES_PER_ROUTINE` and `MINUTES_PER_DAY`; replaced `Any` on `base_exp` / `base_co2` with `Decimal | None`.
- `backend/app/services/community.py`: Replaced magic constants (`7`, `30`, `50`) with `INVITE_TTL_DAYS`, `MAX_CHALLENGE_DURATION_DAYS`, `MAX_PAGE_LIMIT`.
- `backend/app/main.py`: Extracted `_payload_too_large_response` and added middleware docstring.
- `backend/alembic/env.py`: Removed unused `pool` / `_ = pool.NullPool` workaround and added `try ... finally: connectable.dispose()`.
- `backend/pyproject.toml`: Enabled Ruff `D` docstring enforcement (`app/**`), preserved `C901 <= 10`, and set `asyncio_default_fixture_loop_scope = "function"`.
- **[New]** `backend/tests/unit/test_planning_service.py`: Added integration/unit coverage for profile unset/stale revision/city mismatch, missing/unknown plan impact errors, and deterministic mode/occupancy overrides.

#### Frontend
- `frontend/src/lib/types.ts`: Aligned `ApiErrorDetail.field_errors`, `CommunitySummary`, `CreateCommunityResponse`, `JoinCommunityResponse`, `ChallengeAggregate`, `ChallengeItem`, and `ActionLogItem` 1-for-1 with backend Pydantic response schemas.
- `frontend/src/lib/api.ts`: Aligned return types for `createCommunity`, `joinCommunity`, `rotateInvite`, `createChallenge`, `enrollChallenge`, and `logChallengeAction`.
- **[New]** `frontend/src/lib/community.ts`: Extracted and fixed `buildActionFields` payload mapping for `carpool`, `avoid_trips`, `reduce_idling`, and `avoid_waste_burning`.
- **[New]** `frontend/src/components/community/CommunityHeaderCard.tsx`: Extracted community header, invite banner, and destructive action confirmation dialog from `community/page.tsx`.
- `frontend/src/app/community/page.tsx`: Updated to use `community_id`, `challenge_id`, `CommunityHeaderCard`, `buildActionFields`, and shared banners (reduced from 472 to 370 lines).
- `frontend/src/components/community/ChallengeCard.tsx`: Fixed `suppressed` aggregate rendering, `challenge_id`, `log_id`, `date`, `estimated_co2_kg`, and added status pill + inactive challenge button guards.
- `frontend/src/components/community/ActionLogModal.tsx`: Added `Escape`-to-close keyboard handler and required safety confirmation checkboxes (`safelyParked`, `noSafetyCriticalNeed`) for `reduce_idling`.
- `frontend/src/lib/context/AppContext.tsx`: Eliminated `eslint-disable-next-line react-hooks/exhaustive-deps`, replaced updater side-effect in `selectCity` with pure `cityRef` guard, extracted `resolveInitialCity`, and preserved stable callbacks without extra API requests on language changes.
- **[New]** `frontend/src/lib/aqi.ts`: Centralized `getAqiCategoryLabel`, `getAqiBadgeStyle`, and `formatForecastTime`.
- **[New]** `frontend/src/components/FeedbackBanners.tsx`: Extracted shared `ErrorBanner`, `StatusBanner`, and `MissingCityBanner`.
- `frontend/src/components/AppShell.tsx`: Extracted `NavLinkItems` to deduplicate desktop/mobile nav links and aligned `statusBadgeClass` with `isEffectiveDemo`.
- `frontend/src/lib/i18n/dictionaries.ts`, `app/page.tsx`, `app/settings/page.tsx`, `app/dashboard/page.tsx`, `components/ForecastChart.tsx`, `app/routine/page.tsx`, `app/home/page.tsx`, `app/impact/page.tsx`, `app/assistant/page.tsx`: Adopted shared banners/helpers, replaced hardcoded AQI fallback numbers with `"—"` when `snapshot` is absent, and made Live vs Demo provenance descriptions conditional on `appMode`.
- **[New]** `frontend/src/tests/community.test.tsx`: Added unit tests verifying all 4 `buildActionFields` payloads, suppressed/unsuppressed `ChallengeCard` states, `FeedbackBanners`, and `lib/aqi` helpers.
- `frontend/tests/journey.spec.ts`: Expanded E07 Playwright test with a complete live E2E Community Hub flow (`create → publish → enroll → log carpool action → delete`).

---

## 5. Before-and-After Static Analysis, Complexity, Duplication & Type Safety Comparison

| Check | Before (Baseline `450534a` / pre-refactor) | After (Verified Current Working Tree) |
|---|---|---|
| **Ruff lint (`E,F,I,B,UP,S,SIM,C90`)** | 0 errors after `450534a` (pre-`450534a`: C901=20, C901=12) | **0 errors** across 45 Python files |
| **Ruff docstring checks (`D`)** | 30 `D101` warnings in `app/` | **0 errors** (enforced in `pyproject.toml`) |
| **Ruff formatting (`--check`)** | 42/42 in `app` + `tests`; `alembic/env.py` unsorted | **45/45 formatted**, exit `0` |
| **Mypy (`--strict`)** | 0 errors in 31 files (pre-`450534a`: 3 `# type: ignore`) | **0 errors in 32 files**, **0 `# type: ignore`** |
| **Typed FastAPI `response_model` coverage** | 3 of 7 router modules (`session`, `environment`, `profile`) | **7 of 7 router modules** (all endpoints strict Pydantic validated) |
| **Cyclomatic complexity (`C901`)** | Max 20 pre-`450534a`; <=10 in `450534a` | **0 functions > 10** under Ruff `C901` |
| **ESLint & React hooks suppressions** | 0 errors, **1 `eslint-disable`** (`AppContext.tsx:245`) | **0 errors, 0 `eslint-disable` suppressions** |
| **TypeScript (`tsc --noEmit`)** | 0 errors (but `types.ts` drifted from Community API) | **0 errors**, Community types 1-for-1 matched to backend |
| **Untyped escapes (`: any`, `as any`, `@ts-`, `noqa`, `TODO/FIXME`)** | 1 `_ = pool.NullPool`, 1 `eslint-disable`, `Any` in domain signatures | **0 suppressions, 0 TODO/FIXMEs, 0 `as any` / `: any`** |

---

## 6. Test Coverage & Suite Comparison

| Suite | Pre-Optimization (`EVALUATION_REPORT.md`) | Session Baseline (`450534a`) | Current Verified Result |
|---|---|---|---|
| **Backend `pytest`** | 74 passed (`91%` cov) | 74 passed (`92%` cov) | **76 passed (`94%` cov: 1987 stmts, 73 missed, 374 branches, 69 partial)** |
| **Frontend `vitest`** | 3 files, 7 passed | 3 files, 7 passed | **4 files, 10 passed** |
| **Playwright Chromium (E2E + Axe)** | 24 passed (16 E2E + 8 axe) | 24 passed (16 E2E + 8 axe) | **25 passed (17 E2E + 8 WCAG 2.2 AA axe)** |
| **Next.js Production Build (`next build`)** | 11 routes, 103 kB shared JS | 11 routes, 103 kB shared JS | **11 routes compiled cleanly, 103 kB shared JS** |

---

## 7. Regression Protection Verification Across All Other Criteria

### 7.1 Security Regression Verification (`>= 99/100` protected)
- `bandit -r app -q`: **0 findings** across High, Medium, and Low severity.
- Added runtime Pydantic `ConfigDict(extra="forbid")` validation on **outputs** of all Community, Plan, Impact, Home Advice, and Assistant endpoints, ensuring no internal fields can leak accidentally.
- Session cookie (`HttpOnly`, `SameSite=Lax`), CSRF header validation, `Origin`/`Referer` checks, rate limiting, `k >= 5` aggregate suppression, and medical safety guardrails remain verified by `test_session_security.py`, `test_security_branches.py`, `test_planning_and_ai.py`, `test_community.py`, and `test_planning_service.py`.

### 7.2 Efficiency Regression Verification (`>= 99/100` protected)
- Measured against live local `uvicorn` (`APP_MODE=demo`) after edits (`30` requests each after `5` warmup requests with `Accept-Encoding: gzip`):
  - `/api/v1/health`: **p50 = 4.32 ms, p95 = 6.02 ms** (0 errors)
  - `/api/v1/environment?city_id=demo:new-delhi`: **p50 = 4.59 ms, p95 = 5.35 ms** (0 errors)
- Fixing `AppContext.tsx` hook dependencies prevents accidental re-fetching of health/session/profile/environment when toggling language EN <-> HI.
- Next.js shared client bundle size remained unchanged at **103 kB** (`npm run build`).

### 7.3 Accessibility Regression Verification (`>= 99/100` protected)
- Ran Playwright `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) across all 8 routes (`/`, `/dashboard`, `/routine`, `/home`, `/impact`, `/community`, `/assistant`, `/settings`): **8/8 passed with 0 critical or serious violations**.
- Keyboard focus/skip-link (`Tab`), mobile drawer `Escape`, 375 px mobile overflow (`<= 377 px`), and EN/HI switching all passed in Playwright (`journey.spec.ts`), plus `ActionLogModal` now handles `Escape` to close cleanly.

### 7.4 Problem Statement Alignment Verification (`>= 99/100` protected)
- All 6 workflows (Air Dashboard, Routine Optimizer, Healthy Home, Impact Lab, Community Action Hub, Bilingual AI Assistant) and Offline Demo Mode passed E2E Playwright journeys (`17/17`), including the newly added real Community Hub UI E2E flow (`create → publish → enroll → log carpool action → delete`).

---

## 8. Actual Commands Executed & Observed Outcomes

1. `cd backend; .\.venv\Scripts\ruff format app tests alembic/env.py --check` → Exit `0` (`45 files already formatted`)
2. `cd backend; .\.venv\Scripts\ruff check app tests alembic/env.py` → Exit `0` (`All checks passed!`)
3. `cd backend; .\.venv\Scripts\mypy app` → Exit `0` (`Success: no issues found in 32 source files`)
4. `cd backend; .\.venv\Scripts\bandit -r app -q` → Exit `0` (`0` issues)
5. `cd backend; .\.venv\Scripts\pytest --cov=app --cov-report=term-missing -q` → Exit `0` (`76 passed`, `94%` coverage)
6. `cd frontend; npm run typecheck` → Exit `0` (`tsc --noEmit` clean)
7. `cd frontend; npm run lint` → Exit `0` (`eslint .` clean)
8. `cd frontend; npm test` → Exit `0` (`4` test files, `10/10` passed)
9. `cd frontend; npm run build` → Exit `0` (`11/11` routes built, `103 kB` shared First Load JS)
10. Local `uvicorn` (`APP_MODE=demo`) + 30-request `httpx` latency benchmark + `cd frontend; npx playwright test --project=chromium` → Exit `0` (`/health` p50 `4.32 ms` / p95 `6.02 ms`; `/environment` p50 `4.59 ms` / p95 `5.35 ms`; Playwright **25/25 passed**)

---

## 9. Remaining Issues, Limitations & Unresolved Risks

- **Official Evaluator Unavailable:** The external AI grading harness used to generate the prior `88/100` Code Quality score is not available in this workspace. All metrics above reflect verified local tooling (`ruff`, `mypy`, `bandit`, `pytest`, `tsc`, `eslint`, `vitest`, `next build`, `playwright`/`axe-core`, and HTTP benchmarking); the actual post-change score assigned by the official evaluator cannot be measured here.
- **Unused Optional Dependencies Left Pinned:** `zod` in `frontend/package.json` and `python-multipart` in `backend/requirements.txt` are unused at runtime by the current JSON-only application, but were left intact to avoid desynchronizing `package-lock.json` (`npm ci`) or breaking pinned environment assumptions without user sign-off. Transitive advisories recorded in `backend/pip_audit.json` and `frontend/npm_audit.json` (documented in `docs/EVALUATION_REPORT.md` and `docs/SECURITY.md`) remain unchanged.
- **Live Network Integration:** Default automated tests verify Open-Meteo and Gemini integrations via mocked transports (`httpx.MockTransport`) and deterministic `APP_MODE=demo` fixtures rather than making unmocked external network calls.
- **E2E Coverage of Community Member Multi-Session Flow:** While backend multi-session privacy suppression (`k = 4` vs `k = 5`), invite rotation, idempotency conflict, and shared-trip deduplication are tested in `backend/tests/integration/test_community.py`, Playwright E2E exercises owner creation/publish/enroll/carpool logging/deletion in a single browser context.
