import "server-only";

import { z } from "zod";
import { createInsforgeServer } from "@/lib/insforge-server";
import { closeStagehandSession, createStagehandSession } from "@/lib/stagehand";
import { discoverLinkedInJobs } from "./linkedin";

const DEFAULT_JOB_LIMIT = 10;

type DiscoveryInput = {
  accessToken: string;
  userId: string;
  runId: string;
  jobTitle: string;
  location: string;
  platform: string;
  customUrl?: string;
  limit?: number;
};

type DiscoveryResult = {
  success: boolean;
  data?: {
    savedJobs: number;
    skippedJobs: number;
    recordingUrl: string;
  };
  error?: string;
};

type AgentLogLevel = "info" | "success" | "warning" | "error";

const jobsSchema = z.object({
  jobs: z.array(
    z.object({
      title: z.string().describe("The job title."),
      company: z.string().describe("The company hiring for the role."),
      location: z.string().describe("The listed job location."),
      applyUrl: z
        .string()
        .describe(
          "The absolute job details or apply URL. This MUST be a valid absolute URL."
        ),
    })
  ),
});

function getInitialUrl(
  platform: string,
  jobTitle: string,
  location: string,
  customUrl?: string
): string {
  if (platform === "custom" && customUrl) {
    return customUrl;
  }

  const qJob = encodeURIComponent(jobTitle);
  const qLoc = encodeURIComponent(location);

  switch (platform) {
    case "naukri":
      return `https://www.naukri.com/jobs-in-${qLoc}?k=${qJob}`;
    case "foundit":
      return `https://www.foundit.in/s/jobs?query=${qJob}&locations=${qLoc}`;
    case "unstop":
      return `https://unstop.com/jobs?search=${qJob}`;
    case "bayt":
      return `https://www.bayt.com/en/jobs/?keyword=${qJob}&location=${qLoc}`;
    case "gulftalent":
      return `https://www.gulftalent.com/jobs/search?key=${qJob}&location=${qLoc}`;
    case "indeed_uae":
      return `https://ae.indeed.com/jobs?q=${qJob}&l=${qLoc}`;
    case "naukri_gulf":
      return `https://www.naukrigulf.com/search-jobs?kw=${qJob}&loc=${qLoc}`;
    case "wellfound":
      return `https://wellfound.com/jobs`;
    case "y_combinator":
      return `https://www.ycombinator.com/jobs`;
    case "paloalto":
      return `https://jobs.paloaltonetworks.com/`;
    case "fortinet":
      return `https://www.fortinet.com/corporate/careers`;
    case "crowdstrike":
      return `https://crowdstrike.wd5.myworkdayjobs.com/crowdstrike`;
    case "cisco":
      return `https://jobs.cisco.com/`;
    case "amazon":
      return `https://www.amazon.jobs/en/search?q=${qJob}`;
    case "google":
      return `https://www.google.com/about/careers/applications/jobs/results/?q=${qJob}`;
    case "microsoft":
      return `https://careers.microsoft.com/us/en/search-results?q=${qJob}`;
    case "accenture":
      return `https://www.accenture.com/us-en/careers/job-search?jk=${qJob}`;
    case "deloitte":
      return `https://jobs.deloitte.com/`;
    case "pwc":
      return `https://jobs.us.pwc.com/`;
    case "kpmg":
      return `https://careers.kpmg/`;
    default:
      return "";
  }
}

function getPlatformCompanyName(platform: string): string {
  switch (platform) {
    case "paloalto":
      return "Palo Alto Networks";
    case "fortinet":
      return "Fortinet";
    case "crowdstrike":
      return "CrowdStrike";
    case "cisco":
      return "Cisco";
    case "amazon":
      return "Amazon";
    case "google":
      return "Google";
    case "microsoft":
      return "Microsoft";
    case "accenture":
      return "Accenture";
    case "deloitte":
      return "Deloitte";
    case "pwc":
      return "PwC";
    case "kpmg":
      return "KPMG";
    default:
      return "";
  }
}

async function logAgentMessage(input: {
  accessToken: string;
  runId: string;
  userId: string;
  level: AgentLogLevel;
  message: string;
  jobId?: string;
}): Promise<void> {
  const insforge = createInsforgeServer(input.accessToken);
  const result = await insforge.database.from("agent_logs").insert({
    run_id: input.runId,
    user_id: input.userId,
    level: input.level,
    message: input.message,
    job_id: input.jobId,
  });

  if (result.error) {
    console.error("[agent/discovery/log]", result.error);
  }
}

async function updateRunCounts(input: {
  accessToken: string;
  runId: string;
  status: string;
  jobsFound: number;
}): Promise<void> {
  const insforge = createInsforgeServer(input.accessToken);
  const values =
    input.status === "completed" || input.status === "failed"
      ? {
          status: input.status,
          jobs_found: input.jobsFound,
          completed_at: new Date().toISOString(),
        }
      : {
          status: input.status,
          jobs_found: input.jobsFound,
        };
  const result = await insforge.database
    .from("agent_runs")
    .update(values)
    .eq("id", input.runId);

  if (result.error) {
    console.error("[agent/discovery/updateRunCounts]", result.error);
  }
}

async function saveDiscoveredJob(input: {
  accessToken: string;
  runId: string;
  userId: string;
  title: string;
  company: string;
  location: string;
  applyUrl: string;
}): Promise<string | null> {
  const insforge = createInsforgeServer(input.accessToken);
  const descriptionParts = [
    input.title,
    input.company,
    input.location,
    "Discovered via Auto-Crawler",
  ].filter(Boolean);

  const result = await insforge.database
    .from("jobs")
    .insert({
      run_id: input.runId,
      user_id: input.userId,
      title: input.title.trim(),
      company: input.company.trim(),
      location: input.location.trim(),
      linkedin_url: input.applyUrl.trim(),
      external_apply_url: input.applyUrl.trim(),
      description: descriptionParts.join("\n"),
      status: "found",
      is_tailored: false,
    })
    .select();

  if (result.error) {
    console.error("[agent/discovery/saveDiscoveredJob]", result.error);
    return null;
  }

  const row = result.data?.[0];
  return row && typeof row === "object" && "id" in row && typeof row.id === "string" ? row.id : null;
}

export async function discoverJobs(input: DiscoveryInput): Promise<DiscoveryResult> {
  const platform = input.platform || "linkedin";

  if (platform === "linkedin") {
    return discoverLinkedInJobs({
      accessToken: input.accessToken,
      userId: input.userId,
      runId: input.runId,
      jobTitle: input.jobTitle,
      location: input.location,
      limit: input.limit,
    });
  }

  const limit = input.limit ?? DEFAULT_JOB_LIMIT;
  const initialUrl = getInitialUrl(platform, input.jobTitle, input.location, input.customUrl);

  if (!initialUrl) {
    return {
      success: false,
      error: `Unsupported platform or missing custom URL: ${platform}`,
    };
  }

  await logAgentMessage({
    accessToken: input.accessToken,
    runId: input.runId,
    userId: input.userId,
    level: "info",
    message: `Starting discovery for platform ${platform} at URL ${initialUrl}`,
  });

  const session = await createStagehandSession({
    metadata: {
      purpose: `discovery-${platform}`,
      runId: input.runId,
    },
  });

  try {
    const page = session.stagehand.context.pages()[0];
    if (!page) {
      throw new Error("Stagehand did not initialize an active page.");
    }

    await page.goto(initialUrl, {
      waitUntil: "domcontentloaded",
      timeoutMs: 60_000,
    });

    // Handle search action on corporate/some pages if needed
    const needsSearchAction = [
      "wellfound", "y_combinator", "paloalto", "fortinet", "crowdstrike",
      "cisco", "deloitte", "pwc", "kpmg", "custom"
    ].includes(platform);

    if (needsSearchAction) {
      await logAgentMessage({
        accessToken: input.accessToken,
        runId: input.runId,
        userId: input.userId,
        level: "info",
        message: `Performing search action on page for "${input.jobTitle}"...`,
      });

      try {
        await session.stagehand.act(
          `If there is a job search field on this page, type the job title into it and submit/search. If there is a location search input, type the location into it if not already present. Otherwise do nothing.`,
          {
            variables: {
              jobTitle: input.jobTitle,
              location: input.location,
            },
            timeout: 30_000,
          }
        );
        await page.waitForTimeout(5000);
      } catch (actError) {
        console.error("[discovery/actSearch]", actError);
        // Continue anyway as the initial page might already show some listings
      }
    }

    await logAgentMessage({
      accessToken: input.accessToken,
      runId: input.runId,
      userId: input.userId,
      level: "info",
      message: `Extracting job listings using AI crawler...`,
    });

    const defaultCompany = getPlatformCompanyName(platform);
    const extractionPrompt = `Find up to ${limit} visible job listings on this page. For each listing, extract:
- The job title
- The company name (if not explicitly shown, use "${defaultCompany || 'the hiring company'}")
- The job location
- The absolute URL to view details or apply for the job (must be a valid absolute URL starting with http:// or https://).
If no jobs are visible or found, return an empty array. Do not invent links.`;

    const extracted = await session.stagehand.extract(
      extractionPrompt,
      jobsSchema
    );

    const jobs = (extracted.jobs || [])
      .filter((job) => job.title && job.applyUrl)
      .slice(0, limit);

    let savedJobs = 0;
    let skippedJobs = 0;

    for (const job of jobs) {
      const companyName = job.company || defaultCompany || "Hiring Company";
      const savedJobId = await saveDiscoveredJob({
        accessToken: input.accessToken,
        runId: input.runId,
        userId: input.userId,
        title: job.title,
        company: companyName,
        location: job.location || input.location || "Remote",
        applyUrl: job.applyUrl,
      });

      if (!savedJobId) {
        skippedJobs += 1;
        continue;
      }

      savedJobs += 1;
      await logAgentMessage({
        accessToken: input.accessToken,
        runId: input.runId,
        userId: input.userId,
        level: "success",
        message: `Saved ${job.title} at ${companyName} from ${platform}.`,
        jobId: savedJobId,
      });
    }

    await closeStagehandSession(session);

    await updateRunCounts({
      accessToken: input.accessToken,
      runId: input.runId,
      status: "completed",
      jobsFound: savedJobs,
    });

    return {
      success: true,
      data: {
        savedJobs,
        skippedJobs,
        recordingUrl: session.browserbaseSession.recordingUrl,
      },
    };
  } catch (error) {
    console.error(`[agent/discovery] Error discovering jobs for ${platform}:`, error);
    await updateRunCounts({
      accessToken: input.accessToken,
      runId: input.runId,
      status: "failed",
      jobsFound: 0,
    });
    try {
      await session.stagehand.close({ force: true });
    } catch {}

    return {
      success: false,
      error: `Could not find ${platform} jobs.`,
    };
  }
}
