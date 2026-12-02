import crypto from "crypto";
import fs from "fs";

const BASE_COUNT = 10000;
const TMP_FILE = "/tmp/heartsync_diagnosis_count.json";

const SUPABASE_URL = String(
  process.env.SUPABASE_URL || "https://qxkpjbcuxltacbrlwrzh.supabase.co"
)
  .trim()
  .replace(/\/+$/, "");

const SUPABASE_ANON_KEY = String(
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4a3BqYmN1eGx0YWNicmx3cnpoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2MjQ4OTAsImV4cCI6MjExMTIwMDg5MH0.LhwAbrPGvnV4LwzVqGzT66UK0In1rkbNGFUUpou_o9U"
).trim();

function deriveSupabaseRpcToken() {
  if (process.env.SUPABASE_RPC_TOKEN) {
    return String(process.env.SUPABASE_RPC_TOKEN).trim();
  }
  const secret = String(
    process.env.SOLAPI_API_SECRET ||
      process.env.TOSS_SECRET_KEY ||
      process.env.VITE_TOSS_SECRET_KEY ||
      process.env.TOSS_LIVE_SECRET_KEY ||
      ""
  )
    .trim()
    .replace(/^['"]|['"]$/g, "");
  if (!secret) return "";
  return crypto
    .createHmac("sha256", secret)
    .update("heartsync_supabase_rpc_v1")
    .digest("hex");
}

async function callSupabaseRpc(fnName, params = {}) {
  const rpcToken = deriveSupabaseRpcToken();
  if (
    !SUPABASE_URL ||
    !SUPABASE_ANON_KEY ||
    (!rpcToken && !process.env.SUPABASE_SERVICE_ROLE_KEY)
  ) {
    return { ok: false, data: null };
  }
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        ...(rpcToken ? { "x-hs-rpc-token": rpcToken } : {}),
      },
      body: JSON.stringify({ p_token: rpcToken, ...params }),
    });
    if (!resp.ok) return { ok: false, data: null };
    const data = await resp.json().catch(() => null);
    return { ok: true, data };
  } catch {
    return { ok: false, data: null };
  }
}

let memoryCompletedCount = 0;
const memoryIds = new Set();

function loadPersistedState() {
  try {
    if (fs.existsSync(TMP_FILE)) {
      const raw = fs.readFileSync(TMP_FILE, "utf8");
      const data = JSON.parse(raw);
      if (
        typeof data.completedCount === "number" &&
        data.completedCount > memoryCompletedCount
      ) {
        memoryCompletedCount = data.completedCount;
      }
      if (Array.isArray(data.ids)) {
        data.ids.forEach((id) => memoryIds.add(String(id)));
      }
    }
  } catch {
    // Ignore /tmp read errors
  }
}

function savePersistedState() {
  try {
    fs.writeFileSync(
      TMP_FILE,
      JSON.stringify({
        completedCount: memoryCompletedCount,
        ids: Array.from(memoryIds).slice(-500),
        updatedAt: new Date().toISOString(),
      }),
      "utf8"
    );
  } catch {
    // Ignore /tmp write errors
  }
}

export default async function handler(req, res) {
  loadPersistedState();

  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method === "GET") {
    const clientCountRaw = parseInt(String(req.query?.clientCount || "0"), 10);
    const safeClientCount =
      Number.isFinite(clientCountRaw) &&
      clientCountRaw > 0 &&
      clientCountRaw < 100000
        ? clientCountRaw
        : 0;

    const rpc = await callSupabaseRpc("hs_counter_op", {
      p_op: "get",
      p_diagnosis_id: null,
      p_client_count: Math.max(safeClientCount, memoryCompletedCount),
    });

    if (rpc.ok && typeof rpc.data?.completedCount === "number") {
      memoryCompletedCount = Math.max(
        memoryCompletedCount,
        rpc.data.completedCount
      );
      savePersistedState();
    } else if (safeClientCount > memoryCompletedCount) {
      memoryCompletedCount = safeClientCount;
      savePersistedState();
    }

    const completedCount = Math.max(memoryCompletedCount, memoryIds.size);
    return res.status(200).json({
      baseCount: BASE_COUNT,
      completedCount,
      totalCount: BASE_COUNT + completedCount,
      storage: rpc.ok ? "supabase" : "tmp_fallback",
    });
  }

  if (req.method === "POST") {
    try {
      const body =
        typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      const diagnosisId = body.diagnosisId
        ? String(body.diagnosisId)
        : `diag_${Date.now()}`;
      const clientCompleted = parseInt(
        String(body.clientCompletedCount || "0"),
        10
      );
      const safeClientCompleted =
        Number.isFinite(clientCompleted) &&
        clientCompleted > 0 &&
        clientCompleted < 100000
          ? clientCompleted
          : 0;

      const isNewLocal = !memoryIds.has(diagnosisId);
      memoryIds.add(diagnosisId);
      if (isNewLocal) {
        memoryCompletedCount = Math.max(
          memoryCompletedCount + 1,
          memoryIds.size
        );
      }
      if (safeClientCompleted > memoryCompletedCount) {
        memoryCompletedCount = safeClientCompleted;
      }

      const rpc = await callSupabaseRpc("hs_counter_op", {
        p_op: "increment",
        p_diagnosis_id: diagnosisId,
        p_client_count: memoryCompletedCount,
      });

      if (rpc.ok && typeof rpc.data?.completedCount === "number") {
        memoryCompletedCount = Math.max(
          memoryCompletedCount,
          rpc.data.completedCount
        );
      }

      savePersistedState();

      return res.status(200).json({
        baseCount: BASE_COUNT,
        completedCount: memoryCompletedCount,
        totalCount: BASE_COUNT + memoryCompletedCount,
        storage: rpc.ok ? "supabase" : "tmp_fallback",
      });
    } catch {
      return res.status(200).json({
        baseCount: BASE_COUNT,
        completedCount: memoryCompletedCount,
        totalCount: BASE_COUNT + memoryCompletedCount,
      });
    }
  }

  return res.status(405).json({ error: "Method Not Allowed" });
}
