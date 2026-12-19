/**
 * Contrato de tipos TypeScript alinhado ao schema PostgreSQL/Supabase da rede social "K".
 * Todos os módulos (Backend, Feed, Social, Stories, Directs, Lives) devem importar daqui.
 */

export type MediaType = 'image' | 'video';
export type StoryAudience = 'public' | 'close_friends';
export type StoryVisualFilter = 'none' | 'warm' | 'cool' | 'violet' | 'rose' | 'sunset' | 'mint' | 'night';
export type StoryOverlayKind = 'sticker' | 'mention' | 'spotify_link';
export type LiveStatus = 'live' | 'ended';
export type PostType = 'media' | 'text' | 'thread' | 'quote' | 'poll' | 'discussion' | 'short_video';
export type CommunityRole = 'member' | 'moderator';
export type SubscriptionStatus = 'active' | 'canceled' | 'past_due';
export type ReportTargetType = 'post' | 'comment' | 'profile' | 'community' | 'poll' | 'live';
export type ProfileReportCategory =
  | 'adult_content'
  | 'pornography'
  | 'minor_safety'
  | 'bullying_harassment'
  | 'hate_speech_racism'
  | 'violence_threats'
  | 'scam_spam'
  | 'impersonation'
  | 'self_harm_risk'
  | 'other';

export interface Profile {
  id: string; // uuid (auth.users.id)
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  website: string | null;
  is_verified: boolean;
  followers_count: number;
  following_count: number;
  posts_count: number;
  created_at: string;
  updated_at: string;
  is_admin?: boolean;
  profile_completed?: boolean;
}

export interface Post {
  id: string;
  user_id: string;
  caption: string | null;
  location: string | null;
  likes_count: number;
  comments_count: number;
  is_archived: boolean;
  is_close_friends?: boolean;
  post_type?: PostType;
  community_id?: string | null;
  created_at: string;
  updated_at: string;
  // Relações opcionais populadas via select/join
  author?: Profile;
  media?: PostMedia[];
  liked_by_me?: boolean;
  bookmarked_by_me?: boolean;
  social?: PostSocialData;
}

export interface PostSocialData {
  poll?: { id: string; question: string; options: PollOption[]; selected_option_index?: number };
  citation?: { post: Post | null };
  thread?: { position: number; total?: number };
  reposted_by_me?: boolean;
}

export interface PostMedia {
  id: string;
  post_id: string;
  media_url: string;
  media_type: MediaType;
  thumbnail_url: string | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  /** Ordem do item no carrossel (0, 1, 2...) */
  order_index: number;
  created_at: string;
}

export interface Like {
  id: string;
  post_id: string;
  user_id: string;
  created_at: string;
  user?: Profile;
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  updated_at: string;
  author?: Profile;
}

export interface Follow {
  follower_id: string;
  following_id: string;
  created_at: string;
  follower?: Profile;
  following?: Profile;
}

export interface Block {
  blocker_id: string;
  blocked_id: string;
  created_at: string;
  blocked?: Profile;
}

export interface CloseFriend {
  user_id: string;
  friend_id: string;
  created_at: string;
  friend?: Profile;
}

export interface Story {
  id: string;
  user_id: string;
  /** Mídia principal (compatibilidade); stories podem ter múltiplas mídias via `media`. */
  media_url: string | null;
  /** Caminho de Storage privado; media_url pode conter signed URL apenas em memória. */
  media_path?: string | null;
  media_type: MediaType | null;
  visual_filter?: StoryVisualFilter;
  overlays?: StoryOverlay[];
  caption: string | null;
  audience: StoryAudience;
  expires_at: string;
  created_at: string;
  author?: Profile;
  viewed_by_me?: boolean;
  views_count?: number;
  /** Múltiplas mídias da story (grade, foto + vídeo, etc.). */
  media?: StoryMedia[];
}

export interface StoryOverlay {
  id: string;
  kind: StoryOverlayKind;
  text: string;
  x: number;
  y: number;
  target_user_id?: string | null;
  href?: string | null;
}

export interface StoryMedia {
  id: string;
  story_id: string;
  media_url: string;
  media_type: MediaType;
  order_index: number;
  created_at: string;
}

export interface StoryView {
  story_id: string;
  viewer_id: string;
  viewed_at: string;
  viewer?: Profile;
}

export interface Conversation {
  id: string;
  participant_one_id: string;
  participant_two_id: string;
  last_message_text: string | null;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
  participant_one?: Profile;
  participant_two?: Profile;
  other_participant?: Profile;
  unread_count?: number;
}

export interface DirectMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  media_url: string | null;
  media_type: MediaType | null;
  read_at: string | null;
  created_at: string;
  sender?: Profile;
}

export interface LiveStream {
  id: string;
  host_id: string;
  title: string;
  status: LiveStatus;
  viewer_count: number;
  started_at: string;
  ended_at: string | null;
  host?: Profile;
}

export interface LiveComment {
  id: string;
  live_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author?: Profile;
}

// ----------------------------------------------------------------------------
// K Social — formatos avançados
// ----------------------------------------------------------------------------
export interface PostThread {
  id: string;
  root_post_id: string;
  child_post_id: string;
  position: number;
  created_at: string;
}

export interface PostCitation {
  id: string;
  source_post_id: string;
  quoted_post_id: string;
  user_id: string;
  comment: string | null;
  created_at: string;
}

export interface Repost {
  id: string;
  original_post_id: string;
  user_id: string;
  created_at: string;
}

export interface PollOption {
  id: string;
  text: string;
}

export interface Poll {
  id: string;
  post_id: string;
  question: string;
  options: PollOption[];
  created_at: string;
}

export interface PollVote {
  id: string;
  poll_id: string;
  user_id: string;
  option_index: number;
  created_at: string;
}

// ----------------------------------------------------------------------------
// K Communities
// ----------------------------------------------------------------------------
export interface Community {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  is_private: boolean;
  created_at: string;
}

export interface CommunityMember {
  id: string;
  community_id: string;
  user_id: string;
  role: CommunityRole;
  created_at: string;
}

// ----------------------------------------------------------------------------
// Radar
// ----------------------------------------------------------------------------
export interface RadarPreference {
  id: string;
  user_id: string;
  location_opt_out: boolean;
  nearby_opt_in: boolean;
  created_at: string;
}

export interface UserInterest {
  id: string;
  user_id: string;
  interest: string;
  created_at: string;
}

// ----------------------------------------------------------------------------
// K Plus (assinaturas e efeitos/banner premium)
// ----------------------------------------------------------------------------
export interface Plan {
  id: string;
  name: string;
  price: number;
  currency: string;
  cycle: 'monthly' | 'annual';
  is_kplus: boolean;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan: string;
  status: SubscriptionStatus;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
}

export interface KPlusEffect {
  id: string;
  user_id: string;
  effect: string;
  payload: Record<string, unknown> | null;
  created_at: string;
}

export interface ProfileBanner {
  id: string;
  user_id: string;
  media_url: string;
  media_type: MediaType;
  loop: boolean;
  muted: boolean;
  style: Record<string, unknown> | null;
  created_at: string;
}

// ----------------------------------------------------------------------------
// Admin growth: masters, vendas, lives ao vivo, gateway Paradise Pay (PIX),
// super fans e stickers de criador
// ----------------------------------------------------------------------------
export interface PaymentGateway {
  id: string;
  provider: string;
  method: 'pix' | 'card' | 'crypto';
  is_enabled: boolean;
  site_name: string;
  support_email: string | null;
  checkout_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreatorSticker {
  id: string;
  creator_id: string;
  name: string;
  icon_url: string | null;
  created_at: string;
}

export interface SuperFan {
  id: string;
  creator_id: string;
  fan_id: string;
  created_at: string;
}

export interface SuperFanContent {
  id: string;
  creator_id: string;
  fan_id: string;
  media_url: string;
  media_type: 'image' | 'video';
  created_at: string;
}

export interface AdminMaster {
  id: string;
  username: string;
  display_name: string;
}

export interface AdminSalesReport {
  total_subscriptions: number;
  active_subscriptions: number;
  active_by_plan: Record<string, number>;
  total_revenue: number;
}

export interface AdminLiveSummary {
  live_count: number;
  participant_count: number;
}

// ----------------------------------------------------------------------------
// Denúncias (admin/moderação)
// ----------------------------------------------------------------------------
export interface Report {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string | null;
  reason: string | null;
  reason_category?: ProfileReportCategory | null;
  review_status?: 'pending' | 'actioned' | 'dismissed';
  review_note?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

// ----------------------------------------------------------------------------
// Notificações (tabela notifications - migration 002)
// ----------------------------------------------------------------------------
export interface Notification {
  id: string;
  recipient_id: string;
  actor_id: string;
  type: 'like' | 'comment' | 'follow' | 'message';
  post_id: string | null;
  direct_message_id: string | null;
  created_at: string;
  read_at: string | null;
  actor?: Profile;
  post?: Post;
  direct_message?: DirectMessage;
}
