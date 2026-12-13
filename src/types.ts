// =============================================================================
// CatPhish extension — shared data types
// Shared file: Abiyag (email data read from the page), Elhadji (AI answer
// format), Jonathan (messages sent to the backend).
// =============================================================================

// Abiyag: what the extension reads from the open email.
export interface EmailLink {
  text: string;
  href: string;
}

export interface EmailData {
  senderName: string;
  senderEmail: string;
  replyTo: string | null;
  subject: string;
  bodyText: string;
  links: EmailLink[];
}

export type Verdict = "safe" | "suspicious" | "dangerous";

export interface FlaggedLink {
  href: string;
  verdict: Verdict;
  reason: string;
}

// Elhadji: the answer format Gemini must follow (see backend/src/analysis.ts).
export interface AiAnalysis {
  verdict: Verdict;
  score: number;
  explanation: string;
  /** English name of the email's main language, e.g. "Spanish" or "Chinese". */
  language?: string;
  flaggedLinks: FlaggedLink[];
}

export interface StoredAnalysis extends AiAnalysis {
  senderEmail: string;
  subject: string;
  analyzedAt: number;
}

// Jonathan: the message the page sends to the background script, and its reply.
export interface AnalyzeAiMessage {
  type: "ANALYZE_AI";
  email: EmailData;
}

export interface AnalyzeAiResponse {
  ok: boolean;
  result?: AiAnalysis;
  error?: string;
}
