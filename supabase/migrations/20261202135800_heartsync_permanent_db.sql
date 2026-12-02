-- HeartSync Permanent PostgreSQL Schema, RLS Policies & RPC Functions
-- Target Region: ap-northeast-2 (Seoul)
-- Strictly isolated under public.heartsync_* and heartsync_internal.*

CREATE SCHEMA IF NOT EXISTS heartsync_internal;
REVOKE ALL ON SCHEMA heartsync_internal FROM PUBLIC;
GRANT USAGE ON SCHEMA heartsync_internal TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.heartsync_users (
  user_key text PRIMARY KEY,
  user_id text,
  profile_name text,
  orders jsonb NOT NULL DEFAULT '[]'::jsonb,
  active_plan jsonb,
  claimed_gift_ticket_id text,
  deleted_diagnosis_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_owner boolean NOT NULL DEFAULT false,
  withdrawn_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.heartsync_diagnoses (
  id text PRIMARY KEY,
  user_key text NOT NULL,
  author_name text,
  answers jsonb,
  scores jsonb,
  total_score integer NOT NULL DEFAULT 0,
  ai_report text,
  gift_ticket_id text,
  created_at text,
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_deleted boolean NOT NULL DEFAULT false,
  saved_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.heartsync_gift_tickets (
  ticket_id text PRIMARY KEY,
  sender_name text,
  recipient_name text,
  recipient_phone text,
  love_letter text,
  plan_type text,
  plan_name text,
  amount integer,
  method text,
  buyer_user_key text,
  status text NOT NULL DEFAULT 'ACTIVE',
  diagnoses jsonb NOT NULL DEFAULT '[]'::jsonb,
  ticket_created_at text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.heartsync_reviews (
  id text PRIMARY KEY,
  author text NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text text NOT NULL,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.heartsync_app_state (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.heartsync_alimtalk_subs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone text NOT NULL,
  partner_name text,
  preferred_time text,
  latest_score integer,
  topic text,
  question text,
  live_scheduled_count integer NOT NULL DEFAULT 0,
  scheduled_results jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_heartsync_users_claimed_ticket
  ON public.heartsync_users (claimed_gift_ticket_id)
  WHERE claimed_gift_ticket_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_heartsync_users_is_owner
  ON public.heartsync_users (is_owner)
  WHERE is_owner = true;

CREATE INDEX IF NOT EXISTS idx_heartsync_diagnoses_user_saved
  ON public.heartsync_diagnoses (user_key, saved_at DESC);

CREATE INDEX IF NOT EXISTS idx_heartsync_diagnoses_active_user
  ON public.heartsync_diagnoses (user_key, is_deleted, saved_at DESC);

CREATE INDEX IF NOT EXISTS idx_heartsync_diagnoses_gift_ticket
  ON public.heartsync_diagnoses (gift_ticket_id)
  WHERE gift_ticket_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_heartsync_gift_tickets_buyer
  ON public.heartsync_gift_tickets (buyer_user_key)
  WHERE buyer_user_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_heartsync_reviews_active_created
  ON public.heartsync_reviews (is_deleted, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_heartsync_alimtalk_subs_created
  ON public.heartsync_alimtalk_subs (created_at DESC);

ALTER TABLE public.heartsync_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.heartsync_diagnoses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.heartsync_gift_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.heartsync_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.heartsync_app_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.heartsync_alimtalk_subs ENABLE ROW LEVEL SECURITY;
