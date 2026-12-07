export interface TyneClientConfig {
  apiKey?: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}

export class TyneApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = "TYNE_API_ERROR") {
    super(message);
    this.name = "TyneApiError";
    this.status = status;
    this.code = code;
  }
}

export function normalizeTyneApiBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl ?? "https://app.tyne.in").trim().replace(/\/+$/, "");
  if (!trimmed) {
    return "https://app.tyne.in/api";
  }
  return trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
}

export interface BoardTask {
  id: string;
  title: string;
  number: number | null;
  description: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  dependencies?: string[];
  progress?: number;
  estimate?: number | null;
  position: number | null;
  createdAt: string;
  userId: string | null;
  assigneeName?: string | null;
  assigneeId?: string | null;
  projectId: string;
  labels?: Array<{ id: string; name: string; color: string }>;
}

export interface BoardColumn {
  id: string;
  slug: string;
  name: string;
  icon: string | null;
  isFinal: boolean;
  position?: number;
  tasks: BoardTask[];
}

export interface BoardResponse {
  data: {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
    description: string | null;
    workspaceId: string;
    columns: BoardColumn[];
    archivedTasks: BoardTask[];
    plannedTasks: BoardTask[];
  };
  pagination: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    relatedPage: number;
    relatedPageSize: number;
    relatedTotalPages: number;
  };
}

export class TyneApiClient {
  readonly apiBaseUrl: string;
  private readonly apiKey: string | undefined;
  private readonly fetchImpl: typeof fetch;

  constructor(config: TyneClientConfig = {}) {
    this.apiBaseUrl = normalizeTyneApiBaseUrl(
      config.apiUrl ?? process.env.TYNE_API_URL,
    );
    const key = (config.apiKey ?? process.env.TYNE_API_KEY)?.trim();
    this.apiKey = key || undefined;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private requireApiKey(): string {
    if (!this.apiKey) {
      throw new TyneApiError(
        "Missing TYNE_API_KEY environment variable. Generate an API key in Tyne PM (Settings -> API Keys at https://app.tyne.in) and set TYNE_API_KEY in your MCP client configuration.",
        401,
        "MISSING_API_KEY",
      );
    }
    return this.apiKey;
  }

  async request<T = unknown>(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path: string,
    options: {
      query?: Record<string, string | number | boolean | undefined>;
      body?: unknown;
    } = {},
  ): Promise<T> {
    const token = this.requireApiKey();
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const url = new URL(`${this.apiBaseUrl}${normalizedPath}`);

    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined && value !== "") {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    };

    let serializedBody: string | undefined;
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      serializedBody = JSON.stringify(options.body);
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), {
        method,
        headers,
        body: serializedBody,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new TyneApiError(
        `Failed to connect to Tyne PM API at ${this.apiBaseUrl}: ${reason}. Check TYNE_API_URL and your network connection.`,
        503,
        "NETWORK_ERROR",
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const rawText = await response.text();
    let parsed: unknown = undefined;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }

    if (!response.ok) {
      const serverMessage = extractErrorMessage(parsed) || response.statusText;
      if (response.status === 401) {
        throw new TyneApiError(
          `Authentication failed (401 Unauthorized): ${serverMessage}. Verify that your TYNE_API_KEY is valid, enabled, and not expired in Tyne PM (Settings -> API Keys).`,
          401,
          "UNAUTHORIZED",
        );
      }
      if (response.status === 403) {
        throw new TyneApiError(
          `Permission denied (403 Forbidden): ${serverMessage}. Ensure your TYNE_API_KEY has the required workspace/project scopes and that you have access to this resource.`,
          403,
          "FORBIDDEN",
        );
      }
      if (response.status === 429) {
        const retryAfter = response.headers.get("Retry-After");
        const hint = retryAfter
          ? ` Retry after ${retryAfter} seconds.`
          : " Slow down requests and retry shortly.";
        throw new TyneApiError(
          `Rate limit exceeded (429): ${serverMessage}.${hint}`,
          429,
          "RATE_LIMITED",
        );
      }
      throw new TyneApiError(
        `Tyne PM API request failed (${response.status} ${method} ${normalizedPath}): ${serverMessage}`,
        response.status,
        "API_ERROR",
      );
    }

    return parsed as T;
  }

  async getAllProjectBoardTasks(
    projectId: string,
    filters: {
      status?: string;
      priority?: string;
      assigneeId?: string;
      dueBefore?: string;
      dueAfter?: string;
      sortBy?: string;
      sortOrder?: string;
    } = {},
  ): Promise<{
    project: BoardResponse["data"];
    tasks: BoardTask[];
  }> {
    const firstPage = await this.request<BoardResponse>(
      "GET",
      `/task/tasks/${encodeURIComponent(projectId)}`,
      {
        query: {
          ...filters,
          page: 1,
          limit: 100,
        },
      },
    );

    const seen = new Map<string, BoardTask>();
    const collectBoardTasks = (board: BoardResponse["data"]) => {
      for (const col of board.columns ?? []) {
        for (const task of col.tasks ?? []) {
          seen.set(task.id, task);
        }
      }
      for (const task of board.plannedTasks ?? []) {
        seen.set(task.id, task);
      }
      for (const task of board.archivedTasks ?? []) {
        seen.set(task.id, task);
      }
    };

    collectBoardTasks(firstPage.data);

    const totalPages = Math.min(firstPage.pagination?.totalPages ?? 1, 20);
    for (let page = 2; page <= totalPages; page += 1) {
      const nextPage = await this.request<BoardResponse>(
        "GET",
        `/task/tasks/${encodeURIComponent(projectId)}`,
        {
          query: {
            ...filters,
            page,
            limit: 100,
          },
        },
      );
      collectBoardTasks(nextPage.data);
    }

    return {
      project: firstPage.data,
      tasks: Array.from(seen.values()),
    };
  }
}

function extractErrorMessage(payload: unknown): string {
  if (!payload) return "";
  if (typeof payload === "string") return payload.slice(0, 300);
  if (typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (typeof record.message === "string") return record.message;
    if (typeof record.error === "string") return record.error;
    if (
      record.error &&
      typeof record.error === "object" &&
      typeof (record.error as Record<string, unknown>).message === "string"
    ) {
      return (record.error as Record<string, unknown>).message as string;
    }
  }
  return "";
}
