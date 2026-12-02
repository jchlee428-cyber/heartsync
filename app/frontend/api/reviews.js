import crypto from "crypto";
import fs from "fs";

const TMP_REVIEWS_FILE = "/tmp/heartsync_reviews.json";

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

let memoryReviews = [];
let memoryDeletedIds = new Set();

function loadReviews() {
  try {
    if (fs.existsSync(TMP_REVIEWS_FILE)) {
      const raw = fs.readFileSync(TMP_REVIEWS_FILE, "utf8");
      const parsed = JSON.parse(raw);

      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
          ? parsed.items
          : [];
      const delIds = Array.isArray(parsed?.deletedIds) ? parsed.deletedIds : [];

      for (const dId of delIds) {
        memoryDeletedIds.add(String(dId));
      }

      const map = new Map();
      [...items, ...memoryReviews].forEach((r) => {
        if (r && r.id && !memoryDeletedIds.has(String(r.id))) {
          map.set(String(r.id), r);
        }
      });
      memoryReviews = Array.from(map.values()).sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() -
          new Date(a.created_at || 0).getTime()
      );
    }
  } catch {
    // Ignore /tmp read errors
  }
}

function saveReviews() {
  try {
    fs.writeFileSync(
      TMP_REVIEWS_FILE,
      JSON.stringify({
        items: memoryReviews.slice(0, 200),
        deletedIds: Array.from(memoryDeletedIds).slice(-200),
      }),
      "utf8"
    );
  } catch {
    // Ignore /tmp write errors
  }
}

function applyRpcReviewsToCache(rpcData) {
  if (!rpcData || typeof rpcData !== "object") return;
  if (Array.isArray(rpcData.deletedIds)) {
    rpcData.deletedIds.forEach((dId) => memoryDeletedIds.add(String(dId)));
  }
  if (Array.isArray(rpcData.items)) {
    memoryReviews = rpcData.items;
  }
  saveReviews();
}

export default async function handler(req, res) {
  loadReviews();
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method === "GET") {
    const rpc = await callSupabaseRpc("hs_reviews_op", {
      p_op: "list",
      p_payload: {},
    });
    if (rpc.ok && rpc.data) {
      applyRpcReviewsToCache(rpc.data);
      return res.status(200).json({
        items: Array.isArray(rpc.data.items) ? rpc.data.items : [],
        deletedIds: Array.isArray(rpc.data.deletedIds)
          ? rpc.data.deletedIds
          : [],
        storage: "supabase",
      });
    }

    return res.status(200).json({
      items: memoryReviews.slice(0, 50),
      deletedIds: Array.from(memoryDeletedIds),
      storage: "tmp_fallback",
    });
  }

  if (req.method === "POST") {
    try {
      const body =
        typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};

      // Batch sync from client while respecting deletedIds
      if (Array.isArray(body.syncItems)) {
        if (Array.isArray(body.deletedIds)) {
          body.deletedIds.forEach((dId) => memoryDeletedIds.add(String(dId)));
        }
        const map = new Map();
        for (const r of [...memoryReviews, ...body.syncItems]) {
          if (
            r &&
            r.id &&
            r.text &&
            !r.isDefault &&
            !memoryDeletedIds.has(String(r.id))
          ) {
            map.set(String(r.id), r);
          }
        }
        memoryReviews = Array.from(map.values())
          .sort(
            (a, b) =>
              new Date(b.created_at || 0).getTime() -
              new Date(a.created_at || 0).getTime()
          )
          .slice(0, 200);

        const rpc = await callSupabaseRpc("hs_reviews_op", {
          p_op: "sync",
          p_payload: {
            syncItems: memoryReviews.slice(0, 50),
            deletedIds: Array.from(memoryDeletedIds),
          },
        });
        if (rpc.ok && rpc.data) {
          applyRpcReviewsToCache(rpc.data);
        } else {
          saveReviews();
        }

        return res.status(200).json({
          success: true,
          items: memoryReviews.slice(0, 50),
          deletedIds: Array.from(memoryDeletedIds),
          storage: rpc.ok ? "supabase" : "tmp_fallback",
        });
      }

      const text = String(body.text || "").trim();
      const rating = Math.min(5, Math.max(1, Number(body.rating) || 5));

      if (!text || text.length < 2) {
        return res.status(400).json({ error: "후기 내용을 입력해주세요." });
      }

      const newReview = {
        id: body.id
          ? String(body.id)
          : `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        text: text.slice(0, 500),
        author: String(body.author || "HeartSync 사용자")
          .trim()
          .slice(0, 50),
        rating,
        tags: Array.isArray(body.tags) ? body.tags.slice(0, 6) : [],
        created_at: body.created_at || new Date().toISOString(),
        isDefault: false,
      };

      memoryDeletedIds.delete(String(newReview.id));
      memoryReviews = [
        newReview,
        ...memoryReviews.filter(
          (r) =>
            r.id !== newReview.id && !memoryDeletedIds.has(String(r.id))
        ),
      ].slice(0, 200);

      const rpc = await callSupabaseRpc("hs_reviews_op", {
        p_op: "create",
        p_payload: { review: newReview },
      });
      if (rpc.ok && rpc.data) {
        applyRpcReviewsToCache(rpc.data);
      } else {
        saveReviews();
      }

      return res.status(200).json({
        success: true,
        review: newReview,
        items: memoryReviews.slice(0, 50),
        deletedIds: Array.from(memoryDeletedIds),
        storage: rpc.ok ? "supabase" : "tmp_fallback",
      });
    } catch (err) {
      return res.status(500).json({ error: String(err?.message || err) });
    }
  }

  if (req.method === "DELETE") {
    try {
      const body =
        typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      const id = String(body.id || req.query?.id || "");
      let storage = "tmp_fallback";
      if (id) {
        memoryDeletedIds.add(id);
        memoryReviews = memoryReviews.filter((r) => String(r.id) !== id);
        const rpc = await callSupabaseRpc("hs_reviews_op", {
          p_op: "remove",
          p_payload: { id },
        });
        if (rpc.ok && rpc.data) {
          storage = "supabase";
          applyRpcReviewsToCache(rpc.data);
        } else {
          saveReviews();
        }
      }
      return res.status(200).json({
        success: true,
        items: memoryReviews.slice(0, 50),
        deletedIds: Array.from(memoryDeletedIds),
        storage,
      });
    } catch (err) {
      return res.status(500).json({ error: String(err?.message || err) });
    }
  }

  return res.status(405).json({ error: "Method Not Allowed" });
}
