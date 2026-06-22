import "server-only";

import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import OpenAI from "openai";
import type { ReactElement } from "react";
import { parseLLMJson } from "@/lib/utils";

export const BASE_RESUME_PATH_PREFIX = "resumes";
export const BASE_RESUME_FILE_NAME = "resume.pdf";

export type ResumeProfile = {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  targetRole: string;
  experienceLevel: string;
  yearsExperience: number;
  skills: string[];
  remotePreference: string;
  linkedinUrl: string;
  portfolioUrl: string;
  workExperience: string;
  projects: string;
  education: string;
  achievements: string;
};

type ResumeEntry = {
  title: string;
  organization: string;
  dates: string;
  bullets: string[];
};

type ResumeContent = {
  headline: string;
  summary: string;
  coreSkills: string[];
  experience: ResumeEntry[];
  projects: ResumeEntry[];
  education: string[];
};

export type TailoredResumeJob = {
  title: string;
  company: string;
  location: string;
  description: string;
  matchScore: number;
  matchReason: string;
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 35,
    paddingBottom: 35,
    paddingLeft: 45,
    paddingRight: 45,
    fontFamily: "Times-Roman",
    fontSize: 9.0,
    color: "#000000",
  },
  headerContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: "column",
    width: "60%",
  },
  nameFirst: {
    fontFamily: "Helvetica-Bold",
    fontSize: 24,
    color: "#000000",
    lineHeight: 1.0,
  },
  nameLast: {
    fontFamily: "Helvetica-Bold",
    fontSize: 24,
    color: "#000000",
    lineHeight: 1.0,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: "column",
    alignItems: "flex-end",
    width: "40%",
  },
  contactText: {
    fontSize: 8.5,
    color: "#000000",
    marginBottom: 2,
    fontFamily: "Helvetica",
  },
  contactLink: {
    fontSize: 8.5,
    color: "#0066cc",
    marginBottom: 2,
    fontFamily: "Helvetica",
    textDecoration: "underline",
  },
  thickLine: {
    borderBottomWidth: 1.5,
    borderBottomColor: "#000000",
    marginTop: 6,
    marginBottom: 10,
  },
  thinLine: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#333333",
    marginTop: 8,
    marginBottom: 8,
  },
  section: {
    marginBottom: 2,
  },
  sectionTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10.5,
    color: "#000000",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.75,
  },
  summaryText: {
    fontSize: 9.0,
    lineHeight: 1.35,
    color: "#000000",
  },
  entryRow: {
    flexDirection: "row",
    marginBottom: 4,
    alignItems: "flex-start",
  },
  bulletPoint: {
    width: 10,
    fontSize: 9.0,
    fontFamily: "Times-Roman",
    marginRight: 4,
  },
  entryParagraph: {
    flex: 1,
    fontSize: 9.0,
    lineHeight: 1.35,
    color: "#000000",
  },
  boldText: {
    fontFamily: "Times-Bold",
  },
  normalText: {
    fontFamily: "Times-Roman",
  },
});

function getBaseResumePath(userId: string): string {
  return `${BASE_RESUME_PATH_PREFIX}/${userId}/${BASE_RESUME_FILE_NAME}`;
}

function getTailoredResumePath(userId: string, jobId: string): string {
  return `${BASE_RESUME_PATH_PREFIX}/${userId}/${jobId}.pdf`;
}

function getOpenAIClient(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("Missing OPENAI_API_KEY.");
  }

  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
  });
}

function getStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item: unknown): item is string => typeof item === "string")
    .map((item: string) => item.trim())
    .filter(Boolean);
}

function isResumeEntry(value: unknown): value is ResumeEntry {
  if (value === null || typeof value !== "object") {
    return false;
  }

  return (
    "title" in value &&
    typeof value.title === "string" &&
    "organization" in value &&
    typeof value.organization === "string" &&
    "dates" in value &&
    typeof value.dates === "string" &&
    "bullets" in value &&
    getStringArray(value.bullets).length > 0
  );
}

function getResumeEntries(value: unknown): ResumeEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((entry: unknown): entry is ResumeEntry => isResumeEntry(entry))
    .map((entry: ResumeEntry) => ({
      title: entry.title.trim(),
      organization: entry.organization.trim(),
      dates: entry.dates.trim(),
      bullets: getStringArray(entry.bullets).slice(0, 4),
    }))
    .filter(
      (entry: ResumeEntry) =>
        entry.title.length > 0 && entry.bullets.length > 0,
    );
}

function isResumeContent(value: unknown): value is ResumeContent {
  if (value === null || typeof value !== "object") {
    return false;
  }

  if (
    !("headline" in value) ||
    !("summary" in value) ||
    !("coreSkills" in value) ||
    !("experience" in value) ||
    !("projects" in value) ||
    !("education" in value)
  ) {
    return false;
  }

  return (
    typeof value.headline === "string" &&
    typeof value.summary === "string" &&
    getStringArray(value.coreSkills).length > 0 &&
    (getResumeEntries(value.experience).length > 0 ||
      getResumeEntries(value.projects).length > 0)
  );
}

function normalizeResumeContent(value: ResumeContent): ResumeContent {
  return {
    headline: value.headline.trim(),
    summary: value.summary.trim(),
    coreSkills: getStringArray(value.coreSkills).slice(0, 18),
    experience: getResumeEntries(value.experience).slice(0, 3),
    projects: getResumeEntries(value.projects).slice(0, 4),
    education: getStringArray(value.education).slice(0, 4),
  };
}

function ResumeSection({
  title,
  children,
}: {
  title: string;
  children: ReactElement | ReactElement[];
}): ReactElement {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function ExperienceEntryBlock({ entry }: { entry: ResumeEntry }): ReactElement {
  const titleText = entry.title;
  const orgText = entry.organization;
  const datesText = entry.dates;
  const bulletsText = entry.bullets.join(" - ");

  return (
    <View style={styles.entryRow}>
      <Text style={styles.bulletPoint}>•</Text>
      <Text style={styles.entryParagraph}>
        <Text style={styles.boldText}>{titleText}</Text>
        {orgText ? <Text style={styles.boldText}> at {orgText}</Text> : null}
        {datesText ? <Text style={styles.normalText}> ({datesText})</Text> : null}
        <Text style={styles.normalText}> - {bulletsText}</Text>
      </Text>
    </View>
  );
}

function ProjectEntryBlock({ entry }: { entry: ResumeEntry }): ReactElement {
  const titleText = entry.title;
  const techText = entry.organization;
  const bulletsText = entry.bullets.join(" - ");

  return (
    <View style={styles.entryRow}>
      <Text style={styles.bulletPoint}>•</Text>
      <Text style={styles.entryParagraph}>
        <Text style={styles.boldText}>{titleText}</Text>
        {techText ? <Text style={styles.boldText}>: {techText}</Text> : null}
        <Text style={styles.normalText}> - {bulletsText}</Text>
      </Text>
    </View>
  );
}

function CertificationBullet({ text }: { text: string }): ReactElement {
  const parts = text.split(/ [–-] /);
  if (parts.length > 1) {
    return (
      <View style={styles.entryRow}>
        <Text style={styles.bulletPoint}>•</Text>
        <Text style={styles.entryParagraph}>
          <Text style={styles.boldText}>{parts[0]}</Text>
          <Text style={styles.normalText}> - {parts.slice(1).join(" - ")}</Text>
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.entryRow}>
      <Text style={styles.bulletPoint}>•</Text>
      <Text style={styles.entryParagraph}>
        <Text style={styles.normalText}>{text}</Text>
      </Text>
    </View>
  );
}

function ResumeDocument({
  profile,
  content,
}: {
  profile: ResumeProfile;
  content: ResumeContent;
}): ReactElement {
  const nameParts = profile.fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || "";
  const restName = nameParts.slice(1).join(" ") || "";

  const summaryWords = content.summary.split(/\s+/);
  const boldPrefix = summaryWords.slice(0, 2).join(" ");
  const restSummary = summaryWords.slice(2).join(" ");

  return (
    <Document>
      <Page size="LETTER" style={styles.page}>
        {/* Header */}
        <View style={styles.headerContainer}>
          <View style={styles.headerLeft}>
            <Text style={styles.nameFirst}>{firstName.toUpperCase()}</Text>
            <Text style={styles.nameLast}>{restName.toUpperCase()}</Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.contactText}>{profile.location}</Text>
            <Text style={styles.contactText}>{profile.phone}</Text>
            <Text style={styles.contactLink}>{profile.email}</Text>
            {profile.linkedinUrl ? (
              <Text style={styles.contactLink}>
                {profile.linkedinUrl.replace(/^https?:\/\//, "")}
              </Text>
            ) : null}
            {profile.portfolioUrl ? (
              <Text style={styles.contactLink}>
                {profile.portfolioUrl.replace(/^https?:\/\//, "")}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.thickLine} />

        {/* Summary */}
        <View style={styles.section}>
          <Text style={styles.summaryText}>
            <Text style={styles.boldText}>{boldPrefix} </Text>
            <Text style={styles.normalText}>{restSummary}</Text>
          </Text>
        </View>
        <View style={styles.thickLine} />

        {/* Experience */}
        {content.experience.length > 0 ? (
          <>
            <ResumeSection title="Experience">
              {content.experience.map((entry: ResumeEntry) => (
                <ExperienceEntryBlock
                  key={`${entry.title}-${entry.organization}`}
                  entry={entry}
                />
              ))}
            </ResumeSection>
            <View style={styles.thinLine} />
          </>
        ) : null}

        {/* Projects */}
        {content.projects.length > 0 ? (
          <>
            <ResumeSection title="Projects">
              {content.projects.map((entry: ResumeEntry) => (
                <ProjectEntryBlock
                  key={`${entry.title}-${entry.organization}`}
                  entry={entry}
                />
              ))}
            </ResumeSection>
            <View style={styles.thinLine} />
          </>
        ) : null}

        {/* Certifications */}
        {profile.achievements ? (
          <>
            <ResumeSection title="Certifications">
              {profile.achievements.split("\n").filter(Boolean).map((line: string) => (
                <CertificationBullet key={line} text={line} />
              ))}
            </ResumeSection>
            <View style={styles.thinLine} />
          </>
        ) : null}

        {/* Education */}
        {content.education.length > 0 ? (
          <>
            <ResumeSection title="Education">
              {content.education.map((item: string, index: number) => {
                // If it's a CGPA or bullet item
                if (item.toLowerCase().includes("cgpa") || item.startsWith("-") || item.startsWith("•")) {
                  return (
                    <View key={item} style={styles.entryRow}>
                      <Text style={styles.bulletPoint}>•</Text>
                      <Text style={styles.entryParagraph}>{item.replace(/^[-•]\s*/, "")}</Text>
                    </View>
                  );
                }

                // Make only the first item (degree) bold
                if (index === 0) {
                  return (
                    <View key={item} style={{ marginBottom: 2 }}>
                      <Text style={styles.boldText}>{item}</Text>
                    </View>
                  );
                }

                // Subsequent items (institution, dates) normal
                return (
                  <View key={item} style={{ marginBottom: 2 }}>
                    <Text style={styles.normalText}>{item}</Text>
                  </View>
                );
              })}
            </ResumeSection>
            <View style={styles.thinLine} />
          </>
        ) : null}

        {/* Skills */}
        {content.coreSkills.length > 0 ? (
          <>
            <ResumeSection title="Skills">
              {content.coreSkills.map((skillLine: string) => {
                const parts = skillLine.split(":");
                if (parts.length > 1) {
                  return (
                    <View key={skillLine} style={{ marginBottom: 4 }}>
                      <Text style={styles.entryParagraph}>
                        <Text style={styles.boldText}>{parts[0]}:</Text>
                        <Text style={styles.normalText}>{parts.slice(1).join(":")}</Text>
                      </Text>
                    </View>
                  );
                }
                return (
                  <View key={skillLine} style={{ marginBottom: 4 }}>
                    <Text style={styles.entryParagraph}>
                      <Text style={styles.normalText}>{skillLine}</Text>
                    </Text>
                  </View>
                );
              })}
            </ResumeSection>
            <View style={styles.thinLine} />
          </>
        ) : null}
      </Page>
    </Document>
  );
}

function getGenerationInput(profile: ResumeProfile): object {
  return {
    contact: {
      name: profile.fullName,
      email: profile.email,
      phone: profile.phone,
      location: profile.location,
      linkedinUrl: profile.linkedinUrl,
      portfolioUrl: profile.portfolioUrl,
    },
    target: {
      role: profile.targetRole,
      level: profile.experienceLevel,
      yearsExperience: profile.yearsExperience,
      remotePreference: profile.remotePreference,
    },
    skills: profile.skills,
    evidence: {
      workExperience: profile.workExperience,
      projects: profile.projects,
      education: profile.education,
      achievements: profile.achievements,
    },
  };
}

function getTailoringInput(
  profile: ResumeProfile,
  job: TailoredResumeJob,
): object {
  return {
    profile: getGenerationInput(profile),
    job: {
      title: job.title,
      company: job.company,
      location: job.location,
      description: job.description,
      matchScore: job.matchScore,
      matchReason: job.matchReason,
    },
  };
}

export function getBaseResumePathForUser(userId: string): string {
  return getBaseResumePath(userId);
}

export function getTailoredResumePathForJob(
  userId: string,
  jobId: string,
): string {
  return getTailoredResumePath(userId, jobId);
}

export function hasEnoughResumeEvidence(profile: ResumeProfile): boolean {
  return [
    profile.workExperience,
    profile.projects,
    profile.education,
    profile.achievements,
  ].join(" ").trim().length >= 160;
}

export async function generateResumeContent(
  profile: ResumeProfile,
): Promise<ResumeContent> {
  const openai = getOpenAIClient();
  const response = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL ?? "gpt-4o",
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content:
          "You are an expert technical resume writer. Return ONLY a valid JSON object with keys headline, summary, coreSkills, experience, projects, and education. Ensure all keys and string values are enclosed in double quotes. Do not include markdown code block formatting (like ```json), comments, or trailing commas. Output must be strictly valid JSON parseable by JSON.parse. Use only facts present in the provided evidence. Do not invent employers, dates, education, certifications, metrics, projects, or technologies. Rewrite weak phrasing into sharp resume bullets, but keep every claim grounded.",
      },
      {
        role: "user",
        content: JSON.stringify({
          task: "Create an application-quality one-page ATS resume from this saved profile evidence.",
          profile: getGenerationInput(profile),
          requirements: {
            headline: "Specific target-role headline, not generic.",
            summary: "Two concise sentences grounded in evidence.",
            coreSkills:
              "Array of categorized skill strings, where each string represents a category followed by a colon and the comma-separated skills in that category. For example: ['Programming: Java, Python, TypeScript, SQL, HTML, CSS', 'Frameworks & Tools: React Native, Expo, Next.js, Node.js']. Group all relevant skills into these categories.",
            experience:
              "Array of role entries with title, organization, dates, and 2-4 strong bullets. If organization or dates are absent, use empty strings, never invented values.",
            projects:
              "Array of project entries with title, organization as empty string unless provided, dates as empty string unless provided, and 2-4 bullets.",
            education:
              "Array of education/certification lines only when provided.",
          },
        }),
      },
    ],
  });

  const content = response.choices[0]?.message.content;

  if (typeof content !== "string" || !content.trim()) {
    throw new Error("OpenAI returned empty resume content.");
  }

  const parsed: unknown = parseLLMJson(content);

  if (!isResumeContent(parsed)) {
    throw new Error("OpenAI returned invalid resume content.");
  }

  return normalizeResumeContent(parsed);
}

export async function generateTailoredResumeContent(
  profile: ResumeProfile,
  job: TailoredResumeJob,
): Promise<ResumeContent> {
  const openai = getOpenAIClient();
  const response = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL ?? "gpt-4o",
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content:
          "You are an expert technical resume writer tailoring a resume for one specific job. Return ONLY a valid JSON object with keys headline, summary, coreSkills, experience, projects, and education. Ensure all keys and string values are enclosed in double quotes. Do not include markdown code block formatting (like ```json), comments, or trailing commas. Output must be strictly valid JSON parseable by JSON.parse. Use only facts present in the profile evidence. Do not invent employers, dates, education, certifications, metrics, projects, or technologies. Emphasize evidence that matches the job description and match reason.",
      },
      {
        role: "user",
        content: JSON.stringify({
          task: "Create a one-page ATS resume tailored to this specific job while staying fully grounded in the saved profile evidence.",
          input: getTailoringInput(profile, job),
          requirements: {
            headline:
              "Specific headline aligned to the target job title and company context.",
            summary:
              "Two concise sentences connecting grounded candidate evidence to the job's needs.",
            coreSkills:
              "Array of categorized skill strings, where each string represents a category followed by a colon and the comma-separated skills in that category. For example: ['Programming: Java, Python, TypeScript, SQL, HTML, CSS', 'Frameworks & Tools: React Native, Expo, Next.js, Node.js']. Group and prioritize skills relevant to the job.",
            experience:
              "Array of role entries with title, organization, dates, and 2-4 tailored bullets. If organization or dates are absent, use empty strings, never invented values.",
            projects:
              "Array of project entries with title, organization as empty string unless provided, dates as empty string unless provided, and 2-4 tailored bullets.",
            education:
              "Array of education/certification lines only when provided.",
          },
        }),
      },
    ],
  });

  const content = response.choices[0]?.message.content;

  if (typeof content !== "string" || !content.trim()) {
    throw new Error("OpenAI returned empty tailored resume content.");
  }

  const parsed: unknown = parseLLMJson(content);

  if (!isResumeContent(parsed)) {
    throw new Error("OpenAI returned invalid tailored resume content.");
  }

  return normalizeResumeContent(parsed);
}

export async function renderResumePdf(
  profile: ResumeProfile,
  content: ResumeContent,
): Promise<Buffer> {
  return renderToBuffer(<ResumeDocument profile={profile} content={content} />);
}
