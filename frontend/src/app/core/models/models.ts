export type Availability = 0 | 1;
/** 0 en attente · 1 accepté · 2 refusé · 3 travaux en cours · 4 terminé · 5 annulé par l'artisan */
export type QuoteStatus = 0 | 1 | 2 | 3 | 4 | 5;
/** 0 message · 1 devis · 2 avis · 3 abonné · 4 vérification · 5 mention · 6 demande de travaux · 7 rendez-vous · 8 réaction/commentaire/partage · 9 modération · 10 message de l'administration · 11 aide */
export type NotificationType = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
/** 0 J'aime · 1 J'adore · 2 Bravo · 3 Haha · 4 Wouah · 5 Triste */
export type ReactionType = 0 | 1 | 2 | 3 | 4 | 5;
/** 0 publication · 1 utilisateur · 2 commentaire */
export type ReportTargetType = 0 | 1 | 2 | 3;
/** Vu par l'administration : aussi les demandes de travaux (4) et les stories (5), signalées automatiquement. */
export type AdminReportTargetType = ReportTargetType | 4 | 5;

export interface AuthResponse {
  token: string;
  expiresAt: string;
  userId: string;
  fullName: string;
  email: string;
  roles: string[];
  avatarUrl?: string | null;
}

export interface Trade { id: number; name: string; slug: string; }
/** Compte vu par l'administrateur. */
export interface AdminUser {
  id: string; fullName: string; email?: string | null; phoneNumber?: string | null; avatarUrl?: string | null; cityName?: string | null;
  roles: string[]; createdAt: string; lastSeenAt?: string | null;
  isSuspended: boolean; suspendedAt?: string | null; suspensionReason?: string | null; suspendedByName?: string | null;
  /** Fin de la suspension (absente : sans fin). */
  suspendedUntil?: string | null; featuredUntil?: string | null;
}
/** Ligne de la liste des comptes. */
export interface AdminUserRow extends AdminUser {
  governorate?: string | null; trades: string[]; isVerified: boolean; rating: number; reviewsCount: number;
  postsCount: number; listingsCount: number; openReportsCount: number; warningsCount: number;
}
export interface AdminKpi { total: number; added: number; previous: number; }
export interface AdminGovernorate { name: string; artisans: number; clients: number; listings: number; jobRequests: number; acceptedQuotes: number; }
export interface AdminWeek { from: string; signUps: number; jobRequests: number; listings: number; quotes: number; }
export interface AdminDashboard {
  days: number; artisans: AdminKpi; clients: AdminKpi; listings: AdminKpi; jobRequests: AdminKpi; acceptedQuotes: AdminKpi;
  openReports: number; oldestReportAt?: string | null; pendingVerifications: number; reportedListings: number;
  governorates: AdminGovernorate[]; weeks: AdminWeek[]; trades: { trade: string; count: number }[];
}
export interface AdminListing {
  id: string; title: string; price: number; photo: string; category: number; status: ListingStatus; city: string; governorate: string;
  sellerId: string; sellerName: string; createdAt: string; reports: number; withdrawnAt?: string | null; withdrawalReason?: string | null;
}
export interface AdminListingsPage { total: number; all: number; reported: number; items: AdminListing[]; }
export type AdminListingState = 'All' | 'Online' | 'Reserved' | 'Sold' | 'Reported' | 'Withdrawn';
export interface AdminAction {
  id: string; adminId: string; adminName: string; kind: number; userId?: string | null; userName?: string | null;
  subject?: string | null; reason?: string | null; createdAt: string;
}
export interface AdminActionsPage { total: number; admins: { id: string; name: string }[]; items: AdminAction[]; }
export type AdminActionGroup = 'All' | 'Suspensions' | 'Warnings' | 'Verifications' | 'Contents' | 'Reports' | 'Settings';
export interface AdminUserReport {
  id: string; targetType: AdminReportTargetType; targetId: string; reason: string; details?: string | null; createdAt: string;
  status: 0 | 1 | 2; reporterName?: string | null; excerpt?: string | null;
}
export interface AdminUserSheet {
  user: AdminUser; isVerified: boolean; trades: string[]; rating: number; reviewsCount: number; postsCount: number; listingsCount: number;
  quotesCount: number; acceptedQuotesCount: number; jobRequestsCount: number; openReportsCount: number;
  reports: AdminUserReport[];
  posts: { id: string; text: string; photo?: string | null; createdAt: string; likes: number; comments: number }[];
  listings: AdminListing[];
  reviews: { id: string; client: string; rating: number; comment?: string | null; createdAt: string; isHidden: boolean; isReported: boolean }[];
  quotes: { id: string; title: string; total: number; status: number; createdAt: string; other: string }[];
  actions: AdminAction[];
}
/** Listes gérées par l'administrateur. */
export type CatalogKind = 'trades' | 'categories';
export interface AdminCatalogItem { id: number; name: string; nameAr?: string | null; icon?: string | null; isArchived: boolean; uses: number; }
export interface AdminBroadcast {
  id: string; title: string; body: string; role?: string | null; trade?: string | null; governorate?: string | null;
  recipients: number; adminName: string; createdAt: string;
}
export interface StaffMember { id: string; fullName: string; email?: string | null; avatarUrl?: string | null; role: 'Admin' | 'Moderator'; lastSeenAt?: string | null; }
/** kind : 0 insulte · 1 arnaque */
export interface BannedWord { id: number; text: string; kind: 0 | 1; }
/** Demande d'aide ; status : 0 en attente · 1 répondue · 2 fermée */
export interface SupportRequest {
  id: string; topic: number; status: 0 | 1 | 2; createdAt: string; updatedAt: string;
  messages: { id: string; fromStaff: boolean; body: string; createdAt: string; author?: string | null }[];
}
/** userId absent : personne sans compte, à qui répondre par e-mail. */
export interface AdminSupportRequest extends SupportRequest { userId?: string | null; name: string; email: string; }
export interface City { id: number; name: string; governorate: string; latitude: number; longitude: number; }

export interface ArtisanCard {
  userId: string;
  fullName: string;
  avatarUrl?: string;
  cityName?: string;
  trades: string[];
  averageRating: number;
  reviewsCount: number;
  isVerified: boolean;
  availability: Availability;
  acceptsUrgent?: boolean;
  /** Mis en avant par YedPro. */
  isFeatured?: boolean;
  /** Distance (km) depuis la position de recherche, à l'échelle de la ville. */
  distanceKm?: number | null;
  /** Position approximative pour la carte (jamais l'adresse). */
  lat?: number | null;
  lng?: number | null;
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  authorVerified: boolean;
  description: string;
  trade: string;
  city: string;
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  photos: string[];
  background?: string | null;
  sharesCount: number;
  myReaction: ReactionType | null;
  topReactions: ReactionType[];
  savedByMe: boolean;
  /** Publication d'origine si c'est un partage. */
  sharedPost?: SharedPost | null;
}

export interface SharedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  authorVerified: boolean;
  description: string;
  trade: string;
  city: string;
  createdAt: string;
  photos: string[];
  background?: string | null;
}

/** Hashtag sans « # » : forme de comparaison, forme affichée, nombre de publications. */
export interface HashtagInfo { tag: string; label: string; postsCount: number; }

export interface PostComment {
  id: string;
  userId: string;
  userName: string;
  userAvatarUrl?: string | null;
  body: string;
  createdAt: string;
  /** Commentaire auquel cette réponse est rattachée (absent = commentaire direct). */
  parentId?: string | null;
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  mediaUrl: string;
  caption?: string;
  createdAt: string;
  expiresAt: string;
}

export interface Review {
  id: string; clientId: string; clientName: string;
  rating: number; comment?: string; createdAt: string;
  /** Avis laissé après un devis accepté. */
  isVerified: boolean;
}

export interface ArtisanDetail extends ArtisanCard {
  cityId?: number | null;
  bio?: string;
  yearsExperience: number;
  portfolio: Post[];
  reviews: Review[];
  isFollowedByMe: boolean;
  followersCount: number;
  canReview: boolean;
  blockedByMe: boolean;
  phoneVerified: boolean;
  responseTimeLabel?: string | null;
  fastResponder: boolean;
  beforeAfter: PortfolioItem[];
}

/** Artisan suivi, affiché dans la liste « Contacts ». */
export interface Contact {
  userId: string;
  fullName: string;
  avatarUrl?: string;
  cityName?: string;
}

export interface Conversation {
  id: string; otherUserId: string; otherUserName: string;
  otherUserAvatarUrl?: string; lastMessage?: string;
  lastMessageAt: string; unreadCount: number;
  /** Blocage dans un sens ou dans l'autre. */
  isBlocked?: boolean;
  /** Je suis l'artisan de cette conversation (je crée les devis). */
  iAmArtisan?: boolean;
  /** L'interlocuteur a un profil public d'artisan. */
  otherIsArtisan?: boolean;
  /** Le dernier message est de moi (« Vous : … »), et il a été lu. */
  lastMessageMine?: boolean;
  lastMessageRead?: boolean;
}

export interface Message {
  id: string; conversationId: string; senderId: string;
  body: string; sentAt: string; readAt?: string;
  attachmentUrl?: string | null;
  attachmentType?: string | null; // "image" | "video" | "audio" | "location" | "call" | "post"
}

export interface QuoteLine { label: string; amount: number; quantity?: number; unit?: string | null; unitPrice?: number; }
export interface Quote {
  id: string; conversationId: string; artisanId: string;
  title: string; status: QuoteStatus;
  /** Total TTC (= HT si TVA à 0 %). */
  total: number;
  createdAt: string; lines: QuoteLine[];
  reference?: string | null;
  subTotal: number; vatRate: number; vatAmount: number;
  depositPercent: number; depositAmount: number;
  validUntil?: string | null; isExpired: boolean;
  notes?: string | null;
  respondedAt?: string | null; startedAt?: string | null; completedAt?: string | null;
  jobRequestId?: string | null;
  /** 1, puis +1 à chaque modification par l'artisan ; renvoyée avec la réponse du client. */
  version: number;
  revisedAt?: string | null;
}
/** Ancienne version d'un devis modifié. */
export interface QuoteRevision {
  version: number; issuedAt: string; title: string; subTotal: number; vatRate: number; total: number;
  depositPercent: number; validUntil?: string | null; notes?: string | null; lines: QuoteLine[];
}
export interface QuoteDocument {
  quote: Quote;
  artisanName: string; artisanCity?: string | null; artisanPhone?: string | null; artisanEmail?: string | null;
  artisanTrades: string[]; artisanVerified: boolean;
  clientName: string; clientCity?: string | null;
}

/** 0 ouverte · 1 attribuée · 2 clôturée */
export type JobRequestStatus = 0 | 1 | 2;
export interface JobResponse {
  artisanId: string; artisanName: string; artisanAvatarUrl?: string | null; artisanVerified: boolean;
  artisanRating: number; conversationId: string; createdAt: string;
}
export interface JobRequest {
  id: string; clientId: string; clientName: string; clientAvatarUrl?: string | null;
  tradeId: number; trade: string; cityId?: number | null; city?: string | null;
  title: string; description: string; budget?: number | null; isUrgent: boolean;
  preferredDate?: string | null; status: JobRequestStatus; createdAt: string;
  photos: string[]; responsesCount: number;
  isMine: boolean; respondedByMe: boolean; myConversationId?: string | null;
  assignedArtisanId?: string | null; responses?: JobResponse[] | null;
}

/** 0 neuf · 1 comme neuf · 2 bon état · 3 usé */
export type ListingCondition = 0 | 1 | 2 | 3;
/** 0 disponible · 1 réservé · 2 vendu */
export type ListingStatus = 0 | 1 | 2;
export interface ListingCard {
  id: string; title: string; price: number; previousPrice?: number | null; category: number;
  condition: ListingCondition; status: ListingStatus; city: string; photo: string; createdAt: string;
  saved: boolean; isMine: boolean; isWithdrawn?: boolean; withdrawalReason?: string | null;
}
export interface Listing {
  id: string; title: string; price: number; previousPrice?: number | null; category: number;
  condition: ListingCondition; status: ListingStatus; cityId: number; city: string; governorate: string;
  latitude: number; longitude: number; description?: string | null; photos: string[]; createdAt: string;
  seller: {
    id: string; name: string; avatarUrl?: string | null; isArtisan: boolean; isVerified: boolean;
    rating: number; reviewsCount: number; memberSince: string; activeListings: number;
  };
  isMine: boolean; saved: boolean; myConversationId?: string | null; isWithdrawn?: boolean; withdrawalReason?: string | null;
}
export interface NewListing {
  title: string; price: number; category: number; condition: ListingCondition; cityId: number;
  description: string | null; photos: string[];
}

export interface AvailabilitySlot { dayOfWeek: number; startMinute: number; endMinute: number; }
export interface FreeDay { date: string; slots: { startAt: string; label: string }[]; }
/** 0 demandé · 1 confirmé · 2 refusé · 3 annulé */
export type AppointmentStatus = 0 | 1 | 2 | 3;
export interface Appointment {
  id: string; artisanId: string; artisanName: string; artisanAvatarUrl?: string | null;
  clientId: string; clientName: string; clientAvatarUrl?: string | null;
  startAt: string; endAt: string; status: AppointmentStatus;
  note?: string | null; address?: string | null; createdAt: string; asArtisan: boolean;
}

export interface Dashboard {
  days: number;
  views: number; viewsPrev: number; viewsByDay: { day: string; count: number }[];
  contacts: number; contactsPrev: number;
  responseRate: number; medianResponseMinutes?: number | null; responseLabel?: string | null; fastResponder: boolean;
  quotesSent: number; quotesAccepted: number; quotesPending: number; quotesCompleted: number; revenue: number;
  averageRating: number; reviewsCount: number; followers: number; newFollowers: number;
  upcomingAppointments: number; pendingAppointments: number; openJobRequests: number;
  isVerified: boolean; phoneVerified: boolean;
}

export interface PortfolioItem { id: string; title: string; description?: string | null; beforeUrl: string; afterUrl: string; createdAt: string;
  /** Autres photos ou vidéos de chaque côté. */
  moreBefore: string[]; moreAfter: string[]; }

/** 0 CIN recto · 1 CIN verso · 2 patente · 3 autre */
export type DocumentType = 0 | 1 | 2 | 3;
/** 0 en attente · 1 validée · 2 refusée */
export type DocumentStatus = 0 | 1 | 2;
export interface VerificationDocument {
  id: string; type: DocumentType; status: DocumentStatus; originalName: string;
  contentType: string; size: number; uploadedAt: string; reviewNote?: string | null;
}
export interface VerificationStatus {
  phoneNumber?: string | null; phoneConfirmed: boolean; isArtisan: boolean; isVerified: boolean;
  documents: VerificationDocument[];
}
export interface VerificationQueueItem {
  userId: string; fullName: string; avatarUrl?: string | null; cityName?: string | null; trades: string[];
  phoneNumber?: string | null; phoneConfirmed: boolean; createdAt: string; documents: VerificationDocument[];
}

/** Appel entrant (signalisation via ChatHub). */
export interface IncomingCall {
  conversationId: string;
  kind: 'audio' | 'video';
  callerId: string;
  callerName: string;
  callerAvatarUrl?: string | null;
  callerConnectionId: string;
}

export interface Presence { userId: string; online: boolean; lastSeenAt?: string | null; }

export interface UserLite { id: string; fullName: string; avatarUrl?: string | null; isArtisan: boolean; }

export interface BlockedUser { id: string; fullName: string; avatarUrl?: string | null; blockedAt: string; }

export interface AdminReport {
  id: string; targetType: AdminReportTargetType; targetId: string;
  reason: string; details?: string | null; createdAt: string;
  /** Absents : signalé automatiquement (mot interdit). */
  reporterId?: string | null; reporterName?: string | null;
  targetUserId?: string | null; targetUserName?: string | null;
  excerpt?: string | null; sameTargetCount: number;
}

export interface AppNotification {
  id: string; type: NotificationType; title: string;
  body?: string; linkUrl?: string; isRead: boolean; createdAt: string;
}
