const DELETED_DIAG_IDS_KEY = "heartsync_deleted_diagnosis_ids";
const DEVICE_UID_KEY = "heartsync_device_uid";
const LAST_PROVIDER_KEY = "heartsync_last_login_provider";
const LAST_LOGIN_HINT_KEY = "heartsync_last_login_hint";
const CUSTOM_PROFILE_NAME_KEY = "heartsync_profile_name";
const CUSTOM_PROFILE_OWNER_KEY = "heartsync_profile_name_owner";
const KAKAO_REST_CLIENT_ID = "1e8f2942e455a8d4a2fa44b3ff6102c6";

export function applyCustomProfileName(userObj: any): any {
  if (!userObj || typeof window === "undefined") return userObj;
  try {
    const userKey = String(userObj.email || userObj.id || "")
      .trim()
      .toLowerCase();
    const savedOwner = String(
      localStorage.getItem(CUSTOM_PROFILE_OWNER_KEY) || ""
    )
      .trim()
      .toLowerCase();
    const savedName = String(
      localStorage.getItem(CUSTOM_PROFILE_NAME_KEY) || ""
    ).trim();
    if (userKey && savedName && savedOwner === userKey) {
      return { ...userObj, name: savedName };
    }
  } catch {
    // ignore
  }
  return userObj;
}

export async function updateUserProfileName(
  newName: string
): Promise<{ ok: boolean; name?: string; message?: string }> {
  const trimmed = String(newName || "").trim().slice(0, 24);
  if (!trimmed) {
    return { ok: false, message: "표시할 이름 또는 애칭을 입력해주세요." };
  }
  const userKey = getCurrentUserKey();
  if (!userKey) {
    return { ok: false, message: "로그인 후 변경할 수 있습니다." };
  }

  try {
    localStorage.setItem(CUSTOM_PROFILE_NAME_KEY, trimmed);
    localStorage.setItem(CUSTOM_PROFILE_OWNER_KEY, userKey);
    const rawUser = localStorage.getItem("user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      localStorage.setItem(
        "user",
        JSON.stringify({ ...parsed, name: trimmed })
      );
    }

    await fetch("/api/user-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_profile_name",
        userKey,
        profileName: trimmed,
      }),
    }).catch(() => {});

    window.dispatchEvent(new Event("heartsync-auth-changed"));
    return { ok: true, name: trimmed };
  } catch {
    return { ok: false, message: "애칭 저장 중 오류가 발생했습니다." };
  }
}

export type SocialLoginProvider = "kakao" | "naver" | "google";

export function saveLastLoginProvider(
  provider: SocialLoginProvider,
  hint?: string
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LAST_PROVIDER_KEY, provider);
    if (hint) {
      localStorage.setItem(LAST_LOGIN_HINT_KEY, hint);
    } else {
      localStorage.removeItem(LAST_LOGIN_HINT_KEY);
    }
  } catch {
    // ignore
  }
}

export function getLastLoginProvider(): {
  provider: SocialLoginProvider | null;
  hint: string | null;
} {
  if (typeof window === "undefined") return { provider: null, hint: null };
  try {
    const raw = localStorage.getItem(LAST_PROVIDER_KEY);
    if (raw === "kakao" || raw === "naver" || raw === "google") {
      return {
        provider: raw,
        hint: localStorage.getItem(LAST_LOGIN_HINT_KEY),
      };
    }
  } catch {
    // ignore
  }
  return { provider: null, hint: null };
}

const LEGACY_SHARED_IDENTITIES = new Set([
  "anonymous_default",
  "kakao_member@heartsync.kr",
  "naver_member@heartsync.kr",
  "google_member@heartsync.kr",
  "usr_kakao_sync",
  "usr_naver_sync",
  "usr_google_sync",
  "demo@heartsync.co.kr",
  "jimin@heartsync.co.kr",
  "minjun@heartsync.co.kr",
]);

export function isLegacySharedIdentity(val?: string | null): boolean {
  const cleaned = String(val || "").trim().toLowerCase();
  return Boolean(cleaned && LEGACY_SHARED_IDENTITIES.has(cleaned));
}

function getOrCreateDeviceUid(): string {
  if (typeof window === "undefined") return "srv_fallback";
  try {
    let uid = localStorage.getItem(DEVICE_UID_KEY);
    if (!uid) {
      uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_UID_KEY, uid);
    }
    return uid;
  } catch {
    return `${Date.now().toString(36)}`;
  }
}

/**
 * Purges any pre-fix shared social session (`kakao_member@heartsync.kr`, etc.)
 * and its poisoned deletedDiagnosisIds so two devices never share a bucket.
 */
export function purgeLegacySharedSessionIfNeeded(): boolean {
  if (typeof window === "undefined") return false;
  try {
    let hasLegacySession = false;
    const rawUser = localStorage.getItem("user");
    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser);
        if (
          isLegacySharedIdentity(parsed?.email) ||
          isLegacySharedIdentity(parsed?.id)
        ) {
          hasLegacySession = true;
        }
      } catch {
        // ignore
      }
    }

    const diagOwner = localStorage.getItem("heartsync_diagnoses_owner");
    const ordOwner = localStorage.getItem("heartsync_orders_owner");
    if (isLegacySharedIdentity(diagOwner) || isLegacySharedIdentity(ordOwner)) {
      hasLegacySession = true;
    }

    if (!hasLegacySession) return false;

    clearLocalDiagnosisCache();
    localStorage.removeItem(DELETED_DIAG_IDS_KEY);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("heartsync_user");
    localStorage.removeItem("isLoggedIn");
    localStorage.removeItem("auth_token");
    localStorage.removeItem("access_token");
    localStorage.removeItem("heartsync_orders");
    localStorage.removeItem("heartsync_orders_owner");
    localStorage.removeItem("heartsync_active_plan");
    localStorage.removeItem("heartsync_active_test_plan");
    localStorage.removeItem("heartsync_test_paid");
    return true;
  } catch {
    return false;
  }
}

export function startKakaoOAuthLogin(returnTo?: string): void {
  if (typeof window === "undefined") return;
  const targetPath =
    returnTo && returnTo.startsWith("/")
      ? returnTo
      : `${window.location.pathname}${window.location.search}` || "/my";
  try {
    localStorage.setItem("heartsync_oauth_redirect", targetPath);
  } catch {
    // ignore
  }
  const redirectUri = `${window.location.origin}/auth/kakao/callback`;
  const authUrl = `https://kauth.kakao.com/oauth/authorize?client_id=${encodeURIComponent(
    KAKAO_REST_CLIENT_ID
  )}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&response_type=code&state=${encodeURIComponent(targetPath)}`;
  window.location.href = authUrl;
}

function simpleHash(str: string): string {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 33) ^ str.charCodeAt(i);
  }
  return Math.abs(hash >>> 0).toString(16);
}

/**
 * Generates an isolated per-user identity so two different people NEVER share a bucket.
 */
export function getDeterministicUserIdentity(
  provider: string,
  extraEmail?: string,
  extraName?: string,
  isAdmin?: boolean
): { id: string; email: string; name: string; role: string } {
  const providerNames: Record<string, string> = {
    kakao: "카카오",
    naver: "네이버",
    google: "Google",
    email: "이메일",
  };

  const normalizedProvider = (provider || "kakao").trim().toLowerCase();
  const rawEmail = (extraEmail || "").trim().toLowerCase();
  const safeEmail = isLegacySharedIdentity(rawEmail) ? "" : rawEmail;
  const deviceUid = getOrCreateDeviceUid();

  const resolvedEmail =
    safeEmail ||
    (isAdmin
      ? "admin@heartsync.kr"
      : `${normalizedProvider}_dev_${deviceUid}@device.heartsync.kr`);

  const resolvedName =
    (extraName || "").trim() ||
    (isAdmin
      ? "HeartSync 총괄 관리자"
      : `${providerNames[normalizedProvider] || ""} 회원`.trim());

  const resolvedId = isAdmin
    ? "admin_heartsync_root"
    : safeEmail
      ? `usr_${normalizedProvider}_${simpleHash(resolvedEmail)}`
      : `usr_${normalizedProvider}_dev_${deviceUid}`;

  return {
    id: resolvedId,
    email: resolvedEmail,
    name: resolvedName,
    role:
      isAdmin ||
      resolvedEmail === "admin@heartsync.kr" ||
      resolvedEmail === "admin@heartsync.co.kr"
        ? "admin"
        : "user",
  };
}

export function getCurrentUserKey(): string | null {
  if (typeof window === "undefined") return null;
  purgeLegacySharedSessionIfNeeded();
  try {
    const rawUser = localStorage.getItem("user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.email && !isLegacySharedIdentity(parsed.email)) {
        return String(parsed.email).trim().toLowerCase();
      }
      if (parsed?.id && !isLegacySharedIdentity(parsed.id)) {
        return String(parsed.id).trim().toLowerCase();
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function getDeletedDiagnosisIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_DIAG_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveDeletedDiagnosisIds(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DELETED_DIAG_IDS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore
  }
}

export function gatherLocalUserData(): {
  diagnoses: any[];
  orders: any[];
  activePlan: any | null;
  deletedDiagnosisIds: string[];
} {
  if (typeof window === "undefined") {
    return {
      diagnoses: [],
      orders: [],
      activePlan: null,
      deletedDiagnosisIds: [],
    };
  }

  const deletedSet = getDeletedDiagnosisIds();
  const diagMap = new Map<string, any>();

  try {
    const listStr = localStorage.getItem("heartsync_local_diagnoses") || "[]";
    const list = JSON.parse(listStr);
    if (Array.isArray(list)) {
      for (const d of list) {
        if (d && d.id && !deletedSet.has(String(d.id))) {
          diagMap.set(String(d.id), d);
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    const lastStr = localStorage.getItem("heartsync_last_diagnosis");
    if (lastStr) {
      const lastDiag = JSON.parse(lastStr);
      if (lastDiag && lastDiag.id && !deletedSet.has(String(lastDiag.id))) {
        const prev = diagMap.get(String(lastDiag.id));
        diagMap.set(String(lastDiag.id), {
          ...prev,
          ...lastDiag,
          ai_report: lastDiag.ai_report || prev?.ai_report || "",
        });
      }
    }
  } catch {
    // ignore
  }

  // Also check any heartsync_diagnosis_<id> keys in localStorage for updated ai_report
  for (const [idStr, item] of diagMap.entries()) {
    try {
      const individualRaw = localStorage.getItem(`heartsync_diagnosis_${idStr}`);
      if (individualRaw) {
        const parsed = JSON.parse(individualRaw);
        if (parsed && parsed.ai_report && !item.ai_report) {
          diagMap.set(idStr, { ...item, ai_report: parsed.ai_report });
        }
      }
    } catch {
      // ignore
    }
  }

  let orders: any[] = [];
  try {
    const ordStr = localStorage.getItem("heartsync_orders") || "[]";
    const parsed = JSON.parse(ordStr);
    if (Array.isArray(parsed)) {
      orders = parsed;
    }
  } catch {
    // ignore
  }

  let activePlan: any | null = null;
  try {
    const planStr = localStorage.getItem("heartsync_active_plan");
    if (planStr) {
      activePlan = JSON.parse(planStr);
    }
  } catch {
    // ignore
  }

  return {
    diagnoses: Array.from(diagMap.values()),
    orders,
    activePlan,
    deletedDiagnosisIds: Array.from(deletedSet),
  };
}

/**
 * Bidirectional sync of diagnoses (with AI reports), orders, and active plan
 * between this device's localStorage and `/api/user-sync`.
 */
export async function syncUserDataWithCloud(
  explicitUserKey?: string
): Promise<{
  diagnoses: any[];
  orders: any[];
  activePlan: any | null;
}> {
  purgeLegacySharedSessionIfNeeded();
  const local = gatherLocalUserData();
  const userKey = explicitUserKey || getCurrentUserKey();
  const normalizedKey = String(userKey || "")
    .trim()
    .toLowerCase();
  if (!normalizedKey || isLegacySharedIdentity(normalizedKey)) {
    return {
      diagnoses: local.diagnoses,
      orders: [],
      activePlan: null,
    };
  }

  let localDiagnosesForUser = local.diagnoses;
  let localOrdersForUser = local.orders;
  let localPlanForUser = local.activePlan;
  if (typeof window !== "undefined") {
    const diagOwner = String(
      localStorage.getItem("heartsync_diagnoses_owner") || ""
    )
      .trim()
      .toLowerCase();
    if (
      isLegacySharedIdentity(diagOwner) ||
      (diagOwner && diagOwner !== "guest" && diagOwner !== normalizedKey)
    ) {
      localDiagnosesForUser = [];
    }

    const owner = String(localStorage.getItem("heartsync_orders_owner") || "")
      .trim()
      .toLowerCase();
    if (!owner || isLegacySharedIdentity(owner) || owner !== normalizedKey) {
      localOrdersForUser = [];
      localPlanForUser = null;
    }
  }

  let userId = "";
  let userName = "";
  let buyerPhone = "";
  let customProfileName: string | undefined = undefined;
  if (typeof window !== "undefined") {
    try {
      const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
      if (parsedUser?.id) userId = String(parsedUser.id);
      if (parsedUser?.name) userName = String(parsedUser.name);
      buyerPhone = String(localStorage.getItem("heartsync_alimtalk_phone") || "");
      const pOwner = String(
        localStorage.getItem(CUSTOM_PROFILE_OWNER_KEY) || ""
      )
        .trim()
        .toLowerCase();
      const pName = String(
        localStorage.getItem(CUSTOM_PROFILE_NAME_KEY) || ""
      ).trim();
      if (pName && pOwner === normalizedKey) {
        customProfileName = pName;
      }
    } catch {
      // ignore
    }
  }

  try {
    const claimedGiftTicketId =
      typeof window !== "undefined"
        ? localStorage.getItem("heartsync_claimed_gift_ticket") || undefined
        : undefined;

    const res = await fetch("/api/user-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userKey: normalizedKey,
        userId,
        userName,
        profileName: customProfileName,
        buyerPhone,
        diagnoses: localDiagnosesForUser,
        orders: localOrdersForUser,
        activePlan: localPlanForUser,
        claimedGiftTicketId,
        deletedDiagnosisIds: local.deletedDiagnosisIds,
      }),
    });

    if (!res.ok) {
      return {
        diagnoses: local.diagnoses,
        orders: localOrdersForUser,
        activePlan: localPlanForUser,
      };
    }

    const data = await res.json();
    const serverDeleted: string[] = Array.isArray(data.deletedDiagnosisIds)
      ? data.deletedDiagnosisIds.map(String)
      : local.deletedDiagnosisIds;
    const deletedSet = new Set(serverDeleted);

    if (Array.isArray(data.restoredDiagnosisIds)) {
      for (const rId of data.restoredDiagnosisIds) {
        deletedSet.delete(String(rId));
      }
    }
    saveDeletedDiagnosisIds(deletedSet);

    const syncedDiagnoses: any[] = Array.isArray(data.diagnoses)
      ? data.diagnoses.filter((d: any) => d && d.id && !deletedSet.has(String(d.id)))
      : local.diagnoses;

    const syncedOrders: any[] = Array.isArray(data.orders)
      ? data.orders
      : localOrdersForUser;

    const syncedPlan =
      "activePlan" in data ? data.activePlan : localPlanForUser || null;

    // Persist synced data back into localStorage so PC and Mobile match 100%
    try {
      if (data.profileName && String(data.profileName).trim()) {
        const syncedPName = String(data.profileName).trim();
        localStorage.setItem(CUSTOM_PROFILE_NAME_KEY, syncedPName);
        localStorage.setItem(CUSTOM_PROFILE_OWNER_KEY, normalizedKey);
        const rawUser = localStorage.getItem("user");
        if (rawUser) {
          const parsedU = JSON.parse(rawUser);
          localStorage.setItem(
            "user",
            JSON.stringify({ ...parsedU, name: syncedPName })
          );
        }
      }

      localStorage.setItem("heartsync_orders_owner", normalizedKey);
      localStorage.setItem("heartsync_diagnoses_owner", normalizedKey);
      localStorage.setItem(
        "heartsync_local_diagnoses",
        JSON.stringify(syncedDiagnoses)
      );
      if (syncedDiagnoses.length > 0) {
        localStorage.setItem(
          "heartsync_last_diagnosis",
          JSON.stringify(syncedDiagnoses[0])
        );
        for (const d of syncedDiagnoses) {
          if (d && d.id) {
            localStorage.setItem(
              `heartsync_diagnosis_${d.id}`,
              JSON.stringify(d)
            );
          }
        }
      } else {
        localStorage.removeItem("heartsync_last_diagnosis");
      }

      for (const delId of deletedSet) {
        localStorage.removeItem(`heartsync_diagnosis_${delId}`);
      }

      if (Array.isArray(data.orders)) {
        localStorage.setItem("heartsync_orders", JSON.stringify(syncedOrders));
      } else if (syncedOrders.length > 0) {
        localStorage.setItem("heartsync_orders", JSON.stringify(syncedOrders));
      }

      if (data.claimedGiftTicketId) {
        localStorage.setItem(
          "heartsync_claimed_gift_ticket",
          String(data.claimedGiftTicketId)
        );
      }

      if (syncedPlan) {
        localStorage.setItem(
          "heartsync_active_plan",
          JSON.stringify(syncedPlan)
        );
        if (syncedPlan.is_active && syncedPlan.plan_type !== "free") {
          localStorage.setItem(
            "heartsync_active_test_plan",
            syncedPlan.plan_type
          );
          localStorage.setItem("heartsync_test_paid", "true");
        }
      } else if ("activePlan" in data && data.activePlan === null) {
        localStorage.removeItem("heartsync_active_plan");
        localStorage.removeItem("heartsync_active_test_plan");
        localStorage.removeItem("heartsync_test_paid");
      }
    } catch {
      // ignore storage quota errors
    }

    return {
      diagnoses: syncedDiagnoses,
      orders: syncedOrders,
      activePlan: syncedPlan,
    };
  } catch {
    return {
      diagnoses: local.diagnoses,
      orders: localOrdersForUser,
      activePlan: localPlanForUser,
    };
  }
}

export function clearLocalDiagnosisCache(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("heartsync_local_diagnoses");
    localStorage.removeItem("heartsync_last_diagnosis");
    localStorage.removeItem("heartsync_diagnoses_owner");
    localStorage.removeItem("heartsync_draft_diagnosis");
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("heartsync_diagnosis_")) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}

/**
 * Backs up the logged-in user's data to cloud before clearing all local auth, diagnosis & payment caches on logout.
 */
export async function clearUserSessionOnLogout(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    if (!localStorage.getItem(LAST_PROVIDER_KEY)) {
      const parsed = JSON.parse(localStorage.getItem("user") || "{}");
      const emailStr = String(parsed?.email || "").toLowerCase();
      const idStr = String(parsed?.id || "").toLowerCase();
      if (parsed?.provider === "kakao" || idStr.includes("kakao") || emailStr.includes("kakao")) {
        saveLastLoginProvider("kakao", parsed?.name || undefined);
      } else if (parsed?.provider === "naver" || idStr.includes("naver") || emailStr.endsWith("@naver.com")) {
        saveLastLoginProvider("naver", emailStr || undefined);
      } else if (parsed?.provider === "google" || idStr.includes("google") || emailStr.endsWith("@gmail.com")) {
        saveLastLoginProvider("google", emailStr || undefined);
      }
    }
  } catch {
    // ignore
  }

  const currentKey = getCurrentUserKey();
  if (currentKey) {
    try {
      await syncUserDataWithCloud(currentKey);
    } catch {
      // ignore offline backup failure
    }
  }

  clearLocalDiagnosisCache();
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("heartsync_user");
  localStorage.removeItem("isLoggedIn");
  localStorage.removeItem("auth_token");
  localStorage.removeItem("access_token");
  localStorage.removeItem("heartsync_orders");
  localStorage.removeItem("heartsync_orders_owner");
  localStorage.removeItem("heartsync_active_plan");
  localStorage.removeItem("heartsync_active_test_plan");
  localStorage.removeItem("heartsync_test_paid");
  localStorage.removeItem("heartsync_claimed_gift_ticket");
  localStorage.removeItem(CUSTOM_PROFILE_NAME_KEY);
  localStorage.removeItem(CUSTOM_PROFILE_OWNER_KEY);
  localStorage.setItem("isLougOutManual", "true");
  window.dispatchEvent(new Event("heartsync-auth-changed"));
}

/**
 * Permanently deletes the current user's cloud-stored diagnoses & AI reports
 * and wipes all local session, diagnosis, draft, and plan caches upon withdrawal.
 */
export async function deleteUserAccountPermanently(): Promise<void> {
  if (typeof window === "undefined") return;
  const currentKey = getCurrentUserKey();

  if (currentKey) {
    try {
      await fetch("/api/user-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_account",
          userKey: currentKey,
        }),
      });
    } catch {
      // ignore network failure during local wipe
    }
  }

  clearLocalDiagnosisCache();
  localStorage.removeItem(DELETED_DIAG_IDS_KEY);
  localStorage.removeItem("heartsync_draft_answers");
  localStorage.removeItem("heartsync_draft_q");
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("heartsync_user");
  localStorage.removeItem("isLoggedIn");
  localStorage.removeItem("auth_token");
  localStorage.removeItem("access_token");
  localStorage.removeItem("heartsync_orders");
  localStorage.removeItem("heartsync_orders_owner");
  localStorage.removeItem("heartsync_active_plan");
  localStorage.removeItem("heartsync_active_test_plan");
  localStorage.removeItem("heartsync_test_paid");
  localStorage.removeItem("heartsync_claimed_gift_ticket");
  localStorage.removeItem("heartsync_alimtalk_phone");
  localStorage.removeItem("heartsync_alimtalk_subscribed");
  localStorage.removeItem(LAST_PROVIDER_KEY);
  localStorage.removeItem(LAST_LOGIN_HINT_KEY);
  localStorage.removeItem(CUSTOM_PROFILE_NAME_KEY);
  localStorage.removeItem(CUSTOM_PROFILE_OWNER_KEY);
  localStorage.setItem("isLougOutManual", "true");
  window.dispatchEvent(new Event("heartsync-auth-changed"));
}

export async function fetchRemoteDiagnosisById(
  diagnosisId: string | number
): Promise<any | null> {
  try {
    const res = await fetch(
      `/api/user-sync?diagnosisId=${encodeURIComponent(String(diagnosisId))}`,
      { method: "GET" }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.diagnosis && data.diagnosis.id) {
      try {
        localStorage.setItem(
          `heartsync_diagnosis_${data.diagnosis.id}`,
          JSON.stringify(data.diagnosis)
        );
      } catch {
        // ignore
      }
      return data.diagnosis;
    }
    return null;
  } catch {
    return null;
  }
}

export async function deleteSyncedDiagnosis(
  diagnosisId: string | number
): Promise<void> {
  const idStr = String(diagnosisId);
  const deletedSet = getDeletedDiagnosisIds();
  deletedSet.add(idStr);
  saveDeletedDiagnosisIds(deletedSet);

  try {
    localStorage.removeItem(`heartsync_diagnosis_${idStr}`);
    const lastStr = localStorage.getItem("heartsync_last_diagnosis");
    if (lastStr) {
      const parsed = JSON.parse(lastStr);
      if (String(parsed?.id) === idStr) {
        localStorage.removeItem("heartsync_last_diagnosis");
      }
    }
    const listStr = localStorage.getItem("heartsync_local_diagnoses") || "[]";
    const list = JSON.parse(listStr);
    if (Array.isArray(list)) {
      const filtered = list.filter((d: any) => String(d?.id) !== idStr);
      localStorage.setItem(
        "heartsync_local_diagnoses",
        JSON.stringify(filtered)
      );
      if (filtered.length > 0 && !localStorage.getItem("heartsync_last_diagnosis")) {
        localStorage.setItem(
          "heartsync_last_diagnosis",
          JSON.stringify(filtered[0])
        );
      }
    }
  } catch {
    // ignore
  }

  const userKey = getCurrentUserKey();
  if (userKey) {
    try {
      await fetch("/api/user-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userKey,
          deleteDiagnosisId: idStr,
          deletedDiagnosisIds: Array.from(deletedSet),
        }),
      });
    } catch {
      // ignore
    }
  }
}

export async function claimOwnerBackupByPhone(
  phone: string
): Promise<{ ok: boolean; message: string; restoredCount?: number }> {
  const userKey = getCurrentUserKey();
  if (!userKey) {
    return { ok: false, message: "먼저 카카오·네이버·Google로 로그인해 주세요." };
  }
  let userId = "";
  try {
    const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
    if (parsedUser?.id) userId = String(parsedUser.id);
  } catch {
    // ignore
  }

  try {
    const res = await fetch("/api/user-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "claim_owner_backup",
        userKey,
        userId,
        phone,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        message: data.error || "복구 요청 처리에 실패했습니다.",
      };
    }

    localStorage.setItem("heartsync_alimtalk_phone", phone.replace(/\D/g, ""));
    localStorage.removeItem(DELETED_DIAG_IDS_KEY);
    const synced = await syncUserDataWithCloud(userKey);
    return {
      ok: true,
      message: "기존 진단 리포트 및 결제 내역이 안전하게 복구되었습니다!",
      restoredCount: synced.diagnoses.length,
    };
  } catch {
    return { ok: false, message: "네트워크 오류가 발생했습니다." };
  }
}
