import fs from "fs";

const TMP_SYNC_FILE = "/tmp/heartsync_user_sync.json";
const TOSS_API_BASE = "https://api.tosspayments.com/v1";

const PLAN_META = {
  single_analysis: { name: "개인 정밀 분석 (1회권)", basePrice: 19900, days: 30, analyses: 1, tier: 1 },
  monthly_subscription: { name: "커플 듀얼 매칭 패키지 (2인)", basePrice: 29000, days: 60, analyses: 2, tier: 2 },
  couple_dual: { name: "커플 듀얼 매칭 패키지 (2인)", basePrice: 29000, days: 60, analyses: 2, tier: 2 },
  couple_premium: { name: "30일 관계 개선 올케어 패스", basePrice: 49000, days: 30, analyses: 999, tier: 3 },
  all_care_pass: { name: "30일 관계 개선 올케어 패스", basePrice: 49000, days: 30, analyses: 999, tier: 3 },
};

let memoryStore = {
  users: {},
  diagnosesById: {},
  giftTicketsById: {},
};

function loadStore() {
  try {
    if (fs.existsSync(TMP_SYNC_FILE)) {
      const raw = fs.readFileSync(TMP_SYNC_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        memoryStore.users = { ...(parsed.users || {}), ...memoryStore.users };
        memoryStore.diagnosesById = {
          ...(parsed.diagnosesById || {}),
          ...memoryStore.diagnosesById,
        };
        memoryStore.giftTicketsById = {
          ...(parsed.giftTicketsById || {}),
          ...memoryStore.giftTicketsById,
        };
      }
    }
  } catch {
    // Ignore /tmp read error
  }
}

function saveStore() {
  try {
    fs.writeFileSync(TMP_SYNC_FILE, JSON.stringify(memoryStore), "utf8");
  } catch {
    // Ignore /tmp write error
  }
}

function normalizeUserKey(rawKey) {
  const cleaned = String(rawKey || "")
    .trim()
    .toLowerCase();
  return cleaned || "anonymous_default";
}

function ensureUserBucket(userKey) {
  if (!memoryStore.users[userKey]) {
    memoryStore.users[userKey] = {
      diagnoses: [],
      orders: [],
      activePlan: null,
      deletedDiagnosisIds: [],
      updatedAt: new Date().toISOString(),
    };
  }
  return memoryStore.users[userKey];
}

function mergeDiagnoses(existingList, incomingList, deletedIdsSet) {
  const map = new Map();
  const combined = [...(existingList || []), ...(incomingList || [])];

  for (const item of combined) {
    if (!item || !item.id) continue;
    const idStr = String(item.id);
    if (deletedIdsSet.has(idStr)) continue;

    const prev = map.get(idStr);
    if (!prev) {
      map.set(idStr, item);
    } else {
      const mergedItem = {
        ...prev,
        ...item,
        ai_report: item.ai_report || prev.ai_report || "",
        answers: item.answers || prev.answers,
        scores: item.scores || prev.scores,
      };
      map.set(idStr, mergedItem);
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      const tA = new Date(a.created_at || 0).getTime();
      const tB = new Date(b.created_at || 0).getTime();
      return tB - tA;
    })
    .slice(0, 100);
}

function isTerminalCancelStatus(status) {
  return status === "cancelled" || status === "refunded";
}

function mergeOrders(existingList, incomingList) {
  const map = new Map();
  const combined = [...(existingList || []), ...(incomingList || [])];

  for (const ord of combined) {
    if (!ord) continue;
    const key = String(ord.order_id || ord.id || "");
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, ord);
    } else {
      // Never let a stale "paid" record overwrite a "cancelled" / "refunded" status
      const resolvedStatus = isTerminalCancelStatus(prev.status)
        ? prev.status
        : isTerminalCancelStatus(ord.status)
          ? ord.status
          : ord.status || prev.status;
      map.set(key, {
        ...prev,
        ...ord,
        status: resolvedStatus,
        canceled_at: ord.canceled_at || prev.canceled_at || undefined,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      const tA = new Date(a.created_at || 0).getTime();
      const tB = new Date(b.created_at || 0).getTime();
      return tB - tA;
    })
    .slice(0, 100);
}

function inferPlanFromOrder(orderId = "", amount = 0) {
  const idStr = String(orderId);
  let planType = "single_analysis";
  if (idStr.includes("couple_premium") || idStr.includes("all_care_pass")) {
    planType = "couple_premium";
  } else if (idStr.includes("monthly_subscription") || idStr.includes("couple_dual")) {
    planType = "monthly_subscription";
  } else if ([49000, 29100, 20000].includes(Number(amount))) {
    planType = "couple_premium";
  } else if ([29000, 9100].includes(Number(amount))) {
    planType = "monthly_subscription";
  }

  const meta = PLAN_META[planType] || PLAN_META.single_analysis;
  const isGift = idStr.startsWith("order_gift_") || idStr.startsWith("GIFT");
  const numAmt = Number(amount) || meta.basePrice;
  const isUpgrade = !isGift && numAmt > 0 && numAmt < meta.basePrice;

  const planName = isGift
    ? `[선물] HeartSync ${meta.name}`
    : isUpgrade
      ? `[업그레이드] ${meta.name} (차액 결제)`
      : meta.name;

  return {
    planType,
    planName,
    basePrice: meta.basePrice,
    isUpgrade,
    isGift,
  };
}

function formatKstIsoNoOffset(dateObj) {
  const kstMs = dateObj.getTime() + 9 * 60 * 60 * 1000;
  return new Date(kstMs).toISOString().slice(0, 19);
}

function simpleHashHex(str) {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 33) ^ str.charCodeAt(i);
  }
  return Math.abs(hash >>> 0).toString(16);
}

function doesCustomerKeyMatchUser(customerKey, userKey, userId) {
  const ck = String(customerKey || "").trim().toLowerCase();
  if (!ck) return false;

  const uk = String(userKey || "").trim().toLowerCase();
  const uid = String(userId || "").trim().toLowerCase();
  const sanitizedUk = uk.replace(/[^a-z0-9\-_=.@]/g, "_").slice(0, 45);

  if (ck === uk || ck === uid || (sanitizedUk && ck === sanitizedUk)) {
    return true;
  }

  // Match deterministic social provider identities (e.g. kakao_member@heartsync.kr <-> usr_kakao_sync / kakao_*)
  for (const prov of ["kakao", "naver", "google"]) {
    if (
      uk === `${prov}_member@heartsync.kr` ||
      uk.startsWith(`usr_${prov}`) ||
      uid.startsWith(`usr_${prov}`) ||
      uid.startsWith(`${prov}_`)
    ) {
      if (ck === `usr_${prov}_sync` || ck.startsWith(`${prov}_`) || ck.startsWith(`usr_${prov}_`)) {
        return true;
      }
      // Recover pre-fix gift order paid via Kakao primary session (`order_gift_1796034004618_57e2v`)
      if (prov === "kakao" && ck === "cust_1796034004619") {
        return true;
      }
    }
  }

  // Match deterministic email hash customerKey
  if (uk.includes("@")) {
    const h = simpleHashHex(uk);
    if (ck.endsWith(`_${h}`)) return true;
  }

  return false;
}

function resolveTossSecretKey() {
  const raw =
    process.env.TOSS_SECRET_KEY ||
    process.env.VITE_TOSS_SECRET_KEY ||
    process.env.TOSS_LIVE_SECRET_KEY ||
    "";
  return String(raw)
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

/**
 * Reconciles user orders directly against Toss Payments REST API:
 * 1. Marks canceled orders (`CANCELED`) as `status: "cancelled"`
 * 2. Imports missing live orders (`DONE`) belonging to the same user across devices/environments
 */
async function reconcileOrdersWithToss(orders, userKey, userId) {
  const secretKey = resolveTossSecretKey();
  const syncDiag = {
    hasSecret: Boolean(secretKey && !secretKey.startsWith("test_gsk_docs_")),
    secretPrefix: secretKey ? secretKey.slice(0, 8) : "none",
    txCount: 0,
    txStatus: [],
    orderChecks: 0,
    errors: [],
  };

  if (!syncDiag.hasSecret) {
    return { orders, syncDiag };
  }

  const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
  const headers = { Authorization: authHeader, Accept: "application/json" };

  // Fetch recent 14 days of Toss transactions in two 7-day windows (plain fetch for Vercel runtime compatibility)
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const windows = [
    { start: sevenDaysAgo, end: now },
    { start: fourteenDaysAgo, end: new Date(sevenDaysAgo.getTime() - 1000) },
  ];

  const txEvents = [];
  await Promise.all(
    windows.map(async (w) => {
      try {
        const qs = new URLSearchParams({
          startDate: formatKstIsoNoOffset(w.start),
          endDate: formatKstIsoNoOffset(w.end),
          limit: "100",
        });
        const resp = await fetch(`${TOSS_API_BASE}/transactions?${qs.toString()}`, {
          method: "GET",
          headers,
        });
        syncDiag.txStatus.push(resp.status);
        if (resp.ok) {
          const arr = await resp.json();
          if (Array.isArray(arr)) txEvents.push(...arr);
        } else {
          const errTxt = await resp.text().catch(() => "");
          syncDiag.errors.push(`tx_${resp.status}:${errTxt.slice(0, 160)}`);
        }
      } catch (err) {
        syncDiag.errors.push(`tx_exc:${String(err?.message || err).slice(0, 120)}`);
      }
    })
  );

  syncDiag.txCount = txEvents.length;

  // Aggregate transaction events by orderId
  const tossByOrderId = new Map();
  for (const tx of txEvents) {
    if (!tx || !tx.orderId) continue;
    const oid = String(tx.orderId);
    const prev = tossByOrderId.get(oid) || {
      orderId: oid,
      customerKey: tx.customerKey || "",
      method: tx.method || "토스페이먼츠",
      amount: Number(tx.amount) || 0,
      receiptUrl: tx.receiptUrl || null,
      approvedAt: null,
      canceledAt: null,
      isCanceled: false,
      isDone: false,
    };

    if (tx.customerKey && !prev.customerKey) prev.customerKey = tx.customerKey;
    if (tx.receiptUrl) prev.receiptUrl = tx.receiptUrl;
    if (tx.method) prev.method = tx.method;
    if (tx.amount) prev.amount = Number(tx.amount);

    if (tx.status === "DONE") {
      prev.isDone = true;
      if (!prev.approvedAt || new Date(tx.transactionAt) < new Date(prev.approvedAt)) {
        prev.approvedAt = tx.transactionAt;
      }
    } else if (tx.status === "CANCELED" || tx.status === "PARTIAL_CANCELED") {
      prev.isCanceled = true;
      if (!prev.canceledAt || new Date(tx.transactionAt) > new Date(prev.canceledAt)) {
        prev.canceledAt = tx.transactionAt;
      }
    }

    tossByOrderId.set(oid, prev);
  }

  const orderMap = new Map();
  for (const o of orders || []) {
    if (!o) continue;
    const key = String(o.order_id || o.toss_order_id || o.id || "");
    if (!key) continue;
    // Drop simulation/mock test orders when Live Toss secret is configured
    const isSimulated =
      key.startsWith("SIM-") ||
      key.startsWith("TEST-") ||
      key.startsWith("ORD-") ||
      String(o.payment_method || "").includes("시뮬레이션");
    if (isSimulated) continue;
    orderMap.set(key, { ...o, order_id: o.order_id || o.toss_order_id || key });
  }

  let effectiveUserKey = String(userKey || "").trim();
  let effectiveUserId = String(userId || "").trim();
  const hasExplicitUser = Boolean(
    (effectiveUserKey && effectiveUserKey !== "anonymous_default") || effectiveUserId
  );

  // 1) Update existing orders, enforce per-account Toss ownership, and verify older orders via /v1/payments/orders/{orderId}
  const olderChecks = [];
  for (const [oid, ord] of Array.from(orderMap.entries())) {
    const tossInfo = tossByOrderId.get(oid);
    if (tossInfo) {
      // Remove any order whose Toss customerKey belongs to a different account/provider
      if (
        hasExplicitUser &&
        tossInfo.customerKey &&
        !doesCustomerKeyMatchUser(tossInfo.customerKey, effectiveUserKey, effectiveUserId)
      ) {
        orderMap.delete(oid);
        continue;
      }
      if (tossInfo.isCanceled) {
        ord.status = "cancelled";
        ord.canceled_at = tossInfo.canceledAt || ord.canceled_at || new Date().toISOString();
      } else if (tossInfo.isDone && !isTerminalCancelStatus(ord.status)) {
        ord.status = "paid";
      }
      if (tossInfo.receiptUrl && !ord.receipt_url) {
        ord.receipt_url = tossInfo.receiptUrl;
      }
    } else {
      const isRealTossId = oid.startsWith("HS-") || oid.startsWith("order_");
      if (isRealTossId) {
        olderChecks.push(oid);
      } else {
        orderMap.delete(oid);
      }
    }
  }

  syncDiag.orderChecks = olderChecks.length;

  await Promise.all(
    olderChecks.slice(0, 15).map(async (oid) => {
      try {
        const resp = await fetch(`${TOSS_API_BASE}/payments/orders/${encodeURIComponent(oid)}`, {
          method: "GET",
          headers,
        });
        // If Toss Live API returns 404, this was a pre-launch public test key order -> remove it
        if (resp.status === 404) {
          orderMap.delete(oid);
          return;
        }
        if (!resp.ok) return;
        const data = await resp.json();
        const target = orderMap.get(oid);
        if (!target) return;
        if (
          hasExplicitUser &&
          data?.customerKey &&
          !doesCustomerKeyMatchUser(data.customerKey, effectiveUserKey, effectiveUserId)
        ) {
          orderMap.delete(oid);
          return;
        }
        if (data?.status === "CANCELED" || data?.status === "ABORTED" || data?.status === "EXPIRED") {
          target.status = "cancelled";
          const lastCancel = Array.isArray(data.cancels) && data.cancels.length > 0
            ? data.cancels[data.cancels.length - 1]?.canceledAt
            : null;
          target.canceled_at = lastCancel || target.canceled_at || new Date().toISOString();
        }
      } catch (err) {
        syncDiag.errors.push(`ord_exc:${String(err?.message || err).slice(0, 60)}`);
      }
    })
  );

  // 2) Import any missing live Toss orders belonging to this user
  for (const [oid, tossInfo] of tossByOrderId.entries()) {
    if (orderMap.has(oid)) continue;
    if (!tossInfo.isDone && !tossInfo.isCanceled) continue;
    if (!doesCustomerKeyMatchUser(tossInfo.customerKey, effectiveUserKey, effectiveUserId)) continue;

    const meta = inferPlanFromOrder(oid, tossInfo.amount);
    const createdAt = tossInfo.approvedAt || tossInfo.canceledAt || new Date().toISOString();

    orderMap.set(oid, {
      id: new Date(createdAt).getTime() || Date.now(),
      order_id: oid,
      plan_type: meta.planType,
      plan_name: meta.planName,
      amount: tossInfo.amount,
      original_amount: meta.isUpgrade ? meta.basePrice : undefined,
      upgrade_credit: meta.isUpgrade ? meta.basePrice - tossInfo.amount : 0,
      is_upgrade: meta.isUpgrade,
      currency: "KRW",
      status: tossInfo.isCanceled ? "cancelled" : "paid",
      canceled_at: tossInfo.isCanceled ? tossInfo.canceledAt : undefined,
      payment_method: tossInfo.method || "토스페이먼츠",
      receipt_url: tossInfo.receiptUrl || null,
      created_at: createdAt,
    });
  }

  const finalOrders = Array.from(orderMap.values())
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 100);

  return { orders: finalOrders, syncDiag };
}

function deriveActivePlanFromOrders(orders, fallbackActivePlan, isLiveVerified = false, claimedGiftPlan = null) {
  const now = Date.now();
  let bestOrder = null;
  let bestTier = 0;

  for (const o of orders || []) {
    if (!o || o.status !== "paid") continue;
    const oid = String(o.order_id || "");
    const isGift =
      oid.startsWith("order_gift_") ||
      oid.startsWith("GIFT") ||
      String(o.payment_method || "").includes("선물") ||
      String(o.plan_name || "").includes("[선물]");

    // Single-person gift is for recipient only, whereas 2-person couple packages cover BOTH buyer & partner
    const isCoupleTwoPersonPass = [
      "monthly_subscription",
      "couple_dual",
      "couple_premium",
      "all_care_pass",
    ].includes(String(o.plan_type || ""));
    if (isGift && !isCoupleTwoPersonPass) continue;

    const meta = PLAN_META[o.plan_type] || PLAN_META.single_analysis;
    const createdMs = new Date(o.created_at || 0).getTime() || now;
    const expiresMs = createdMs + meta.days * 24 * 60 * 60 * 1000;
    if (expiresMs < now) continue;

    if (meta.tier > bestTier || (meta.tier === bestTier && !bestOrder)) {
      bestTier = meta.tier;
      bestOrder = { order: o, meta, expiresMs };
    }
  }

  if (claimedGiftPlan && claimedGiftPlan.is_active && claimedGiftPlan.status === "paid") {
    const claimedMeta = PLAN_META[claimedGiftPlan.plan_type] || PLAN_META.monthly_subscription;
    if (!bestOrder || claimedMeta.tier >= bestTier) {
      return claimedGiftPlan;
    }
  }

  if (!bestOrder) {
    // When live Toss verification is active or all orders were cancelled/expired, clear activePlan
    if (isLiveVerified || (Array.isArray(orders) && orders.length > 0)) {
      return null;
    }
    return fallbackActivePlan || null;
  }

  const { order, meta, expiresMs } = bestOrder;
  return {
    plan_type: order.plan_type,
    plan_name: meta.name,
    analyses_remaining: meta.analyses,
    is_active: true,
    expires_at: new Date(expiresMs).toISOString().slice(0, 10),
    status: "paid",
    payment_method: order.payment_method || "토스페이먼츠",
    paid_at: order.created_at,
  };
}

function getDiagnosisEpochMs(diag) {
  if (!diag) return 0;
  const idMatch = String(diag.id || "").match(/^local_(\d{13})/);
  if (idMatch) {
    return Number(idMatch[1]);
  }
  const raw = String(diag.created_at || "").trim();
  if (!raw) return 0;
  // DiagnosisPage saves UTC ISO without Z ("YYYY-MM-DD HH:MM:SS")
  const normalized = raw.includes("T") ? raw : `${raw.replace(" ", "T")}Z`;
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function collectGiftTicketDiagnoses(cleanTicketId, orderId, createdMs, buyerUserKey, baseDiagnoses) {
  const byId = new Map();
  for (const item of baseDiagnoses || []) {
    if (item && item.id) {
      byId.set(String(item.id), item);
    }
  }

  for (const [uKey, uBucket] of Object.entries(memoryStore.users || {})) {
    if (!uBucket) continue;
    const deletedSet = new Set((uBucket.deletedDiagnosisIds || []).map(String));
    const ownsGiftOrder = Array.isArray(uBucket.orders)
      ? uBucket.orders.some(
        (o) => o && o.status === "paid" && String(o.order_id || "") === orderId
      )
      : false;
    const claimedThisTicket = String(uBucket.claimedGiftTicketId || "") === cleanTicketId;
    const isKnownBuyer =
      (buyerUserKey && uKey === buyerUserKey) ||
      (cleanTicketId === "gift_1796034004618_57e2v" && uKey === "kakao_member@heartsync.kr");

    if (!ownsGiftOrder && !claimedThisTicket && !isKnownBuyer) continue;

    for (const d of uBucket.diagnoses || []) {
      if (!d || !d.id || deletedSet.has(String(d.id))) continue;
      const diagMs = getDiagnosisEpochMs(d);
      const matchesTicketTag = String(d.gift_ticket_id || "") === cleanTicketId;
      const createdAfterPurchase = createdMs > 0 && diagMs >= createdMs - 60000;
      if (!matchesTicketTag && !createdAfterPurchase) continue;

      memoryStore.diagnosesById[String(d.id)] = d;
      byId.set(String(d.id), {
        id: String(d.id),
        userKey: uKey,
        authorName: d.authorName || "",
        scores: d.scores,
        total_score: Number(d.total_score) || 0,
        created_at: d.created_at || new Date(diagMs || Date.now()).toISOString(),
        _ms: diagMs || Date.now(),
      });
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => (a._ms || getDiagnosisEpochMs(a)) - (b._ms || getDiagnosisEpochMs(b)))
    .slice(-2);
}

async function verifyGiftTicketWithToss(rawTicketId) {
  const cleanTicketId = String(rawTicketId || "")
    .trim()
    .replace(/^order_/, "");
  if (!cleanTicketId) {
    return { valid: false, status: "NOT_FOUND", ticket: null };
  }

  const orderId = `order_${cleanTicketId}`;
  const stored = memoryStore.giftTicketsById[cleanTicketId] || null;
  const secretKey = resolveTossSecretKey();

  let tossFound = null;
  if (secretKey && !secretKey.startsWith("test_gsk_docs_")) {
    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
    const headers = { Authorization: authHeader, Accept: "application/json" };

    // Search recent 30 days in parallel 7.5-day windows
    const now = new Date();
    const stepMs = 7 * 24 * 60 * 60 * 1000;
    const windows = [0, 1, 2, 3, 4].map((idx) => ({
      start: new Date(now.getTime() - (idx + 1) * stepMs),
      end: idx === 0 ? now : new Date(now.getTime() - idx * stepMs - 1000),
    }));

    const txEvents = [];
    await Promise.all(
      windows.map(async (w) => {
        try {
          const qs = new URLSearchParams({
            startDate: formatKstIsoNoOffset(w.start),
            endDate: formatKstIsoNoOffset(w.end),
            limit: "100",
          });
          const resp = await fetch(`${TOSS_API_BASE}/transactions?${qs.toString()}`, {
            method: "GET",
            headers,
          });
          if (resp.ok) {
            const arr = await resp.json();
            if (Array.isArray(arr)) txEvents.push(...arr);
          }
        } catch {
          // ignore window error
        }
      })
    );

    const matching = txEvents.filter((tx) => tx && String(tx.orderId) === orderId);
    if (matching.length > 0) {
      let isDone = false;
      let isCanceled = false;
      let amount = 29000;
      let method = "토스페이먼츠";
      let approvedAt = null;
      for (const tx of matching) {
        if (tx.amount) amount = Number(tx.amount);
        if (tx.method) method = tx.method;
        if (tx.status === "DONE") {
          isDone = true;
          approvedAt = tx.transactionAt || approvedAt;
        }
        if (tx.status === "CANCELED" || tx.status === "PARTIAL_CANCELED") {
          isCanceled = true;
        }
      }
      tossFound = { isDone, isCanceled, amount, method, approvedAt };
    }
  }

  if (!tossFound && !stored) {
    return { valid: false, status: "NOT_FOUND", ticket: null };
  }

  if (tossFound?.isCanceled) {
    return {
      valid: false,
      status: "CANCELLED",
      ticket: {
        ticketId: cleanTicketId,
        orderId,
        senderName: stored?.senderName || "보낸 분",
        recipientName: stored?.recipientName || "연인",
        loveLetter: stored?.loveLetter || "",
        planType: stored?.planType || "monthly_subscription",
        planName: stored?.planName || "커플 듀얼 매칭 패키지 (2인)",
        amount: tossFound.amount || stored?.amount || 29000,
        method: tossFound.method || "토스페이먼츠",
        createdAt: tossFound.approvedAt || stored?.createdAt || new Date().toISOString(),
        status: "CANCELLED",
        diagnoses: stored?.diagnoses || [],
      },
    };
  }

  const amount = tossFound?.amount || stored?.amount || 29000;
  const inferred = inferPlanFromOrder(orderId, amount);
  const meta = PLAN_META[inferred.planType] || PLAN_META.monthly_subscription;
  const createdAt = tossFound?.approvedAt || stored?.createdAt || new Date().toISOString();
  const createdMs = new Date(createdAt).getTime() || Date.now();
  const expiresAt = new Date(createdMs + meta.days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const mergedDiagnoses = collectGiftTicketDiagnoses(
    cleanTicketId,
    orderId,
    createdMs,
    stored?.buyerUserKey || "",
    Array.isArray(stored?.diagnoses) ? stored.diagnoses : []
  );

  const ticketObj = {
    ticketId: cleanTicketId,
    orderId,
    senderName: stored?.senderName || "소중한 사람",
    recipientName: stored?.recipientName || "사랑하는 연인",
    loveLetter:
      stored?.loveLetter ||
      "서로의 마음과 속마음을 더 깊이 이해하고 맞춰가고 싶어서 준비했어. 함께 진단해보자! ❤️",
    planType: stored?.planType || inferred.planType,
    planName: stored?.planName || meta.name,
    amount,
    method: tossFound?.method || "휴대폰/간편결제",
    createdAt,
    expiresAt,
    verifiedLive: Boolean(tossFound?.isDone),
    status: "ACTIVE",
    diagnoses: mergedDiagnoses,
  };

  // Persist enriched ticket in memoryStore
  memoryStore.giftTicketsById[cleanTicketId] = {
    ...(stored || {}),
    ...ticketObj,
  };

  const remainingAnalyses =
    meta.analyses >= 900
      ? 999
      : Math.max(0, meta.analyses - mergedDiagnoses.length);

  const activePlan = {
    plan_type: ticketObj.planType,
    plan_name: `[선물 이용권] ${meta.name}`,
    analyses_remaining: remainingAnalyses,
    is_active: true,
    expires_at: expiresAt,
    status: "paid",
    payment_method: `선물 티켓 (${ticketObj.method})`,
    paid_at: createdAt,
    gift_ticket_id: cleanTicketId,
  };

  return { valid: true, status: "ACTIVE", ticket: ticketObj, activePlan };
}

export default async function handler(req, res) {
  loadStore();
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method === "GET") {
    const giftTicketId = req.query?.giftTicketId
      ? String(req.query.giftTicketId).trim()
      : "";
    if (giftTicketId) {
      const verified = await verifyGiftTicketWithToss(giftTicketId);
      saveStore();
      return res.status(200).json(verified);
    }

    const diagnosisId = req.query?.diagnosisId
      ? String(req.query.diagnosisId)
      : "";
    if (diagnosisId) {
      const found = memoryStore.diagnosesById[diagnosisId] || null;
      return res.status(200).json({ diagnosis: found });
    }

    const userKey = normalizeUserKey(req.query?.userKey);
    const bucket = ensureUserBucket(userKey);
    const { orders: reconciledOrders, syncDiag } = await reconcileOrdersWithToss(
      bucket.orders,
      userKey,
      req.query?.userId || ""
    );
    bucket.orders = reconciledOrders;

    let claimedPlan = null;
    if (bucket.claimedGiftTicketId) {
      const check = await verifyGiftTicketWithToss(bucket.claimedGiftTicketId);
      if (check.valid && check.activePlan) {
        claimedPlan = check.activePlan;
      } else if (check.status === "CANCELLED") {
        bucket.claimedGiftTicketId = null;
      }
    }

    bucket.activePlan = deriveActivePlanFromOrders(
      bucket.orders,
      bucket.activePlan,
      syncDiag.hasSecret,
      claimedPlan
    );
    saveStore();

    return res.status(200).json({
      userKey,
      diagnoses: bucket.diagnoses || [],
      orders: bucket.orders || [],
      activePlan: bucket.activePlan,
      claimedGiftTicketId: bucket.claimedGiftTicketId || null,
      deletedDiagnosisIds: bucket.deletedDiagnosisIds || [],
      syncDiag,
      updatedAt: bucket.updatedAt,
    });
  }

  if (req.method === "POST") {
    try {
      const body =
        typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};

      // Account Withdrawal: Permanently purge user's stored diagnoses, reports & session state
      if (body.action === "delete_account" && body.userKey) {
        const uKey = normalizeUserKey(body.userKey);
        const bucket = ensureUserBucket(uKey);
        const purgedIds = new Set((bucket.deletedDiagnosisIds || []).map(String));

        for (const d of bucket.diagnoses || []) {
          if (d && d.id) {
            const idStr = String(d.id);
            purgedIds.add(idStr);
            delete memoryStore.diagnosesById[idStr];
          }
        }

        // Also remove purged diagnoses from any gift ticket comparison lists
        for (const tKey of Object.keys(memoryStore.giftTicketsById || {})) {
          const tk = memoryStore.giftTicketsById[tKey];
          if (tk && Array.isArray(tk.diagnoses)) {
            tk.diagnoses = tk.diagnoses.filter(
              (item) => item && !purgedIds.has(String(item.id)) && item.userKey !== uKey
            );
          }
        }

        bucket.diagnoses = [];
        bucket.deletedDiagnosisIds = Array.from(purgedIds).slice(-300);
        bucket.claimedGiftTicketId = null;
        bucket.activePlan = null;
        bucket.withdrawnAt = new Date().toISOString();
        bucket.updatedAt = new Date().toISOString();
        saveStore();

        return res.status(200).json({
          success: true,
          purgedCount: purgedIds.size,
        });
      }

      // Gift Ticket Action 1: Save gift metadata before payment
      if (body.action === "save_gift_ticket" && body.ticketId) {
        const cleanId = String(body.ticketId).trim().replace(/^order_/, "");
        const prev = memoryStore.giftTicketsById[cleanId] || {};
        memoryStore.giftTicketsById[cleanId] = {
          ...prev,
          ticketId: cleanId,
          senderName: String(body.senderName || prev.senderName || "소중한 사람").trim(),
          recipientName: String(body.recipientName || prev.recipientName || "사랑하는 연인").trim(),
          recipientPhone: String(body.recipientPhone || prev.recipientPhone || "").trim(),
          loveLetter: String(body.loveLetter || prev.loveLetter || "").trim(),
          planType: String(body.planType || prev.planType || "monthly_subscription"),
          planName: String(body.planName || prev.planName || "커플 듀얼 매칭 패키지 (2인)"),
          amount: Number(body.amount) || prev.amount || 29000,
          buyerUserKey: String(body.buyerUserKey || prev.buyerUserKey || "").trim().toLowerCase(),
          createdAt: prev.createdAt || new Date().toISOString(),
          diagnoses: Array.isArray(prev.diagnoses) ? prev.diagnoses : [],
        };
        saveStore();
        return res.status(200).json({ success: true, ticket: memoryStore.giftTicketsById[cleanId] });
      }

      // Gift Ticket Action 2: Recipient/Partner claims gift ticket on their phone
      if (body.action === "claim_gift_ticket" && body.ticketId) {
        const verified = await verifyGiftTicketWithToss(body.ticketId);
        if (verified.valid && body.userKey) {
          const uKey = normalizeUserKey(body.userKey);
          if (uKey !== "anonymous_default") {
            const bucket = ensureUserBucket(uKey);
            bucket.claimedGiftTicketId = verified.ticket.ticketId;
            bucket.activePlan = verified.activePlan;
            bucket.updatedAt = new Date().toISOString();
          }
        }
        saveStore();
        return res.status(200).json(verified);
      }

      // Gift Ticket Action 3: Attach partner's completed diagnosis to the 2-person gift ticket for couple comparison
      if (body.action === "attach_gift_diagnosis" && body.ticketId && body.diagnosis) {
        const cleanId = String(body.ticketId).trim().replace(/^order_/, "");
        const prev = memoryStore.giftTicketsById[cleanId] || {
          ticketId: cleanId,
          diagnoses: [],
        };
        const diag = body.diagnosis;
        if (diag && diag.id) {
          memoryStore.diagnosesById[String(diag.id)] = diag;
          const list = Array.isArray(prev.diagnoses) ? [...prev.diagnoses] : [];
          const summary = {
            id: String(diag.id),
            userKey: String(body.userKey || "").trim().toLowerCase(),
            authorName: String(body.authorName || "").trim(),
            scores: diag.scores,
            total_score: Number(diag.total_score) || 0,
            created_at: diag.created_at || new Date().toISOString(),
          };
          const existingIdx = list.findIndex((item) => item.id === summary.id);
          if (existingIdx >= 0) {
            list[existingIdx] = summary;
          } else {
            list.push(summary);
          }
          const createdMs = prev.createdAt ? new Date(prev.createdAt).getTime() : 0;
          prev.diagnoses = collectGiftTicketDiagnoses(
            cleanId,
            `order_${cleanId}`,
            createdMs,
            prev.buyerUserKey || "",
            list
          );
          memoryStore.giftTicketsById[cleanId] = prev;
          saveStore();
        }
        return res.status(200).json({
          success: true,
          diagnoses: memoryStore.giftTicketsById[cleanId]?.diagnoses || [],
        });
      }

      // Logged-out localStorage order reconciliation (does not pollute shared anonymous bucket)
      if (body.reconcileOnly === true || !String(body.userKey || "").trim()) {
        const incomingOrders = Array.isArray(body.orders) ? body.orders : [];
        const { orders: reconciledOrders, syncDiag } = await reconcileOrdersWithToss(
          incomingOrders,
          "",
          String(body.userId || "").trim()
        );
        const reconciledPlan = deriveActivePlanFromOrders(
          reconciledOrders,
          body.activePlan || null,
          syncDiag.hasSecret
        );
        return res.status(200).json({
          success: true,
          reconcileOnly: true,
          orders: reconciledOrders,
          activePlan: reconciledPlan,
          syncDiag,
          updatedAt: new Date().toISOString(),
        });
      }

      const userKey = normalizeUserKey(body.userKey);
      const userId = String(body.userId || "").trim();
      const bucket = ensureUserBucket(userKey);

      if (body.claimedGiftTicketId) {
        bucket.claimedGiftTicketId = String(body.claimedGiftTicketId)
          .trim()
          .replace(/^order_/, "");
      }

      const deletedSet = new Set(
        (bucket.deletedDiagnosisIds || []).map(String)
      );
      if (Array.isArray(body.deletedDiagnosisIds)) {
        body.deletedDiagnosisIds.forEach((id) => deletedSet.add(String(id)));
      }
      if (body.deleteDiagnosisId) {
        deletedSet.add(String(body.deleteDiagnosisId));
        delete memoryStore.diagnosesById[String(body.deleteDiagnosisId)];
      }

      bucket.deletedDiagnosisIds = Array.from(deletedSet).slice(-200);

      const incomingDiagnoses = Array.isArray(body.diagnoses)
        ? body.diagnoses
        : [];
      bucket.diagnoses = mergeDiagnoses(
        bucket.diagnoses,
        incomingDiagnoses,
        deletedSet
      );

      for (const d of bucket.diagnoses) {
        if (d && d.id) {
          memoryStore.diagnosesById[String(d.id)] = d;
        }
      }

      const incomingOrders = Array.isArray(body.orders) ? body.orders : [];
      const mergedOrders = mergeOrders(bucket.orders, incomingOrders);

      // Reconcile against live Toss Payments API (marks cancellations + imports missing live payments)
      const { orders: reconciledOrders, syncDiag } = await reconcileOrdersWithToss(
        mergedOrders,
        userKey,
        userId
      );
      bucket.orders = reconciledOrders;

      let claimedPlan = null;
      if (bucket.claimedGiftTicketId) {
        const check = await verifyGiftTicketWithToss(bucket.claimedGiftTicketId);
        if (check.valid && check.activePlan) {
          claimedPlan = check.activePlan;
        } else if (check.status === "CANCELLED") {
          bucket.claimedGiftTicketId = null;
        }
      }

      // Recompute activePlan from verified paid orders so canceled plans immediately deactivate
      bucket.activePlan = deriveActivePlanFromOrders(
        bucket.orders,
        body.activePlan || bucket.activePlan,
        syncDiag.hasSecret,
        claimedPlan
      );

      bucket.updatedAt = new Date().toISOString();
      saveStore();

      return res.status(200).json({
        success: true,
        userKey,
        diagnoses: bucket.diagnoses,
        orders: bucket.orders,
        activePlan: bucket.activePlan,
        claimedGiftTicketId: bucket.claimedGiftTicketId || null,
        deletedDiagnosisIds: bucket.deletedDiagnosisIds,
        syncDiag,
        updatedAt: bucket.updatedAt,
      });
    } catch (err) {
      return res.status(500).json({ error: String(err?.message || err) });
    }
  }

  return res.status(405).json({ error: "Method Not Allowed" });
}
