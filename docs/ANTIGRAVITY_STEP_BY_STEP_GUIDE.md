# Complete Step-by-Step Guide: Using Installed Skills & Repositories in Antigravity

This guide covers how to use every installed tool, framework, subagent, and skill suite within your **Google Antigravity** environment and active projects.

---

## Architecture Overview

All tools and repositories are centralized in [`D:\Software\Antigravity\Installed`](file:///D:/Software/Antigravity/Installed) and mapped directly into Antigravity's cognitive loop, workspace rules, and subagent system:

```mermaid
flowchart TD
    User["User Prompt in Antigravity"] --> IntentParser{"Intent & Task Type"}
    
    IntentParser -->|"Complex Feature / Lifecycle"| GSD["Get-Shit-Done (GSD)<br/>Spec-Driven Phased Engine"]
    IntentParser -->|"TDD, Debugging, Plans"| SP["Superpowers Suite<br/>Proven Development Workflows"]
    IntentParser -->|"Specialized Engineering Roles"| ECC["ECC Subagents & Rules<br/>Architect, Code Review, Security"]
    IntentParser -->|"Web Research & Transcripts"| AR["Agent-Reach<br/>Zero-Fee Content Extraction"]
    IntentParser -->|"UI Polish & Interaction Design"| UI["Design-UI Suite<br/>Emil Kowalski, Minimalist, Taste"]
    IntentParser -->|"Security & Vulnerability Audit"| SEC["SkillSpector & AgentShield<br/>Static Security Verification"]
    IntentParser -->|"Minimalist / Debt Review"| PT["Ponytail<br/>YAGNI & Shortcut Tracking"]
    IntentParser -->|"LLM Proxy & Model Routing"| FLLM["FreeLLMAPI<br/>34-Provider AI Gateway"]

    GSD --> Exec["Antigravity Tool Engine<br/>Edit / Run / Verify"]
    SP --> Exec
    ECC --> Exec
    UI --> Exec
    AR --> Exec
    SEC --> Exec
    PT --> Exec
    FLLM --> Exec
```

---

## 1. Everything Claude Code (ECC): Subagents & Engineering Rules

ECC equips Antigravity with **69 specialized subagent roles**, **134 domain skills**, and comprehensive quality/security rules.

### How Antigravity Uses ECC
- **Automatic Triggers:** Antigravity automatically references rules from `.agents/rules/` for immutability, <50 line functions, mandatory TDD, and security boundaries.
- **Subagent Delegation:** Antigravity invokes dedicated child agents using `invoke_subagent` for focused, deep reasoning tasks.

### Core Subagent Roles

| Subagent Role | When to Use | Trigger Prompt in Antigravity |
| :--- | :--- | :--- |
| **`architect`** / **`code-architect`** | High-level system design, schema modeling, service decomposition | *"Analyze the architectural tradeoff between SQLite and Postgres for this feature."* |
| **`planner`** | Breaking large requirements into phased PRDs and task lists | *"Create an implementation plan for user notification preferences."* |
| **`tdd-guide`** | Enforcing test-first development (Red-Green-Refactor) | *"Write failing unit tests first for the auth token refresher."* |
| **`code-reviewer`** | Quality, readability, DRY, and naming review after edits | *"Review the changes in src/services/auth.ts against our coding standards."* |
| **`security-reviewer`** | Checking auth boundaries, injection risks, secret leaks, CSRF | *"Perform a security review of our database migration and API endpoints."* |
| **`build-error-resolver`** | Rapid TypeScript/Node build error diagnosis and minimal fixes | *"Resolve the TypeScript compilation errors in the API route handlers."* |
| **`performance-optimizer`** | Memory leaks, N+1 query fixes, render loop bottlenecks | *"Profile and optimize the render latency of the dashboard table."* |
| **`database-reviewer`** | Index design, slow query tuning, PostgreSQL Supabase best practices | *"Audit the Prisma schema and optimize indexes on user query lookups."* |

### Step-by-Step Workflow with ECC

1. **Architecture & Planning:**
   ```text
   "Act as an architect and plan a resilient queue processing module for media uploads."
   ```
2. **Test-Driven Implementation:**
   ```text
   "Using tdd-guide, create unit tests for the worker retry strategy, then write the minimal code to pass."
   ```
3. **Automated Review Gate:**
   ```text
   "Run code-reviewer and security-reviewer on our newly created service before committing."
   ```

---

## 2. Superpowers Framework: Proven Development Techniques

The Superpowers framework provides disciplined workflows for high-stakes software engineering.

### The 15 Core Skills

- **`brainstorming`**: Interactive exploration before writing any code or architecture.
- **`writing-plans`**: Producing structured, phased execution roadmaps.
- **`executing-plans`**: Step-by-step checklist execution with progress validation.
- **`subagent-driven-development`**: Dispatching isolated subagents per task to avoid context pollution.
- **`test-driven-development`**: Strict AAA (Arrange-Act-Assert) test-first methodology.
- **`systematic-debugging`**: Root cause analysis before proposing speculative patches.
- **`requesting-code-review`**: Formatting comprehensive diff summaries for code review.
- **`receiving-code-review`**: Processing reviewer suggestions without introducing regressions.
- **`using-git-worktrees`**: Creating isolated git worktrees for parallel feature exploration.
- **`finishing-a-development-branch`**: Verification checklist before merging or pushing PRs.

### Step-by-Step Workflow: Bug Fixing with Systematic Debugging

When encountering a test failure or runtime crash:

```mermaid
flowchart LR
    Bug["1. Bug Reported"] --> Reproduce["2. Reproduce with Failing Test"]
    Reproduce --> Trace["3. Root Cause Investigation"]
    Trace --> Fix["4. Minimal Surgical Fix"]
    Fix --> Verify["5. Verify Test Passes"]
    Verify --> Review["6. Regression Review"]
```

#### Step 1: Prompt Antigravity
```text
"Use systematic-debugging to investigate why auth session tokens expire prematurely."
```

#### Step 2: Expected Antigravity Behavior
1. Antigravity isolates the exact trigger path without speculative guessing.
2. Creates an executable reproduction test verifying the failure.
3. Inspects call traces and identifies the exact line where state deviates.
4. Applies a minimal, non-breaking patch.
5. Runs the reproduction test to verify it passes.

---

## 3. Get-Shit-Done (GSD): Phased Autonomous Engineering

GSD is a spec-driven lifecycle engine that structures complex projects into clear phases:

```text
Discovery  -->  Specification  -->  Planning  -->  Execution Waves  -->  Verification  -->  Release
(explore)       (spec-phase)        (plan)         (execute)             (verify/uat)       (ship)
```

### Essential GSD Slash Commands & Triggers

| Lifecycle Phase | Command / Trigger | Purpose |
| :--- | :--- | :--- |
| **1. Project Init** | `/gsd-new-project` | Establishes project context, core goals, and `PROJECT.md` |
| **2. Ideation** | `/gsd-explore` | Socratic questioning to refine architectural ideas |
| **3. Spec Contract** | `/gsd-spec-phase` | Eliminates ambiguity and defines explicit user stories |
| **4. Planning** | `/gsd-plan-phase` | Generates a granular `PLAN.md` with dependency waves |
| **5. Execution** | `/gsd-execute-phase` | Executes tasks with parallel subagents |
| **6. Lightweight Task** | `/gsd-quick` or `/gsd-fast` | Fast-track execution for small changes while preserving audit logs |
| **7. Verification** | `/gsd-verify-work` | Conversational User Acceptance Testing (UAT) |
| **8. Progress Tracking** | `/gsd-progress` | Displays milestone status and recommends next action |
| **9. Pause & Resume** | `/gsd-pause-work` / `/gsd-resume-work` | Serializes active context to disk for seamless session resumption |
| **10. Release** | `/gsd-ship` | Runs code review, creates branch, and readies PR |

### Step-by-Step Example: Launching a New Feature Phase

```text
User: "/gsd-plan-phase Implement OAuth2 social login with Google and GitHub"
Antigravity:
  1. Analyzes existing auth architecture.
  2. Breaks requirements into SPIDR vertical slices.
  3. Writes .planning/phases/02-auth/PLAN.md with Wave 1 (Data models) and Wave 2 (Routes & UI).
  4. Waits for user confirmation.

User: "/gsd-execute-phase"
Antigravity:
  1. Executes Wave 1 tasks test-first.
  2. Executes Wave 2 UI and API integrations.
  3. Validates build and test suite.

User: "/gsd-verify-work"
Antigravity:
  Runs through UAT verification checklist with interactive testing prompts.
```

---

## 4. Agent-Reach: Zero-Fee Multi-Platform Content Reader

Agent-Reach extracts live content and structured transcripts from web URLs, video platforms, social feeds, and research archives without requiring API keys.

### Supported Channels
- **Web & Articles:** Full text extraction, markdown conversion, and metadata.
- **YouTube & Bilibili:** Automatic subtitle extraction, chapter parsing, and summaries.
- **Academic:** arXiv abstracts, citations, and PDF text parsing.
- **Social Feeds:** X (Twitter), Reddit discussion threads, and GitHub repositories.

### Command-Line Usage (Terminal / PowerShell)

```powershell
# Search the web for a technical topic
agent-reach search "Next.js 15 server actions best practices"

# Read full content from any URL
agent-reach read "https://github.com/obra/superpowers"

# Inspect available channels and options
agent-reach channels
```

### Prompting in Antigravity

```text
"Use agent-reach to extract the changelog and breaking changes from https://github.com/shadcn-ui/ui/releases and summarize what affects our Tailwind setup."
```

Antigravity executes `agent-reach` in the background and delivers clean, parsed markdown directly into your session context.

---

## 5. FreeLLMAPI: 34-Provider AI Gateway & Proxy

FreeLLMAPI provides a unified, self-hosted OpenAI-compatible proxy gateway supporting 34 free and standard LLM providers.

### Repository Location
[`D:\Software\Antigravity\Installed\Repos\FreeLLMAPI`](file:///D:/Software/Antigravity/Installed/Repos/FreeLLMAPI)

### Global CLI Commands

```powershell
# Display help and supported agents
freellmapi --help

# List all supported free model providers
freellmapi list

# Check connectivity and latency to active providers
freellmapi doctor

# Manage provider API keys (stored encrypted with AES-256)
freellmapi keys list
freellmapi keys add
```

### Step-by-Step: Running FreeLLMAPI Locally

1. **Launch the Gateway Server:**
   ```powershell
   cd "D:\Software\Antigravity\Installed\Repos\FreeLLMAPI\server"
   npm run dev
   # Gateway server listens at http://localhost:3000
   ```

2. **Launch the Web Dashboard (Optional):**
   ```powershell
   cd "D:\Software\Antigravity\Installed\Repos\FreeLLMAPI\client"
   npm run dev
   # Dashboard opens at http://localhost:5173
   ```

3. **Routing Antigravity or External Agents through FreeLLMAPI:**
   Configure your agent or SDK client with:
   - **Base URL:** `http://localhost:3000/v1`
   - **API Key:** Your configured FreeLLMAPI access key from `.env`

---

## 6. NVIDIA SkillSpector: Security Auditing

NVIDIA SkillSpector is a specialized security auditor designed for AI agent skills, plugins, and MCP packages.

### What SkillSpector Detects
- Prompt injections and jailbreak payloads
- Destructive tool misuse (`rm -rf`, unexpected shell executions)
- Secret exfiltration patterns (webhook leaks, credential scraping)
- Rogue agent persistence (cron jobs, unauthorized background daemons)

### Running a Scan

```powershell
# Scan a single skill folder (e.g., within ~/.claude/skills or local project)
skillspector scan "C:\Users\moham_rkwy9b6\.claude\skills\brainstorming" --no-llm

# Scan an entire skills repository recursively
skillspector scan "D:\Software\Antigravity\Installed\Skills\Superpowers" --recursive --no-llm
```

### Interpreting Reports

```text
┌────────────────────────────────────────────────────────┐
│ SkillSpector Security Report                  v2.12.0  │
└────────────────────────────────────────────────────────┘
Risk Score: 12/100  |  Severity: LOW  |  Recommendation: SAFE TO INSTALL
Components: 4 files inspected (100% coverage)
Issues: 0 Critical, 0 High, 1 Info (unpinned tool scope)
```

> [!TIP]
> Run SkillSpector on any new skill downloaded from GitHub before adding it to your global skills or project folders.

---

## 7. AgentShield: Agent Configuration & Hook Auditing

AgentShield audits configuration files, prompt definitions, and tool hook permissions to prevent privilege escalation.

### Running AgentShield in Any Project

```powershell
# Run a quick security audit on current repository
npx ecc-agentshield scan --path "."

# Output formatted JSON audit report
npx ecc-agentshield scan --path "." --format json > audit.json
```

### Key Guardrails Enforced
- Verifies tool allowlists do not grant unmonitored write or bash access.
- Validates that lifecycle hooks do not log unredacted prompt transcripts.
- Checks for prompt defense mechanisms against indirect prompt injection.

---

## 8. Design-UI Polish Suite: Crafting High-End Interfaces

The Design-UI suite integrates **29 visual craft and interaction skills**, including Emil Kowalski's design-engineering philosophy, minimalist editorial aesthetics, brutalist grids, and advanced micro-animations.

### Key Skills & Styles

| Skill Name | Design Focus | When to Apply |
| :--- | :--- | :--- |
| **`emil-design-eng`** | Micro-interactions, spring curves, hit areas, focus rings | Refining button states, dialog transitions, smooth drawer panels |
| **`minimalist-ui`** | Typography hierarchy, warm monochrome, flat bento grids | SaaS dashboards, editorial landing pages, clean reading views |
| **`brutalist-skill`** | High-contrast borders, bold monospace typography, raw blocks | Developer tooling, technical dashboards, expressive portfolios |
| **`taste-skill`** | Color harmony, elevation hierarchy, balanced padding | Transforming rough wireframes into polished production UI |
| **`animate`** / **`improve-animations`** | Framer Motion / Tailwind CSS spring curves, gesture feedback | Eliminating abrupt layout shifts, orchestrating staggered entrance lists |

### Step-by-Step UI Polish Prompting

#### Example 1: Micro-interaction Polish
```text
"Review src/components/Modal.tsx using emil-design-eng. Ensure exit transitions feel fluid, focus traps are accessible, and the backdrop blur scales smoothly without repaint lag."
```

#### Example 2: Minimalist Layout Overhaul
```text
"Apply minimalist-ui styling to our analytics cards in src/app/dashboard/page.tsx: use warm monochrome backgrounds, sharp borders, tight typography contrast, and subtle hover lifts."
```

---

## 9. Ponytail: Minimalist Developer Mode & Debt Tracking

Ponytail enforces simplicity, YAGNI (You Aren't Gonna Need It), and transparent tracking of deferred technical debt.

### Core Commands & Skills

| Command / Prompt | Purpose |
| :--- | :--- |
| **`/ponytail`** | Toggles minimalist developer mode for concise, distraction-free changes |
| **`/ponytail-review`** | Audits recent code changes for speculative generality and unnecessary abstractions |
| **`/ponytail-debt`** | Catalogs all `shortcut:` and deferred debt items across the codebase |
| **`/ponytail-gain`** | Calculates lines of code saved, execution speed gains, and complexity reduction |

### Step-by-Step: Auditing Codebase Debt

```text
User: "/ponytail-debt"
Antigravity:
  Scans workspace for commented shortcuts or deferred refactors and outputs a prioritized debt ledger.
```

---

## 10. Complete Daily Pair-Programming Flowchart

Here is how all these tools coordinate during an end-to-end development session:

```mermaid
flowchart TD
    Start([Start Task]) --> Ideate["1. Ideate & Brainstorm<br/>(Superpowers brainstorming / GSD explore)"]
    Ideate --> Plan["2. Plan & Spec<br/>(GSD plan-phase / Superpowers writing-plans)"]
    Plan --> Architecture["3. Architectural Review<br/>(ECC architect / database-reviewer)"]
    Architecture --> TDD["4. Test-Driven Implementation<br/>(tdd-guide + Arrange-Act-Assert)"]
    TDD --> UIPolish{"Touching Frontend UI?"}
    UIPolish -->|Yes| Polish["5. Design Polish<br/>(emil-design-eng / minimalist-ui)"]
    UIPolish -->|No| Review["6. Quality & Security Gate"]
    Polish --> Review
    Review --> SecAudit["7. Code & Security Review<br/>(code-reviewer + security-reviewer + SkillSpector)"]
    SecAudit --> Verify["8. Verification & UAT<br/>(gsd-verify-work / verification-before-completion)"]
    Verify --> Finish["9. Ship & Merge<br/>(finishing-a-development-branch / gsd-ship)"]
    Finish --> Done([Feature Complete])
```

---

## 11. Quick Command Cheat Sheet

| I want to... | What to tell Antigravity |
| :--- | :--- |
| **Plan a complex feature** | *"Use GSD to plan a phased implementation for [feature]."* |
| **Fix a stubborn bug** | *"Use systematic-debugging to find the root cause of [issue]."* |
| **Write code using TDD** | *"Write unit tests first using tdd-guide before implementing the logic."* |
| **Inspect a URL or research paper** | *"Use agent-reach to extract and summarize content from [URL]."* |
| **Make UI feel fluid and polished** | *"Polish this component using emil-design-eng and smooth spring animations."* |
| **Check code security before commit** | *"Run security-reviewer and check for vulnerabilities in recently modified files."* |
| **Check for technical debt or shortcuts** | *"Run /ponytail-debt to list deferred shortcuts across the codebase."* |
| **Audit a new skill for safety** | *"Run SkillSpector on [skill path] and verify its safety score."* |
| **Launch FreeLLMAPI gateway** | Run `npm run dev` inside [`D:\Software\Antigravity\Installed\Repos\FreeLLMAPI\server`](file:///D:/Software/Antigravity/Installed/Repos/FreeLLMAPI/server) |

---
*Documentation stored in [`D:\Software\Antigravity\Installed\ANTIGRAVITY_STEP_BY_STEP_GUIDE.md`](file:///D:/Software/Antigravity/Installed/ANTIGRAVITY_STEP_BY_STEP_GUIDE.md) and [`D:\Kamunati\docs\ANTIGRAVITY_STEP_BY_STEP_GUIDE.md`](file:///D:/Kamunati/docs/ANTIGRAVITY_STEP_BY_STEP_GUIDE.md).*
