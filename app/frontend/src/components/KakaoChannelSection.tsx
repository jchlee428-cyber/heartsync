import { useEffect, useRef, useState } from "react";
import { MessageCircle, Plus, ExternalLink, CheckCircle2 } from "lucide-react";
import {
  KAKAO_CHANNEL_CHAT_URL,
  KAKAO_CHANNEL_PUBLIC_ID,
  KAKAO_CHANNEL_SEARCH_ID,
  KAKAO_CHANNEL_URL,
  addKakaoChannel,
  mountKakaoAddChannelButton,
  openKakaoChannelChat,
} from "@/lib/kakaoShare";

export default function KakaoChannelSection() {
  const sdkButtonRef = useRef<HTMLDivElement | null>(null);
  const [sdkMounted, setSdkMounted] = useState(false);

  useEffect(() => {
    let active = true;
    if (sdkButtonRef.current) {
      mountKakaoAddChannelButton(
        sdkButtonRef.current,
        "large",
        KAKAO_CHANNEL_PUBLIC_ID
      ).then((ok) => {
        if (active) setSdkMounted(ok);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const handleAddChannel = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    void addKakaoChannel(KAKAO_CHANNEL_PUBLIC_ID);
  };

  const handleOpenChat = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    void openKakaoChannelChat(KAKAO_CHANNEL_PUBLIC_ID);
  };

  return (
    <section
      id="kakao-channel"
      aria-label="공식 카카오톡 채널 안내"
      className="px-4 sm:px-5 py-8 bg-gradient-to-b from-white to-amber-50/40"
    >
      <div className="max-w-lg mx-auto rounded-3xl bg-[#FEE500]/15 border border-[#FEE500]/80 p-5 sm:p-6 shadow-[0_8px_28px_rgba(254,229,0,0.16)]">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEE500] text-[#191919] text-[12px] font-extrabold tracking-[-0.01em] shadow-2xs">
              <MessageCircle className="w-3.5 h-3.5 fill-[#191919]" aria-hidden="true" />
              <span>공식 카카오톡 채널 · @{KAKAO_CHANNEL_SEARCH_ID}</span>
            </div>
            <h2 className="text-[18px] sm:text-[20px] font-extrabold text-gray-900 tracking-[-0.02em] leading-[1.35] pt-1">
              카카오톡 채널 추가하고
              <br />
              데일리 관계 코칭 · 1:1 상담 받기
            </h2>
            <p className="text-[13.5px] sm:text-[14px] text-gray-600 leading-[1.55]">
              진단 리포트 알림톡 수신, 커플 선물 티켓 안내 및 고객센터 1:1 채팅 문의를 카카오톡에서 바로 이용하실 수 있습니다.
            </p>
          </div>
        </div>

        {/* Official Kakao JS SDK createAddChannelButton container + Direct Action Buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {/* Official SDK-rendered button (#kakao-talk-channel-add-button) */}
          <div
            id="kakao-talk-channel-add-button"
            ref={sdkButtonRef}
            className={sdkMounted ? "inline-flex items-center" : "sr-only"}
          />

          {/* Custom high-visibility button wired to Kakao.Channel.addChannel + crawlable href */}
          <a
            href={KAKAO_CHANNEL_URL}
            onClick={handleAddChannel}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FEE500] hover:bg-[#FDD800] text-[#191919] text-[14px] font-extrabold shadow-xs transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            <span>카카오톡 채널 추가</span>
          </a>

          <a
            href={KAKAO_CHANNEL_CHAT_URL}
            onClick={handleOpenChat}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 text-[13.5px] font-bold shadow-2xs transition-all active:scale-[0.98]"
          >
            <MessageCircle className="w-4 h-4 text-amber-500" aria-hidden="true" />
            <span>1:1 채팅 문의</span>
          </a>
        </div>

        {/* Crawlable official channel profile URL & business verification badge */}
        <div className="mt-3.5 pt-3 border-t border-amber-200/60 flex flex-wrap items-center justify-between gap-2 text-[12px] text-gray-600">
          <span className="inline-flex items-center gap-1 font-medium text-gray-700">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" aria-hidden="true" />
            카카오 비즈니스 공식 인증 채널 (주식회사 레드뱅크)
          </span>
          <a
            href={KAKAO_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-gray-700 hover:text-gray-950 font-semibold underline underline-offset-4"
          >
            <span>pf.kakao.com/{KAKAO_CHANNEL_PUBLIC_ID}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
