export interface SendContactOptions {
  signal?: AbortSignal;
  recipient?: string;
  pageUrl?: string;
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

export function sendContactMessage(
  data: {
    name: string;
    email: string;
    message: string;
    _honey?: string;
  },
  options?: SendContactOptions
): Promise<{ success: boolean | string }>;
