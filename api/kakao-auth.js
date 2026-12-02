const KAKAO_REST_API_KEY =
  process.env.KAKAO_REST_API_KEY || "1e8f2942e455a8d4a2fa44b3ff6102c6";
const KAKAO_CLIENT_SECRET = process.env.KAKAO_CLIENT_SECRET || "";

function isAllowedRedirectUri(uri) {
  const s = String(uri || "").trim();
  return (
    s === "https://www.heartsync.kr/auth/kakao/callback" ||
    s === "https://heartsync.kr/auth/kakao/callback" ||
    s.startsWith("http://localhost:")
  );
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  try {
    const body =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const code = String(body.code || "").trim();
    const redirectUri = String(
      body.redirectUri || "https://www.heartsync.kr/auth/kakao/callback"
    ).trim();

    if (!code) {
      return res.status(400).json({ error: "인증 코드(code)가 누락되었습니다." });
    }

    if (!isAllowedRedirectUri(redirectUri)) {
      return res
        .status(400)
        .json({ error: "허용되지 않은 Redirect URI입니다." });
    }

    const tokenParams = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: KAKAO_REST_API_KEY,
      redirect_uri: redirectUri,
      code,
    });
    if (KAKAO_CLIENT_SECRET) {
      tokenParams.set("client_secret", KAKAO_CLIENT_SECRET);
    }

    const tokenResp = await fetch("https://kauth.kakao.com/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      },
      body: tokenParams.toString(),
    });

    const tokenData = await tokenResp.json().catch(() => ({}));
    if (!tokenResp.ok || !tokenData.access_token) {
      return res.status(400).json({
        error:
          tokenData.error_description ||
          tokenData.error ||
          "카카오 토큰 발급에 실패했습니다.",
        code: tokenData.error_code || tokenData.error || "TOKEN_ERROR",
      });
    }

    const profileResp = await fetch("https://kapi.kakao.com/v2/user/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      },
    });

    const profileData = await profileResp.json().catch(() => ({}));
    if (!profileResp.ok || !profileData.id) {
      return res.status(400).json({
        error: "카카오 사용자 고유 정보를 조회하지 못했습니다.",
      });
    }

    const kakaoId = String(profileData.id).trim();
    const nickname = String(
      profileData?.kakao_account?.profile?.nickname ||
        profileData?.properties?.nickname ||
        "카카오 회원"
    ).trim();
    const rawKakaoEmail = String(profileData?.kakao_account?.email || "")
      .trim()
      .toLowerCase();

    // Always produce a 100% per-person unique identity tied to Kakao's numeric user ID
    const uniqueEmail =
      rawKakaoEmail || `kakao_${kakaoId}@kakao.heartsync.kr`;
    const uniqueId = `usr_kakao_${kakaoId}`;

    return res.status(200).json({
      success: true,
      kakaoId,
      user: {
        id: uniqueId,
        email: uniqueEmail,
        name: nickname,
        provider: "kakao",
        kakao_id: kakaoId,
        role: "user",
        last_login: new Date().toISOString(),
      },
    });
  } catch (err) {
    return res.status(500).json({
      error: String(err?.message || "카카오 로그인 처리 중 오류가 발생했습니다."),
    });
  }
}
