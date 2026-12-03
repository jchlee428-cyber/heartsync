import { toast } from "sonner";

declare global {
  interface Window {
    Kakao?: {
      init: (key: string) => void;
      isInitialized: () => boolean;
      Share?: {
        sendDefault: (options: Record<string, any>) => void;
      };
      Channel?: {
        addChannel: (options: { channelPublicId: string }) => void;
        chat: (options: { channelPublicId: string }) => void;
        createAddChannelButton: (options: {
          container: string | HTMLElement;
          channelPublicId: string;
          size?: "small" | "large";
          supportMultipleDensities?: boolean;
        }) => void;
        createChatButton?: (options: {
          container: string | HTMLElement;
          channelPublicId: string;
          title?: "consult" | "question";
          size?: "small" | "large";
          color?: "yellow" | "mono";
          shape?: "pc" | "mobile";
          supportMultipleDensities?: boolean;
        }) => void;
      };
    };
  }
}

const DEFAULT_SHARE_IMAGE =
  "https://www.heartsync.kr/og-image.png";
const DEFAULT_KAKAO_JS_KEY = "fc4dbfdec9c4cc8cc4bc5e305d19d514";
const KAKAO_SDK_URL = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js";

export const KAKAO_CHANNEL_PUBLIC_ID = "_VxgxkSn";
export const KAKAO_CHANNEL_SEARCH_ID = "레드뱅크";
export const KAKAO_CHANNEL_URL = `https://pf.kakao.com/${KAKAO_CHANNEL_PUBLIC_ID}`;
export const KAKAO_CHANNEL_HTTP_URL = `http://pf.kakao.com/${KAKAO_CHANNEL_PUBLIC_ID}`;
export const KAKAO_CHANNEL_CHAT_URL = `https://pf.kakao.com/${KAKAO_CHANNEL_PUBLIC_ID}/chat`;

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

function tryInitKakaoSync(): boolean {
  if (typeof window === "undefined" || !window.Kakao) return false;
  const jsKey = getKakaoJsKey();
  if (!jsKey) return false;
  try {
    if (!window.Kakao.isInitialized()) {
      window.Kakao.init(jsKey);
    }
    return window.Kakao.isInitialized() && Boolean(window.Kakao.Share);
  } catch (err) {
    console.warn("[KakaoShare] Sync init failed:", err);
    return false;
  }
}

async function ensureKakaoInitialized(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (tryInitKakaoSync()) return true;
  if (!window.Kakao) {
    await loadKakaoSdkScript();
  }
  return tryInitKakaoSync();
}

export function preloadKakaoSdk(): void {
  if (typeof window === "undefined") return;
  void ensureKakaoInitialized();
}

if (typeof window !== "undefined") {
  void ensureKakaoInitialized();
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
  const sendKakaoFeed = () => {
    window.Kakao!.Share!.sendDefault({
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
  };

  // 1a. Synchronous path when SDK is already loaded (preserves browser user-gesture activation on PC/Mobile)
  if (tryInitKakaoSync() && window.Kakao?.Share) {
    try {
      sendKakaoFeed();
      return;
    } catch (err) {
      console.warn("[KakaoShare] Sync sendDefault failed, retrying:", err);
    }
  }

  // 1b. Async load & init if SDK script was not yet loaded
  if ((await ensureKakaoInitialized()) && window.Kakao?.Share) {
    try {
      sendKakaoFeed();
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

/**
 * Official Kakao JS SDK v2 `Kakao.Channel.addChannel`
 * Ref: https://developers.kakao.com/docs/ko/kakaotalk-channel/js#add-channel
 */
export async function addKakaoChannel(
  channelPublicId: string = KAKAO_CHANNEL_PUBLIC_ID
): Promise<void> {
  if (tryInitKakaoSync() && window.Kakao?.Channel?.addChannel) {
    try {
      window.Kakao.Channel.addChannel({ channelPublicId });
      return;
    } catch (err) {
      console.warn("[KakaoChannel] Sync addChannel failed, retrying:", err);
    }
  }

  if ((await ensureKakaoInitialized()) && window.Kakao?.Channel?.addChannel) {
    try {
      window.Kakao.Channel.addChannel({ channelPublicId });
      return;
    } catch (err) {
      console.warn("[KakaoChannel] addChannel failed, using URL fallback:", err);
    }
  }

  window.open(
    `https://pf.kakao.com/${channelPublicId}/friend`,
    "_blank",
    "noopener,noreferrer"
  );
}

/**
 * Official Kakao JS SDK v2 `Kakao.Channel.chat`
 */
export async function openKakaoChannelChat(
  channelPublicId: string = KAKAO_CHANNEL_PUBLIC_ID
): Promise<void> {
  if (tryInitKakaoSync() && window.Kakao?.Channel?.chat) {
    try {
      window.Kakao.Channel.chat({ channelPublicId });
      return;
    } catch (err) {
      console.warn("[KakaoChannel] Sync chat failed, retrying:", err);
    }
  }

  if ((await ensureKakaoInitialized()) && window.Kakao?.Channel?.chat) {
    try {
      window.Kakao.Channel.chat({ channelPublicId });
      return;
    } catch (err) {
      console.warn("[KakaoChannel] chat failed, using URL fallback:", err);
    }
  }

  window.open(
    `https://pf.kakao.com/${channelPublicId}/chat`,
    "_blank",
    "noopener,noreferrer"
  );
}

/**
 * Official Kakao JS SDK v2 `Kakao.Channel.createAddChannelButton`
 * Ref: https://developers.kakao.com/docs/ko/kakaotalk-channel/js#add-channel
 */
export async function mountKakaoAddChannelButton(
  container: HTMLElement,
  size: "small" | "large" = "small",
  channelPublicId: string = KAKAO_CHANNEL_PUBLIC_ID
): Promise<boolean> {
  if (typeof window === "undefined" || !container) return false;
  const ready = await ensureKakaoInitialized();
  if (!ready || !window.Kakao?.Channel?.createAddChannelButton) {
    return false;
  }
  try {
    container.innerHTML = "";
    window.Kakao.Channel.createAddChannelButton({
      container,
      channelPublicId,
      size,
      supportMultipleDensities: true,
    });
    return true;
  } catch (err) {
    console.warn("[KakaoChannel] createAddChannelButton failed:", err);
    return false;
  }
}
