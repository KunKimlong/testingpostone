export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8085").replace(/\/+$/, "");

export type Platform = "TIKTOK" | "FACEBOOK";
export type TargetStatus = "PENDING" | "UPLOADING" | "PROCESSING" | "PUBLISHED" | "FAILED";

export interface AppConfig {
  demoMode: boolean;
  tiktokConfigured: boolean;
  facebookConfigured: boolean;
  tiktokRedirectUri: string;
  facebookRedirectUri: string;
}

export interface Account {
  id: number;
  platform: Platform;
  displayName: string;
  avatarUrl: string | null;
  demo: boolean;
  connectedAt: string;
}

export interface CreatorInfo {
  nickname: string | null;
  privacyLevelOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxVideoPostDurationSec: number;
}

export interface TargetRequest {
  accountId: number;
  privacyLevel?: string;
  disableComment?: boolean;
  disableDuet?: boolean;
  disableStitch?: boolean;
}

export interface Target {
  id: number;
  platform: Platform;
  accountId: number | null;
  accountName: string;
  status: TargetStatus;
  progress: number;
  externalId: string | null;
  permalink: string | null;
  errorMessage: string | null;
  privacyLevel: string | null;
  updatedAt: string;
}

export interface Post {
  id: number;
  title: string | null;
  caption: string | null;
  originalFilename: string;
  fileSize: number;
  contentType: string;
  createdAt: string;
  targets: Target[];
}

export interface DayStat {
  date: string;
  tiktok: number;
  facebook: number;
}

export interface Stats {
  posts: number;
  published: number;
  failed: number;
  inProgress: number;
  accounts: number;
  daily: DayStat[];
}

export const BACKEND_DOWN = `Cannot reach the backend at ${API_URL}. Is the Spring Boot server running?`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API_URL + path, init);
  } catch {
    throw new Error(BACKEND_DOWN);
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.message) message = body.message;
    } catch {
      // keep the generic message
    }
    throw new Error(message);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const api = {
  config: () => request<AppConfig>("/api/config"),
  accounts: () => request<Account[]>("/api/accounts"),
  disconnect: (id: number) => request<void>(`/api/accounts/${id}`, { method: "DELETE" }),
  creatorInfo: (id: number) => request<CreatorInfo>(`/api/accounts/${id}/tiktok/creator-info`),
  posts: (limit = 100) => request<Post[]>(`/api/posts?limit=${limit}`),
  post: (id: number) => request<Post>(`/api/posts/${id}`),
  deletePost: (id: number) => request<void>(`/api/posts/${id}`, { method: "DELETE" }),
  retry: (postId: number, targetId: number) =>
    request<Post>(`/api/posts/${postId}/targets/${targetId}/retry`, { method: "POST" }),
  stats: () => request<Stats>("/api/stats"),
};

export const connectUrl = (platform: Platform) => `${API_URL}/api/oauth/${platform.toLowerCase()}/start`;
export const videoUrl = (postId: number) => `${API_URL}/api/posts/${postId}/video`;

export interface NewPost {
  file: File;
  title: string;
  caption: string;
  targets: TargetRequest[];
}

/** Uploads with XMLHttpRequest because fetch cannot report upload progress. */
export function createPost(input: NewPost, onProgress: (fraction: number) => void): Promise<Post> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", input.file);
    form.append("targets", new Blob([JSON.stringify(input.targets)], { type: "application/json" }));
    if (input.title.trim()) form.append("title", input.title.trim());
    if (input.caption.trim()) form.append("caption", input.caption.trim());

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/api/posts`);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr.response as Post);
      } else {
        reject(new Error(xhr.response?.message ?? `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error(BACKEND_DOWN));
    xhr.send(form);
  });
}

export const isActive = (status: TargetStatus) =>
  status === "PENDING" || status === "UPLOADING" || status === "PROCESSING";

export const platformName = (platform: Platform) => (platform === "TIKTOK" ? "TikTok" : "Facebook");
