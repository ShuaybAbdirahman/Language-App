-- ============================================================================
-- LinguaMaster Online Academy — Production Supabase PostgreSQL Schema
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe & idempotent: can be re-run without breaking existing data.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Shared Helpers
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_platform_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    LOWER(COALESCE(auth.jwt() ->> 'email', '')) = 'engshuaybabdirahman@gmail.com'
    AND COALESCE((auth.jwt() ->> 'email_verified')::BOOLEAN, FALSE) = TRUE;
$$;

-- ----------------------------------------------------------------------------
-- 2. Platform Configuration ($3.00/mo Single Pro Plan & Quotas)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_config (
  config_id TEXT PRIMARY KEY DEFAULT 'pricing',
  monthly_price_usd NUMERIC(10, 2) NOT NULL DEFAULT 3.00 CHECK (monthly_price_usd > 0),
  annual_price_usd NUMERIC(10, 2) NOT NULL DEFAULT 50.00 CHECK (annual_price_usd > 0),
  lifetime_price_usd NUMERIC(10, 2) NOT NULL DEFAULT 120.00 CHECK (lifetime_price_usd > 0),
  free_daily_ai_limit INTEGER NOT NULL DEFAULT 10 CHECK (free_daily_ai_limit >= 0),
  pro_daily_ai_limit INTEGER NOT NULL DEFAULT 250 CHECK (pro_daily_ai_limit >= 0),
  updated_by TEXT NOT NULL DEFAULT 'engshuaybabdirahman@gmail.com',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. Student Profiles & Membership Entitlements
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT 'Learner',
  english_level TEXT NOT NULL DEFAULT 'A1' CHECK (english_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  selected_track TEXT NOT NULL DEFAULT 'beginner' CHECK (selected_track IN ('beginner', 'intermediate', 'advanced')),
  subscription_tier TEXT NOT NULL DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro')),
  subscription_plan TEXT NOT NULL DEFAULT 'free' CHECK (subscription_plan IN ('free', 'monthly', 'annual', 'lifetime')),
  subscription_status TEXT NOT NULL DEFAULT 'active' CHECK (subscription_status IN ('active', 'canceled', 'expired', 'refunded')),
  payment_provider TEXT NOT NULL DEFAULT 'none' CHECK (payment_provider IN ('none', 'apple_iap', 'google_play', 'revenuecat', 'stripe', 'waafipay_somali', 'admin_grant')),
  external_ref TEXT NOT NULL DEFAULT '',
  streak_days INTEGER NOT NULL DEFAULT 1 CHECK (streak_days >= 0),
  total_study_minutes INTEGER NOT NULL DEFAULT 0 CHECK (total_study_minutes >= 0),
  lessons_completed_count INTEGER NOT NULL DEFAULT 0 CHECK (lessons_completed_count >= 0),
  vocabulary_learned_count INTEGER NOT NULL DEFAULT 0 CHECK (vocabulary_learned_count >= 0),
  average_test_score NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (average_test_score >= 0 AND average_test_score <= 100),
  xp_points INTEGER NOT NULL DEFAULT 0 CHECK (xp_points >= 0),
  badges JSONB NOT NULL DEFAULT '[]'::JSONB,
  completed_roadmap_step_ids JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. Lesson & Vocabulary Progress
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lesson_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  cefr_level TEXT NOT NULL CHECK (cefr_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  quiz_score NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (quiz_score >= 0 AND quiz_score <= 100),
  writing_score NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (writing_score >= 0 AND writing_score <= 100),
  writing_submission TEXT NOT NULL DEFAULT '',
  ai_feedback TEXT NOT NULL DEFAULT '',
  offline_saved BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT lesson_progress_user_lesson_unique UNIQUE (user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS public.vocab_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  word_id TEXT NOT NULL,
  mastery INTEGER NOT NULL DEFAULT 0 CHECK (mastery >= 0 AND mastery <= 100),
  review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vocab_progress_user_word_unique UNIQUE (user_id, word_id)
);

-- ----------------------------------------------------------------------------
-- 5. Owner-Published English Lessons
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.catalog_lessons (
  lesson_id TEXT PRIMARY KEY,
  language TEXT NOT NULL DEFAULT 'english' CHECK (language = 'english'),
  cefr_level TEXT NOT NULL CHECK (cefr_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  stage_order INTEGER NOT NULL DEFAULT 1 CHECK (stage_order >= 1),
  duration_minutes INTEGER NOT NULL DEFAULT 15 CHECK (duration_minutes >= 1),
  pro_only BOOLEAN NOT NULL DEFAULT TRUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  grammar_topic TEXT NOT NULL DEFAULT '',
  grammar_summary TEXT NOT NULL DEFAULT '',
  example_sentence TEXT NOT NULL DEFAULT '',
  somali_translation TEXT NOT NULL DEFAULT '',
  vocabulary_items JSONB NOT NULL DEFAULT '[]'::JSONB,
  quiz_questions JSONB NOT NULL DEFAULT '[]'::JSONB,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. Smart EVC Security Vault: Intents, Requests & Anti-Spam Strikes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evc_payment_intents (
  intent_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_email TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL DEFAULT 'monthly' CHECK (plan = 'monthly'),
  amount_usd NUMERIC(10, 2) NOT NULL DEFAULT 3.00 CHECK (amount_usd > 0),
  sender_phone TEXT NOT NULL,
  payment_tag TEXT NOT NULL,
  masked_merchant_phone TEXT NOT NULL,
  nonce TEXT,
  reveal_count INTEGER NOT NULL DEFAULT 0 CHECK (reveal_count >= 0),
  consumed BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.evc_payment_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_email TEXT NOT NULL DEFAULT '',
  user_name TEXT NOT NULL DEFAULT 'Student',
  plan TEXT NOT NULL DEFAULT 'monthly' CHECK (plan IN ('monthly', 'annual')),
  amount_usd NUMERIC(10, 2) NOT NULL DEFAULT 3.00 CHECK (amount_usd > 0),
  sender_phone TEXT NOT NULL,
  transaction_ref TEXT NOT NULL,
  core_receipt_digits TEXT NOT NULL DEFAULT '',
  payment_tag TEXT NOT NULL DEFAULT '',
  merchant_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  risk_level TEXT NOT NULL DEFAULT 'trusted' CHECK (risk_level IN ('trusted', 'review', 'flagged')),
  prior_rejections INTEGER NOT NULL DEFAULT 0 CHECK (prior_rejections >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce strict anti-spam constraints right inside Postgres
CREATE UNIQUE INDEX IF NOT EXISTS idx_evc_one_pending_per_user
  ON public.evc_payment_requests (user_id)
  WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS idx_evc_one_pending_per_phone
  ON public.evc_payment_requests (sender_phone)
  WHERE status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS idx_evc_unique_active_tx_ref
  ON public.evc_payment_requests (transaction_ref)
  WHERE status IN ('pending', 'approved');

CREATE UNIQUE INDEX IF NOT EXISTS idx_evc_unique_active_core_digits
  ON public.evc_payment_requests (core_receipt_digits)
  WHERE LENGTH(core_receipt_digits) >= 5 AND status IN ('pending', 'approved');

CREATE TABLE IF NOT EXISTS public.evc_security_strikes (
  strike_key TEXT PRIMARY KEY,
  strike_count INTEGER NOT NULL DEFAULT 0 CHECK (strike_count >= 0),
  last_strike_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. Verified Revenue Transactions, Announcements, Certificates & Admin Roles
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_email TEXT NOT NULL DEFAULT '',
  user_name TEXT NOT NULL DEFAULT 'Student',
  plan TEXT NOT NULL DEFAULT 'monthly' CHECK (plan IN ('free', 'monthly', 'annual', 'lifetime')),
  provider TEXT NOT NULL DEFAULT 'waafipay_somali',
  amount_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'succeeded' CHECK (status IN ('succeeded', 'failed', 'refunded', 'canceled')),
  external_ref TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  announcement_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'course' CHECK (category IN ('course', 'exam', 'community', 'billing')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  author_email TEXT NOT NULL DEFAULT 'engshuaybabdirahman@gmail.com',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.certificates (
  cert_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  cefr_level TEXT NOT NULL CHECK (cefr_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  final_score NUMERIC(5, 2) NOT NULL CHECK (final_score >= 0 AND final_score <= 100),
  issuer TEXT NOT NULL DEFAULT 'LinguaMaster Online Academy',
  accredited BOOLEAN NOT NULL DEFAULT FALSE,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_roles (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'content_editor', 'moderator', 'finance_admin')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. Performance Indexes & updated_at Triggers
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_tier ON public.profiles (subscription_tier, subscription_status);
CREATE INDEX IF NOT EXISTS idx_lesson_progress_user ON public.lesson_progress (user_id);
CREATE INDEX IF NOT EXISTS idx_vocab_progress_user ON public.vocab_progress (user_id);
CREATE INDEX IF NOT EXISTS idx_catalog_lessons_level ON public.catalog_lessons (cefr_level, active);
CREATE INDEX IF NOT EXISTS idx_evc_requests_status_created ON public.evc_payment_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_created ON public.transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_certificates_user ON public.certificates (user_id);

DROP TRIGGER IF EXISTS trg_platform_config_updated_at ON public.platform_config;
CREATE TRIGGER trg_platform_config_updated_at
  BEFORE UPDATE ON public.platform_config
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_lesson_progress_updated_at ON public.lesson_progress;
CREATE TRIGGER trg_lesson_progress_updated_at
  BEFORE UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_vocab_progress_updated_at ON public.vocab_progress;
CREATE TRIGGER trg_vocab_progress_updated_at
  BEFORE UPDATE ON public.vocab_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_catalog_lessons_updated_at ON public.catalog_lessons;
CREATE TRIGGER trg_catalog_lessons_updated_at
  BEFORE UPDATE ON public.catalog_lessons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_evc_requests_updated_at ON public.evc_payment_requests;
CREATE TRIGGER trg_evc_requests_updated_at
  BEFORE UPDATE ON public.evc_payment_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_evc_strikes_updated_at ON public.evc_security_strikes;
CREATE TRIGGER trg_evc_strikes_updated_at
  BEFORE UPDATE ON public.evc_security_strikes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON public.transactions;
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Strict Row Level Security (RLS) on Every Table
-- Note: Backend server uses SUPABASE_SERVICE_ROLE_KEY (never exposed to browser).
-- ----------------------------------------------------------------------------
ALTER TABLE public.platform_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocab_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evc_payment_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evc_payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evc_security_strikes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;

-- Public read-only catalog, pricing, announcements
DROP POLICY IF EXISTS "Public read pricing config" ON public.platform_config;
CREATE POLICY "Public read pricing config"
  ON public.platform_config FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Owner manage pricing config" ON public.platform_config;
CREATE POLICY "Owner manage pricing config"
  ON public.platform_config FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "Public read active lessons" ON public.catalog_lessons;
CREATE POLICY "Public read active lessons"
  ON public.catalog_lessons FOR SELECT
  TO anon, authenticated
  USING (active = true OR public.is_platform_owner());

DROP POLICY IF EXISTS "Owner manage catalog lessons" ON public.catalog_lessons;
CREATE POLICY "Owner manage catalog lessons"
  ON public.catalog_lessons FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "Public read active announcements" ON public.announcements;
CREATE POLICY "Public read active announcements"
  ON public.announcements FOR SELECT
  TO anon, authenticated
  USING (active = true OR public.is_platform_owner());

DROP POLICY IF EXISTS "Owner manage announcements" ON public.announcements;
CREATE POLICY "Owner manage announcements"
  ON public.announcements FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

-- Profiles: users read own row; Pro tier upgrades strictly controlled server-side / Owner only
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid()::TEXT = uid OR public.is_platform_owner());

DROP POLICY IF EXISTS "Users insert own free profile" ON public.profiles;
CREATE POLICY "Users insert own free profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid()::TEXT = uid AND subscription_tier = 'free' AND subscription_plan = 'free');

DROP POLICY IF EXISTS "Owner update profiles" ON public.profiles;
CREATE POLICY "Owner update profiles"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

-- Lesson & Vocab Progress: strictly user's own rows
DROP POLICY IF EXISTS "Users manage own lesson progress" ON public.lesson_progress;
CREATE POLICY "Users manage own lesson progress"
  ON public.lesson_progress FOR ALL
  TO authenticated
  USING (auth.uid()::TEXT = user_id OR public.is_platform_owner())
  WITH CHECK (auth.uid()::TEXT = user_id OR public.is_platform_owner());

DROP POLICY IF EXISTS "Users manage own vocab progress" ON public.vocab_progress;
CREATE POLICY "Users manage own vocab progress"
  ON public.vocab_progress FOR ALL
  TO authenticated
  USING (auth.uid()::TEXT = user_id OR public.is_platform_owner())
  WITH CHECK (auth.uid()::TEXT = user_id OR public.is_platform_owner());

-- EVC Vault, Strikes, Transactions & Admin Roles: zero anonymous exposure; Owner / Service Role only
DROP POLICY IF EXISTS "Users read own evc requests" ON public.evc_payment_requests;
CREATE POLICY "Users read own evc requests"
  ON public.evc_payment_requests FOR SELECT
  TO authenticated
  USING (auth.uid()::TEXT = user_id OR public.is_platform_owner());

DROP POLICY IF EXISTS "Owner manage evc requests" ON public.evc_payment_requests;
CREATE POLICY "Owner manage evc requests"
  ON public.evc_payment_requests FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "Users read own transactions" ON public.transactions;
CREATE POLICY "Users read own transactions"
  ON public.transactions FOR SELECT
  TO authenticated
  USING (auth.uid()::TEXT = user_id OR public.is_platform_owner());

DROP POLICY IF EXISTS "Owner manage transactions" ON public.transactions;
CREATE POLICY "Owner manage transactions"
  ON public.transactions FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "Owner manage evc intents" ON public.evc_payment_intents;
CREATE POLICY "Owner manage evc intents"
  ON public.evc_payment_intents FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "Owner manage security strikes" ON public.evc_security_strikes;
CREATE POLICY "Owner manage security strikes"
  ON public.evc_security_strikes FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "Users read own certificates" ON public.certificates;
CREATE POLICY "Users read own certificates"
  ON public.certificates FOR SELECT
  TO authenticated
  USING (auth.uid()::TEXT = user_id OR public.is_platform_owner());

DROP POLICY IF EXISTS "Owner manage certificates" ON public.certificates;
CREATE POLICY "Owner manage certificates"
  ON public.certificates FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

DROP POLICY IF EXISTS "Owner manage admin roles" ON public.admin_roles;
CREATE POLICY "Owner manage admin roles"
  ON public.admin_roles FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

-- ----------------------------------------------------------------------------
-- 10. Initial Seed Rows (Safe Idempotent Defaults)
-- ----------------------------------------------------------------------------
INSERT INTO public.platform_config (
  config_id,
  monthly_price_usd,
  annual_price_usd,
  lifetime_price_usd,
  free_daily_ai_limit,
  pro_daily_ai_limit,
  updated_by
)
VALUES ('pricing', 3.00, 50.00, 120.00, 10, 250, 'engshuaybabdirahman@gmail.com')
ON CONFLICT (config_id) DO NOTHING;

INSERT INTO public.announcements (
  announcement_id,
  title,
  body,
  category,
  active,
  author_email
)
VALUES (
  'ann_somali_billing',
  'LinguaMaster Pro · $3.00/Month via Verified EVC Plus Vault',
  'Upgrade in LinguaMaster Pro for $3.00/month with 3-step EVC Plus Security Vault protection, or reach WhatsApp Support at +252 610 999 089.',
  'billing',
  TRUE,
  'engshuaybabdirahman@gmail.com'
)
ON CONFLICT (announcement_id) DO NOTHING;
