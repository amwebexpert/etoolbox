// Placeholder: replace with the direct APK download URL once release builds are published. habit-hooks-disable non-essential-comment
export const ANDROID_APP_DOWNLOAD_URL = "https://github.com/lichens-innovation/offline-rag-app/releases/latest";

export const CONTROL_FRAME_LENGTH = 20;
export const MAX_RECONNECT_ATTEMPTS = 5;
export const RECONNECT_BASE_DELAY_MS = 1000;
export const RESYNC_THROTTLE_MS = 1000;
export const TRANSCRIPT_FILE_PREFIX = "dictaphone-transcript";

export const DictaphoneQueryKey = {
  all: ["dictaphone"] as const,
  qrcode: (url: string) => [...DictaphoneQueryKey.all, "qrcode", url] as const,
} as const;
