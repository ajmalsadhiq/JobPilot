# JobPilot — Autonomous AI Job Application Agent (Free Tier Edition)

JobPilot is a powerful, production-grade AI job application platform designed for technical job seekers. It automates your job hunt by crawling job sites (like LinkedIn), analyzing listings to determine how closely they match your profile, tailoring custom resumes and cover letters for each role, and launching a local automated browser (Playwright + Stagehand) to execute application forms.

This version is configured to run **100% for free** by using **Google's Gemini API** (Free Developer Tier via Google AI Studio) and running all web crawling and browser automation **locally on your machine** (no paid subscriptions needed).

---

## 🌟 Key Features

*   **Local LinkedIn Discovery** — Crawls LinkedIn job listings using a local Chromium instance powered by Playwright. Since it runs locally, you can authenticate and solve captchas directly inside the browser window.
*   **Gemini Match Scoring** — Uses Gemini 2.5 Flash to compare job descriptions against your experience and target role, assigning a percentage score and producing a concise matching rationale.
*   **Custom Resume Tailoring** — Dynamically adjusts your bullet points, summary, and skills to align perfectly with the target job description.
*   **PDF Generation** — Compiles and renders styled resume PDFs on the fly using `@react-pdf/renderer`.
*   **Automated Apply Workflows** — Features an experimental Stagehand automation flow that opens job application forms (Greenhouse, Lever, etc.) in a visible local browser and fills out the fields automatically.
*   **Direct Logging & Run Summary** — Logs every step of the agent's actions (e.g., search status, match scores, browser actions) to the local database, which is displayed in real-time on your dashboard.

---

## 🏗️ Technical Architecture & How It Works

```
                     ┌────────────────────────┐
                     │   Next.js 16 Website   │◄───────── User Dashboard
                     └───────────┬────────────┘
                                 │
          ┌──────────────────────┴──────────────────────┐
          ▼                                             ▼
┌──────────────────┐                            ┌───────────────┐
│   Gemini API     │                            │  InsForge DB  │
│ (AI studio Free) │                            │  (Postgres)   │
└──────────────────┘                            └───────────────┘
  - Match scoring                                 - Profile Data
  - Resume tailoring                              - Job Listings
  - Cover letters                                 - Agent Logs
          ▲
          │ (Guides browser actions)
          │
┌──────────────────┐
│    Stagehand     │
└─────────┬────────┘
          ▼
┌──────────────────┐
│    Playwright    │
│ (Local Browser)  │◄───────── Logs in to LinkedIn & fills forms
└──────────────────┘
```

1.  **Backend Services (InsForge)**: JobPilot uses [InsForge](https://insforge.dev) for user authentication, PostgreSQL database storage, and file hosting. This allows your profile data, found jobs, and PDF resumes to persist securely.
2.  **AI Orchestration (Google Gemini)**: The application interfaces with Google Gemini using the OpenAI-compatible endpoint. Gemini serves as the decision-maker, parsing job requirements, scoring compatibility, rewriting resume copy, and identifying visual fields on application forms.
3.  **Local Automation (Stagehand + Playwright)**: Instead of paid cloud browsers, Stagehand launches a Chromium browser on your computer. Stagehand uses the LLM to inspect the page DOM and visual layout, executing mouse clicks, typing inputs, and navigating forms just like a human.

---

## 🚀 Setup & Installation (Step-by-Step)

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) (v18 or higher) and `npm` installed.

### 1. Clone & Install Dependencies
Clone this repository to your computer and install the required node packages:
```bash
git clone https://github.com/JavaScript-Mastery-Pro/JobPilot.git
cd JobPilot
npm install --legacy-peer-deps
```

### 2. Install Playwright Local Browser
Download the Chromium binary used by the local Stagehand automation client:
```bash
npx playwright install chromium
```

### 3. Setup Your Environment Variables
Create a file named `.env.local` in the project root folder and insert your credentials:
```env
# InsForge (backend database + auth)
# Create a free project on https://insforge.dev to get these
NEXT_PUBLIC_INSFORGE_URL=https://your-project-id.us-east.insforge.app
NEXT_PUBLIC_INSFORGE_ANON_KEY=ik_your-project-api-key-here

# OpenAI Compatibility (for Gemini Free Tier via Google AI Studio)
OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
OPENAI_API_KEY=your-gemini-api-key-from-google-ai-studio
OPENAI_MODEL=gemini-2.5-flash

# Playwright / Stagehand Local Mode
# (Leaving these empty triggers local mode)
BROWSERBASE_API_KEY=
BROWSERBASE_PROJECT_ID=

# AgentSpan local bypass
# (Leaving this empty triggers local direct execution bypass)
AGENTSPAN_API_KEY=

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 4. Link & Initialize Your Database
InsForge requires database tables and storage buckets. Link your CLI to your InsForge project to install agent skills and deploy the database schema:
```bash
# Link the project (replace with your project ID from the InsForge dashboard)
npx @insforge/cli link --project-id your-project-id --api-base-url https://your-project-id.us-east.insforge.app --api-key ik_your-project-api-key-here

# Create the resumes storage bucket
npx @insforge/cli storage create-bucket resumes

# Import the database tables
npx @insforge/cli db import schema.sql
```

### 5. Launch the App
Start the Next.js development server:
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 📖 User Guide: How to Run Your Job Hunt

### Step 1: Create Your Profile
1. Go to `/profile` on the website.
2. Fill in your personal details, target job title, experience level, salary expectation, and a text dump of your career history.
3. Save your profile. A clean base resume will be generated for you automatically.

### Step 2: Authenticate LinkedIn
1. Start a job discovery run from the dashboard.
2. A local Chromium browser window will open on your screen.
3. If prompted, log into your LinkedIn account in that browser window. Once logged in, Stagehand will remember your session cookies so you don't need to re-authenticate on future runs.

### Step 3: Run Discovery & Review Matches
1. The crawler will search LinkedIn for postings matching your target job title.
2. Gemini will inspect the job descriptions and assign compatibility scores.
3. Go to `/jobs` to review matches. You can read the full descriptions and check out why Gemini scored them a certain way.

### Step 4: Tailor and Apply
1. Click on any matched job listing.
2. Click **Tailor Resume**. Gemini will rewrite your resume content on the fly to match the job requirements, saving the new tailored PDF.
3. Click **Apply**. A local browser will spin up, open the target job application form, and automatically type in your name, email, phone, and upload your tailored resume.
