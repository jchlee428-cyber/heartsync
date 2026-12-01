import { toast } from "sonner";

declare global {
  interface Window {
    Kakao?: {
      init: (key: string) => void;
      isInitialized: () => boolean;
      Share?: {
        sendDefault: (options: Record<string, any>) => void;
      };
    };
  }
}

const DEFAULT_SHARE_IMAGE =
  "https://www.heartsync.kr/icons/icon-512x512.png";
const DEFAULT_KAKAO_JS_KEY = "fc4dbfdec9c4cc8cc4bc5e305d19d514";
const KAKAO_SDK_URL = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js";

function getKakaoJsKey(): string {
  return String(
    (import.meta as any).env?.VITE_KAKAO_JS_KEY ||
      (window as any).__HEARTSYNC_KAKAO_JS_KEY__ ||
      DEFAULT_KAKAO_JS_KEY
  ).trim();
}

function loadKakaoSdkScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.Kakao) return Promise.resolve();

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${KAKAO_SDK_URL}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => resolve(), { once: true });
      setTimeout(() => resolve(), 1500);
      return;
    }

    const script = document.createElement("script");
    script.src = KAKAO_SDK_URL;
    script.crossOrigin = "anonymous";
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
}

async function ensureKakaoInitialized(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!window.Kakao) {
    await loadKakaoSdkScript();
  }
  if (!window.Kakao) return false;

  const jsKey = getKakaoJsKey();
  if (!jsKey) return false;

  try {
    if (!window.Kakao.isInitialized()) {
      window.Kakao.init(jsKey);
    }
    return window.Kakao.isInitialized() && Boolean(window.Kakao.Share);
  } catch (err) {
    console.warn("[KakaoShare] Failed to initialize Kakao SDK:", err);
    return false;
  }
}

export interface KakaoSharePayload {
  title: string;
  description: string;
  url: string;
  buttonTitle?: string;
  imageUrl?: string;
}

/**
 * Shares directly to KakaoTalk:
 * 1. If Kakao JS SDK + `VITE_KAKAO_JS_KEY` is configured -> opens official KakaoTalk friend/chatroom picker immediately on both PC & Mobile (`Kakao.Share.sendDefault`).
 * 2. On Mobile browsers without JS key -> opens native mobile share sheet (`navigator.share`) where KakaoTalk can be tapped directly.
 * 3. On Desktop without JS key -> copies message + URL to clipboard and triggers `kakaotalk://` desktop app launch without opening the discontinued KakaoStory page.
 */
export async function shareViaKakaoTalk({
  title,
  description,
  url,
  buttonTitle = "자세히 보기",
  imageUrl = DEFAULT_SHARE_IMAGE,
}: KakaoSharePayload): Promise<void> {
  // 1. Official KakaoTalk Share SDK (works directly on PC & Mobile)
  if ((await ensureKakaoInitialized()) && window.Kakao?.Share) {
    try {
      window.Kakao.Share.sendDefault({
        objectType: "feed",
        content: {
          title,
          description,
          imageUrl,
          link: {
            mobileWebUrl: url,
            webUrl: url,
          },
        },
        buttons: [
          {
            title: buttonTitle,
            link: {
              mobileWebUrl: url,
              webUrl: url,
            },
          },
        ],
      });
      return;
    } catch (err) {
      console.warn("[KakaoShare] sendDefault failed, using fallback:", err);
    }
  }

  const fullText = `${title}\n\n${description}\n\n${url}`;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");

  // 2. Mobile OS native share sheet -> select KakaoTalk directly
  if (isMobile && typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title,
        text: `${title}\n${description}`,
        url,
      });
      return;
    } catch (err: any) {
      if (err?.name === "AbortError") return;
    }
  }

  // 3. Desktop / fallback: copy message + URL and open installed KakaoTalk PC app
  try {
    await navigator.clipboard.writeText(fullText);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = fullText;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    document.body.removeChild(textarea);
  }

  try {
    // Launch KakaoTalk PC app if installed on Windows/macOS
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.src = "kakaotalk://";
    document.body.appendChild(iframe);
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  } catch {
    // Ignore protocol error if KakaoTalk PC is not installed
  }

  toast.success("공유 내용과 링크가 복사되었습니다! 💬", {
    description: "카카오톡 대화방에 붙여넣기(Ctrl+V) 하시면 바로 전송됩니다.",
  });
}
