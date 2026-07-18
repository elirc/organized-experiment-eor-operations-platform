/*
What this file does: Wraps fetch so hooks share one JSON request/response shape.
What calls it: React Query hooks in src/hooks/.
What it calls: The browser fetch API.
Junior gotcha: Copying fetch boilerplate into every hook makes error handling inconsistent.
*/

export async function requestJson<TResponse>(path: string, init?: RequestInit): Promise<TResponse> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error?.message ?? "Request failed");
  }

  return (await response.json()) as TResponse;
}
