export interface Board {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  expires_at: string | null;
  is_active: number;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  if (res.status === 401) {
    window.location.href = `/auth/login?returnTo=${encodeURIComponent(window.location.pathname)}`;
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as Record<string, string>).error || `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export function listBoards(): Promise<Board[]> {
  return request<Board[]>("/api/admin/boards");
}

export function createBoard(name: string, columns?: string[]): Promise<Board> {
  return request<Board>("/api/admin/boards", {
    method: "POST",
    body: JSON.stringify({ name, columns }),
  });
}

export function deleteBoard(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/admin/boards/${id}`, {
    method: "DELETE",
  });
}

export function updateBoard(
  id: string,
  updates: { name?: string; is_active?: number }
): Promise<Board> {
  return request<Board>(`/api/admin/boards/${id}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}
