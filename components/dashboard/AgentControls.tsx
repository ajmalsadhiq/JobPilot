"use client";

import { LoaderCircle, MapPin, Search, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type {
  AgentFindResult,
  AgentStopResult,
  DashboardActiveRun,
} from "@/types";

type AgentControlsProps = {
  activeRun: DashboardActiveRun | null;
  defaultJobTitle: string;
  defaultLocation: string;
};

function isAgentFindResult(value: unknown): value is AgentFindResult {
  if (value === null || typeof value !== "object") {
    return false;
  }

  return "success" in value && typeof value.success === "boolean";
}

function isAgentStopResult(value: unknown): value is AgentStopResult {
  if (value === null || typeof value !== "object") {
    return false;
  }

  return "success" in value && typeof value.success === "boolean";
}

function getRunStatusLabel(status: string): string {
  if (status === "finding") {
    return "Finding jobs";
  }

  if (status === "applying") {
    return "Running apply attempt";
  }

  return "Running";
}

export function AgentControls({
  activeRun,
  defaultJobTitle,
  defaultLocation,
}: AgentControlsProps) {
  const router = useRouter();
  const [jobTitle, setJobTitle] = useState(defaultJobTitle);
  const [location, setLocation] = useState(defaultLocation);
  const [platform, setPlatform] = useState("linkedin");
  const [customUrl, setCustomUrl] = useState("");
  const [isFinding, setIsFinding] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const hasActiveRun = activeRun !== null;
  const controlsDisabled = isFinding || isStopping || hasActiveRun;
  const requiresLocation = ["linkedin", "naukri", "foundit", "unstop", "bayt", "gulftalent", "indeed_uae", "naukri_gulf"].includes(platform);
  const canFind =
    jobTitle.trim().length > 0 &&
    (requiresLocation ? location.trim().length > 0 : true) &&
    (platform === "custom" ? customUrl.trim().length > 0 : true) &&
    !controlsDisabled;
  const canStop = hasActiveRun && !isStopping && !isFinding;

  function handleFind(): void {
    if (!jobTitle.trim()) {
      setError("Enter a job title before starting the agent.");
      setSuccessMessage("");
      return;
    }

    if (requiresLocation && !location.trim()) {
      setError("Enter a location before starting the agent for this platform.");
      setSuccessMessage("");
      return;
    }

    if (platform === "custom" && !customUrl.trim()) {
      setError("Enter a custom career page URL before starting the agent.");
      setSuccessMessage("");
      return;
    }

    if (!canFind) {
      return;
    }

    setError("");
    setSuccessMessage("");
    void findJobs();
  }

  function handleStop(): void {
    if (!canStop) {
      return;
    }

    setError("");
    setSuccessMessage("");
    void stopAgent();
  }

  async function findJobs(): Promise<void> {
    try {
      setIsFinding(true);
      const response = await fetch("/api/agent/find", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          jobTitle: jobTitle.trim(),
          location: location.trim(),
          platform,
          customUrl: platform === "custom" ? customUrl.trim() : undefined,
        }),
      });
      const result: unknown = await response.json();

      if (!isAgentFindResult(result) || !result.success || !result.data) {
        setError(
          isAgentFindResult(result) && result.error
            ? result.error
            : "Could not start the agent. Try again.",
        );
        return;
      }

      setSuccessMessage(
        `Found ${result.data.savedJobs} jobs and saved ${result.data.matchedJobs} strong matches.`,
      );
      router.refresh();
    } catch (findError) {
      console.error("[AgentControls/find]", findError);
      setError("Could not start the agent. Try again.");
    } finally {
      setIsFinding(false);
    }
  }

  async function stopAgent(): Promise<void> {
    try {
      setIsStopping(true);
      const response = await fetch("/api/agent/stop", {
        method: "POST",
      });
      const result: unknown = await response.json();

      if (!isAgentStopResult(result) || !result.success || !result.data) {
        setError(
          isAgentStopResult(result) && result.error
            ? result.error
            : "Could not stop the agent. Try again.",
        );
        return;
      }

      setSuccessMessage(
        result.data.stopped
          ? "Agent run stopped."
          : "No active agent run was found.",
      );
      router.refresh();
    } catch (stopError) {
      console.error("[AgentControls/stop]", stopError);
      setError("Could not stop the agent. Try again.");
    } finally {
      setIsStopping(false);
    }
  }

  return (
    <section className="rounded-2xl border border-default bg-surface">
      <div className="border-b border-default px-5 py-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-accent-text">Agent controls</p>
            <h1 className="mt-1 text-3xl font-semibold text-text-primary">
              Start a job search
            </h1>
          </div>
          {activeRun ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-state-warning/20 bg-state-warning-dim px-2.5 py-1 text-xs font-medium text-state-warning">
              <LoaderCircle
                className="h-4 w-4 animate-spin"
                aria-hidden="true"
              />
              {getRunStatusLabel(activeRun.status)}
            </span>
          ) : null}
        </div>
      </div>
      <div className="p-5">
        <div className="rounded-2xl border border-default bg-elevated p-5">
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-text-secondary">
                  Job title
                </span>
                <span className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={jobTitle}
                    disabled={controlsDisabled}
                    onChange={(event) => setJobTitle(event.target.value)}
                    placeholder="Frontend Engineer"
                    className="h-10 w-full rounded-xl border border-default bg-subtle px-9 text-sm text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-accent-border focus:ring-1 focus:ring-accent-border disabled:cursor-not-allowed disabled:opacity-70"
                  />
                </span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-text-secondary">
                  Location
                </span>
                <span className="relative">
                  <MapPin
                    className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={location}
                    disabled={controlsDisabled}
                    onChange={(event) => setLocation(event.target.value)}
                    placeholder={requiresLocation ? "Remote" : "Optional for careers pages"}
                    className="h-10 w-full rounded-xl border border-default bg-subtle px-9 text-sm text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-accent-border focus:ring-1 focus:ring-accent-border disabled:cursor-not-allowed disabled:opacity-70"
                  />
                </span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-text-secondary">
                  Source Platform
                </span>
                <select
                  value={platform}
                  disabled={controlsDisabled}
                  onChange={(event) => setPlatform(event.target.value)}
                  className="h-10 w-full rounded-xl border border-default bg-subtle px-3 text-sm text-text-primary outline-none transition-colors focus:border-accent-border focus:ring-1 focus:ring-accent-border disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <option value="linkedin">LinkedIn (Default)</option>
                  <option value="naukri">Naukri</option>
                  <option value="foundit">Foundit</option>
                  <option value="unstop">Unstop</option>
                  <option value="bayt">Gulf: Bayt</option>
                  <option value="gulftalent">Gulf: GulfTalent</option>
                  <option value="indeed_uae">Gulf: Indeed UAE</option>
                  <option value="naukri_gulf">Gulf: Naukri Gulf</option>
                  <option value="wellfound">Remote: Wellfound</option>
                  <option value="y_combinator">Remote: Y Combinator Jobs</option>
                  <optgroup label="Cybersecurity Careers">
                    <option value="paloalto">Palo Alto Networks Careers</option>
                    <option value="fortinet">Fortinet Careers</option>
                    <option value="crowdstrike">CrowdStrike Careers</option>
                    <option value="cisco">Cisco Careers</option>
                  </optgroup>
                  <optgroup label="Cloud Careers">
                    <option value="amazon">Amazon Jobs</option>
                    <option value="google">Google Careers</option>
                    <option value="microsoft">Microsoft Careers</option>
                  </optgroup>
                  <optgroup label="Consulting Careers">
                    <option value="accenture">Accenture Careers</option>
                    <option value="deloitte">Deloitte Careers</option>
                    <option value="pwc">PwC Careers</option>
                    <option value="kpmg">KPMG Careers</option>
                  </optgroup>
                  <option value="custom">Custom Career Page</option>
                </select>
              </label>
            </div>

            {platform === "custom" && (
              <label className="flex flex-col gap-1.5 animate-in fade-in slide-in-from-top-1 duration-200">
                <span className="text-sm font-medium text-text-secondary">
                  Custom Career Page URL
                </span>
                <input
                  type="url"
                  value={customUrl}
                  disabled={controlsDisabled}
                  onChange={(event) => setCustomUrl(event.target.value)}
                  placeholder="https://company.com/careers"
                  className="h-10 w-full rounded-xl border border-default bg-subtle px-3 text-sm text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-accent-border focus:ring-1 focus:ring-accent-border disabled:cursor-not-allowed disabled:opacity-70"
                />
              </label>
            )}

            <div className="flex flex-wrap items-center gap-2 justify-end">
              <button
                type="button"
                disabled={!canFind}
                onClick={handleFind}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-accent-primary px-4 text-sm font-medium text-bg-base transition-colors hover:bg-accent-hover hover:shadow-accent disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:bg-accent-primary disabled:hover:shadow-none"
              >
                {isFinding ? (
                  <LoaderCircle
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Search className="h-4 w-4" aria-hidden="true" />
                )}
                {isFinding ? "Finding..." : "Find jobs"}
              </button>

              {hasActiveRun ? (
                <button
                  type="button"
                  disabled={!canStop}
                  onClick={handleStop}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-state-error/25 bg-state-error-dim px-4 text-sm font-medium text-state-error transition-colors hover:bg-state-error/20 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:bg-state-error-dim"
                >
                  {isStopping ? (
                    <LoaderCircle
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Square className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isStopping ? "Stopping..." : "Stop"}
                </button>
              ) : null}
            </div>
          </div>

          {activeRun ? (
            <div className="mt-4 rounded-xl border border-state-warning/20 bg-state-warning-dim p-3">
              <p className="text-sm font-medium text-state-warning">
                A search for {activeRun.jobTitle || "jobs"} in{" "}
                {activeRun.location || "your selected location"} is active.
              </p>
            </div>
          ) : null}

          {successMessage ? (
            <div className="mt-4 rounded-xl border border-state-success/20 bg-state-success-dim p-3">
              <p className="text-sm font-medium text-state-success">
                {successMessage}
              </p>
            </div>
          ) : null}

          {error ? (
            <div className="mt-4 rounded-xl border border-state-error/20 bg-state-error-dim p-3">
              <p className="text-sm font-medium text-state-error">{error}</p>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
