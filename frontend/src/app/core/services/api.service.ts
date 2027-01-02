import { Injectable } from '@angular/core';
import { HttpClient, HttpEventType, HttpParams } from '@angular/common/http';
import { from, map, retry, switchMap, tap, throwError, timeout, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AdminBroadcast, AdminCatalogItem, AdminSupportRequest, BannedWord, CatalogKind, StaffMember, SupportRequest,
  AdminActionGroup, AdminActionsPage, AdminDashboard, AdminListingsPage, AdminListingState, AdminUserRow, AdminUserSheet, ArtisanCard, ArtisanDetail, Contact, HashtagInfo, Post, PostComment, Story, Conversation, Message, Quote, QuoteRevision,
  QuoteLine, Review, AppNotification, Availability, ReactionType, ReportTargetType, Presence, UserLite,
  BlockedUser, AdminReport, QuoteDocument, JobRequest, AvailabilitySlot, FreeDay, Appointment, Dashboard,
  PortfolioItem, VerificationStatus, VerificationDocument, VerificationQueueItem, DocumentType, QuoteStatus,
  Listing, ListingCard, ListingStatus, NewListing
} from '../models/models';
import { background, markHandled } from '../http/api-error';
import { AVATAR_MAX, shrinkImage, shrinkImages } from './image-resize';

export interface ArtisanSearch {
  tradeId?: number; cityId?: number; governorate?: string; availability?: Availability; topRated?: boolean; q?: string;
  urgent?: boolean; lat?: number; lng?: number; radiusKm?: number; skip?: number; take?: number;
}
export interface NewQuote {
  title: string; lines: QuoteLine[]; vatRate: number; validDays: number; depositPercent: number;
  notes?: string; jobRequestId?: string | null;
}
export interface NewJobRequest {
  tradeId: number; cityId?: number | null; title: string; description: string; budget?: number | null;
  isUrgent: boolean; preferredDate?: string | null; photoUrls: string[];
}

export interface ReactResult { likesCount: number; liked: boolean; myReaction: ReactionType | null; topReactions: ReactionType[]; }

type CatalogInput = { name: string; nameAr: string; icon: string; isArchived: boolean };

@Injectable({ providedIn: 'root' })
export class ApiService {
  private api = environment.apiUrl;
  constructor(private http: HttpClient) {}

  searchArtisans(f: ArtisanSearch) {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(f)) {
      if (v === undefined || v === null || v === false || v === '') continue;
      p = p.set(k, v as any);
    }
    return this.http.get<ArtisanCard[]>(`${this.api}/artisans`, { params: p });
  }
  getArtisan(id: string) { return this.http.get<ArtisanDetail>(`${this.api}/artisans/${id}`); }
  updateProfile(id: string, dto: any) { return this.http.put(`${this.api}/artisans/${id}`, dto); }

  suggestions() { return this.http.get<ArtisanCard[]>(`${this.api}/artisans/suggestions`, { context: background() }); }
  following() { return this.http.get<Contact[]>(`${this.api}/artisans/following`, { context: background() }); }
  follow(artisanId: string) { return this.http.post(`${this.api}/artisans/${artisanId}/follow`, {}); }
  unfollow(artisanId: string) { return this.http.delete(`${this.api}/artisans/${artisanId}/follow`); }

  feed(f: { tradeId?: number; cityId?: number; governorate?: string; hashtag?: string; page?: number; size?: number }) {
    let p = new HttpParams();
    if (f.hashtag) p = p.set('hashtag', f.hashtag);
    if (f.tradeId != null) p = p.set('tradeId', f.tradeId);
    if (f.cityId != null) p = p.set('cityId', f.cityId);
    else if (f.governorate) p = p.set('governorate', f.governorate);
    if (f.page) p = p.set('page', f.page);
    if (f.size) p = p.set('size', f.size);
    return this.http.get<Post[]>(`${this.api}/posts`, { params: p });
  }
  /** Relais d'appel (TURN) réglé sur le serveur ; liste vide s'il n'y en a pas. */
  iceServers() { return this.http.get<RTCIceServer[]>(`${this.api}/calls/ice-servers`, { context: background() }); }
  /** Les plus utilisés en ce moment, ou ceux qui commencent par `q`. */
  hashtags(q = '') { return this.http.get<HashtagInfo[]>(`${this.api}/hashtags`, { params: q ? { q } : {}, context: background() }); }
  hashtag(tag: string) { return this.http.get<HashtagInfo>(`${this.api}/hashtags/${encodeURIComponent(tag)}`, { context: background() }); }
  createPost(dto: any) { return this.http.post(`${this.api}/posts`, dto); }
  toggleLike(id: string) { return this.http.post<ReactResult>(`${this.api}/posts/${id}/like`, {}); }
  react(id: string, reaction: ReactionType) { return this.http.post<ReactResult>(`${this.api}/posts/${id}/react`, { reaction }); }
  unreact(id: string) { return this.http.delete<ReactResult>(`${this.api}/posts/${id}/react`); }
  getPost(id: string) { return this.http.get<Post>(`${this.api}/posts/${id}`); }
  sharePost(id: string, description?: string) {
    return this.http.post<{ id: string; sharesCount: number }>(`${this.api}/posts/${id}/share`, { description });
  }
  deletePost(id: string) { return this.http.delete(`${this.api}/posts/${id}`); }
  hidePost(id: string) { return this.http.post(`${this.api}/posts/${id}/hide`, {}); }
  unhidePost(id: string) { return this.http.delete(`${this.api}/posts/${id}/hide`); }
  savePost(id: string) { return this.http.post(`${this.api}/posts/${id}/save`, {}); }
  unsavePost(id: string) { return this.http.delete(`${this.api}/posts/${id}/save`); }
  savedPosts(page = 1) { return this.http.get<Post[]>(`${this.api}/posts/saved`, { params: { page } }); }
  deleteComment(postId: string, commentId: string) { return this.http.delete(`${this.api}/posts/${postId}/comments/${commentId}`); }
  getComments(postId: string) { return this.http.get<PostComment[]>(`${this.api}/posts/${postId}/comments`); }
  addComment(postId: string, body: string, replyToId?: string) {
    return this.http.post<PostComment>(`${this.api}/posts/${postId}/comments`, { body, replyToId });
  }

  stories() { return this.http.get<Story[]>(`${this.api}/stories`, { context: background() }); }
  createStory(mediaUrl: string, caption?: string) {
    return this.http.post<Story>(`${this.api}/stories`, { mediaUrl, caption });
  }
  uploadStory(file: File, caption?: string) {
    return from(shrinkImage(file)).pipe(switchMap(f => {
      const fd = new FormData();
      fd.append('file', f, f.name);
      if (caption) fd.append('caption', caption);
      return this.http.post<Story>(`${this.api}/stories/upload`, fd);
    }));
  }

  conversations() { return this.http.get<Conversation[]>(`${this.api}/conversations`); }
  /** Message arrivé pendant que la discussion est ouverte : lu. */
  markConversationRead(id: string) { return this.http.post<void>(`${this.api}/conversations/${id}/read`, null, { context: background() }); }
  startConversation(artisanId: string) { return this.http.post<Conversation>(`${this.api}/conversations`, { artisanId }); }
  /** Messages paginés : les `take` plus récents, ou ceux avant le message `before`. Ordre chronologique. */
  messages(id: string, before?: string, take = 50) {
    let p = new HttpParams().set('take', take);
    if (before) p = p.set('before', before);
    return this.http.get<Message[]>(`${this.api}/conversations/${id}/messages`, { params: p });
  }
  sendMessage(id: string, body: string, attachmentUrl?: string, attachmentType?: string) {
    return this.http.post<Message>(`${this.api}/conversations/${id}/messages`, { body, attachmentUrl, attachmentType });
  }

  quotes(convId: string) { return this.http.get<Quote[]>(`${this.api}/conversations/${convId}/quotes`); }
  createQuote(convId: string, dto: NewQuote) {
    return this.http.post<Quote>(`${this.api}/conversations/${convId}/quotes`, dto);
  }
  /** `version` : celle que le client a lue (409 si l'artisan l'a modifiée entre-temps). */
  respondQuote(quoteId: string, accept: boolean, version: number) { return this.http.put(`${this.api}/quotes/${quoteId}`, { accept, version }); }
  reviseQuote(quoteId: string, dto: NewQuote) { return this.http.put<Quote>(`${this.api}/quotes/${quoteId}/content`, dto); }
  cancelQuote(quoteId: string) { return this.http.post(`${this.api}/quotes/${quoteId}/cancel`, {}); }
  quoteRevisions(quoteId: string) { return this.http.get<QuoteRevision[]>(`${this.api}/quotes/${quoteId}/revisions`); }
  quoteProgress(quoteId: string, status: QuoteStatus) { return this.http.put(`${this.api}/quotes/${quoteId}/progress`, { status }); }
  quoteDocument(quoteId: string) { return this.http.get<QuoteDocument>(`${this.api}/quotes/${quoteId}`); }

  // ---- Demandes de travaux ----
  createJobRequest(dto: NewJobRequest) { return this.http.post<JobRequest>(`${this.api}/job-requests`, dto); }
  myJobRequests() { return this.http.get<JobRequest[]>(`${this.api}/job-requests/mine`); }
  openJobRequests(f: { tradeId?: number | null; cityId?: number | null; governorate?: string | null; urgent?: boolean } = {}) {
    let p = new HttpParams();
    if (f.tradeId != null) p = p.set('tradeId', f.tradeId);
    if (f.cityId != null) p = p.set('cityId', f.cityId);
    else if (f.governorate) p = p.set('governorate', f.governorate);
    if (f.urgent) p = p.set('urgent', true);
    return this.http.get<JobRequest[]>(`${this.api}/job-requests/open`, { params: p });
  }
  /** Demandes à montrer dans le fil de l'artisan (ses métiers, son gouvernorat). */
  nearbyJobRequests() { return this.http.get<JobRequest[]>(`${this.api}/job-requests/nearby`, { context: background() }); }
  getJobRequest(id: string) { return this.http.get<JobRequest>(`${this.api}/job-requests/${id}`); }
  respondJobRequest(id: string, message: string) {
    return this.http.post<{ conversationId: string; already: boolean }>(`${this.api}/job-requests/${id}/respond`, { message });
  }
  closeJobRequest(id: string) { return this.http.post(`${this.api}/job-requests/${id}/close`, {}); }
  reopenJobRequest(id: string) { return this.http.post(`${this.api}/job-requests/${id}/reopen`, {}); }

  // ---- Marketplace ----
  listings(f: {
    q?: string; category?: number | null; governorate?: string | null; cityId?: number | null; minPrice?: number | null; maxPrice?: number | null;
    condition?: number | null; sellerId?: string; sort?: number; page?: number; size?: number;
  } = {}) {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(f)) if (v != null && v !== '' && !(k === 'governorate' && f.cityId != null)) p = p.set(k, v);
    return this.http.get<ListingCard[]>(`${this.api}/marketplace`, { params: p });
  }
  listing(id: string) { return this.http.get<Listing>(`${this.api}/marketplace/${id}`); }
  myListings() { return this.http.get<ListingCard[]>(`${this.api}/marketplace/mine`); }
  savedListings() { return this.http.get<ListingCard[]>(`${this.api}/marketplace/saved`); }
  createListing(dto: NewListing) { return this.http.post<Listing>(`${this.api}/marketplace`, dto); }
  editListing(id: string, dto: NewListing) { return this.http.put(`${this.api}/marketplace/${id}`, dto); }
  setListingStatus(id: string, status: ListingStatus) { return this.http.put(`${this.api}/marketplace/${id}/status`, { status }); }
  deleteListing(id: string) { return this.http.delete(`${this.api}/marketplace/${id}`); }
  contactSeller(id: string, message: string) {
    return this.http.post<{ conversationId: string; already: boolean }>(`${this.api}/marketplace/${id}/contact`, { message });
  }
  saveListing(id: string) { return this.http.post(`${this.api}/marketplace/${id}/save`, {}); }
  unsaveListing(id: string) { return this.http.delete(`${this.api}/marketplace/${id}/save`); }

  // ---- Agenda ----
  availability(artisanId: string) { return this.http.get<{ slots: AvailabilitySlot[]; isDefault: boolean }>(`${this.api}/artisans/${artisanId}/availability`); }
  setAvailability(slots: AvailabilitySlot[]) { return this.http.put(`${this.api}/artisans/me/availability`, slots); }
  freeSlots(artisanId: string, days = 14) { return this.http.get<FreeDay[]>(`${this.api}/artisans/${artisanId}/slots`, { params: { days } }); }
  bookAppointment(artisanId: string, startAt: string, note?: string, address?: string) {
    return this.http.post<Appointment>(`${this.api}/appointments`, { artisanId, startAt, note, address });
  }
  appointments(scope: 'upcoming' | 'past' = 'upcoming') { return this.http.get<Appointment[]>(`${this.api}/appointments`, { params: { scope } }); }
  appointmentAction(id: string, action: 'confirm' | 'decline' | 'cancel') { return this.http.post(`${this.api}/appointments/${id}/${action}`, {}); }

  // ---- Tableau de bord, portfolio ----
  dashboard(days = 30) { return this.http.get<Dashboard>(`${this.api}/artisans/me/dashboard`, { params: { days } }); }
  addBeforeAfter(title: string, description: string | null, before: string[], after: string[]) {
    return this.http.post<PortfolioItem>(`${this.api}/artisans/me/before-after`, {
      title, description, beforeUrl: before[0], afterUrl: after[0], moreBefore: before.slice(1), moreAfter: after.slice(1)
    });
  }
  deleteBeforeAfter(id: string) { return this.http.delete(`${this.api}/artisans/me/before-after/${id}`); }

  // ---- Vérification ----
  verificationStatus() { return this.http.get<VerificationStatus>(`${this.api}/verification/me`); }
  sendPhoneCode(phone: string) { return this.http.post(`${this.api}/verification/phone/send`, { phone }); }
  verifyPhone(phone: string, code: string) { return this.http.post(`${this.api}/verification/phone/verify`, { phone, code }); }
  uploadVerificationDoc(file: File, type: DocumentType) {
    const fd = new FormData();
    fd.append('file', file, file.name);
    fd.append('type', String(type));
    return this.http.post<VerificationDocument>(`${this.api}/verification/documents`, fd);
  }
  deleteVerificationDoc(id: string) { return this.http.delete(`${this.api}/verification/documents/${id}`); }
  /** Fichier privé (envoyé avec le jeton) : à ouvrir via une URL blob. */
  verificationDocFile(id: string) { return this.http.get(`${this.api}/verification/documents/${id}/file`, { responseType: 'blob' }); }
  adminVerifications() { return this.http.get<VerificationQueueItem[]>(`${this.api}/admin/verifications`); }
  adminRejectVerification(id: string, note: string) { return this.http.post(`${this.api}/admin/artisans/${id}/reject`, { note }); }

  addReview(artisanId: string, rating: number, comment?: string) {
    return this.http.post<Review>(`${this.api}/artisans/${artisanId}/reviews`, { rating, comment });
  }

  // ---- Mot de passe oublié ----
  forgotPassword(email: string) { return this.http.post(`${this.api}/auth/forgot-password`, { email }); }
  resetPassword(email: string, token: string, newPassword: string) {
    return this.http.post(`${this.api}/auth/reset-password`, { email, token, newPassword });
  }

  // ---- Personnes : présence, mentions, blocages, signalements ----
  presence(ids: string[]) { return this.http.get<Presence[]>(`${this.api}/users/presence`, { params: { ids: ids.join(',') }, context: background() }); }
  searchUsers(q: string) { return this.http.get<UserLite[]>(`${this.api}/users/search`, { params: { q }, context: background() }); }
  blockedUsers() { return this.http.get<BlockedUser[]>(`${this.api}/users/blocked`); }
  blockUser(id: string) { return this.http.post(`${this.api}/users/${id}/block`, {}); }
  unblockUser(id: string) { return this.http.delete(`${this.api}/users/${id}/block`); }
  report(targetType: ReportTargetType, targetId: string, reason: string, details?: string) {
    return this.http.post(`${this.api}/reports`, { targetType, targetId, reason, details });
  }

  notifications() { return this.http.get<AppNotification[]>(`${this.api}/notifications`); }
  unreadCount() { return this.http.get<number>(`${this.api}/notifications/unread-count`, { context: background() }); }
  markRead(id: string) { return this.http.post(`${this.api}/notifications/${id}/read`, {}); }
  markAllRead() { return this.http.post(`${this.api}/notifications/read-all`, {}); }

  /** Envoi de médias ; les photos sont réduites avant de partir. */
  uploadFiles(files: File[]) {
    return from(shrinkImages(files)).pipe(switchMap(list => {
      const fd = new FormData();
      for (const f of list) fd.append('files', f, f.name);
      return this.http.post<{ urls: string[] }>(`${this.api}/media/upload`, fd);
    }));
  }
  /** Envoi d'une photo ou d'une vidéo avec son avancement ; l'adresse arrive à la fin. Connexion coupée ou figée : deux nouveaux essais. */
  uploadMedia(file: File) {
    const fd = new FormData();
    fd.append('files', file, file.name);
    return this.http.post<{ urls: string[] }>(`${this.api}/media/upload`, fd, { reportProgress: true, observe: 'events' }).pipe(
      timeout({ each: 30_000 }),
      tap({ error: markHandled }), // l'écran d'envoi affiche lui-même l'échec
      retry({ count: 2, delay: e => !e.status && navigator.onLine ? timer(1500) : throwError(() => e) }),
      map(e => ({
        percent: e.type === HttpEventType.UploadProgress && e.total ? Math.min(99, Math.round(100 * e.loaded / e.total)) : 0,
        url: e.type === HttpEventType.Response ? e.body?.urls[0] : undefined,
        progress: e.type === HttpEventType.UploadProgress
      }))
    );
  }
  uploadPostPhotos(postId: string, files: File[]) {
    return from(shrinkImages(files)).pipe(switchMap(list => {
      const fd = new FormData();
      for (const f of list) fd.append('files', f, f.name);
      return this.http.post<{ urls: string[] }>(`${this.api}/posts/${postId}/photos`, fd);
    }));
  }
  uploadAvatar(file: File) {
    return from(shrinkImage(file, AVATAR_MAX)).pipe(switchMap(f => {
      const fd = new FormData();
      fd.append('file', f, f.name);
      return this.http.post<{ avatarUrl: string }>(`${this.api}/artisans/me/avatar`, fd);
    }));
  }

  adminPending() { return this.http.get<ArtisanCard[]>(`${this.api}/admin/artisans/pending`); }
  adminVerify(id: string) { return this.http.post(`${this.api}/admin/artisans/${id}/verify`, {}); }
  adminStats() { return this.http.get<any>(`${this.api}/admin/stats`); }
  adminReportedReviews() { return this.http.get<any[]>(`${this.api}/admin/reviews/reported`); }
  adminHideReview(id: string) { return this.http.post(`${this.api}/admin/reviews/${id}/hide`, {}); }
  adminReports() { return this.http.get<AdminReport[]>(`${this.api}/admin/reports`); }
  /** `filters` : seulement les filtres choisis (q, role, governorate, status, sort…). */
  adminUsers(filters: Record<string, string>, skip: number, take: number) {
    return this.http.get<{ total: number; items: AdminUserRow[] }>(`${this.api}/admin/users`, { params: { ...filters, skip, take } });
  }
  /** `days` : null = sans fin. */
  adminSuspendUser(id: string, reason: string, days: number | null) { return this.http.post(`${this.api}/admin/users/${id}/suspend`, { reason, days }); }
  adminReactivateUser(id: string) { return this.http.post(`${this.api}/admin/users/${id}/reactivate`, {}); }
  adminDashboard(days: number) { return this.http.get<AdminDashboard>(`${this.api}/admin/dashboard`, { params: { days } }); }
  adminListings(f: { q: string; category: number | null; state: AdminListingState; governorate: string; skip: number; take: number }) {
    const { category, ...rest } = f;
    return this.http.get<AdminListingsPage>(`${this.api}/admin/listings`, { params: category === null ? rest : { ...rest, category } });
  }
  adminWithdrawListing(id: string, reason: string) { return this.http.post(`${this.api}/admin/listings/${id}/withdraw`, { reason }); }
  adminRestoreListing(id: string) { return this.http.post(`${this.api}/admin/listings/${id}/restore`, {}); }
  adminUserSheet(id: string) { return this.http.get<AdminUserSheet>(`${this.api}/admin/users/${id}`); }
  adminWarnUser(id: string, reason: string) { return this.http.post(`${this.api}/admin/users/${id}/warn`, { reason }); }
  adminActions(f: { q: string; adminId: string; group: AdminActionGroup; skip: number; take: number }) {
    const { adminId, ...rest } = f;
    return this.http.get<AdminActionsPage>(`${this.api}/admin/actions`, { params: adminId ? { ...rest, adminId } : rest });
  }
  adminResolveReport(id: string, action: 'dismiss' | 'delete' | 'suspend', reason?: string, days?: number | null) {
    return this.http.post(`${this.api}/admin/reports/${id}/resolve`, { action, reason, days });
  }

  // ---- Administration : réglages ----
  adminFeature(id: string, days: number) { return this.http.post(`${this.api}/admin/artisans/${id}/feature`, { days }); }
  adminStopFeaturing(id: string) { return this.http.delete(`${this.api}/admin/artisans/${id}/feature`); }
  adminExport(kind: 'users' | 'quotes' | 'listings', filters: Record<string, string>) {
    return this.http.get(`${this.api}/admin/exports/${kind}`, { params: filters, responseType: 'blob' });
  }
  adminCatalog(kind: CatalogKind) { return this.http.get<AdminCatalogItem[]>(`${this.api}/admin/${kind}`); }
  adminAddCatalog(kind: CatalogKind, item: CatalogInput) { return this.http.post<number>(`${this.api}/admin/${kind}`, item); }
  adminChangeCatalog(kind: CatalogKind, id: number, item: CatalogInput) { return this.http.put(`${this.api}/admin/${kind}/${id}`, item); }
  adminRemoveCatalog(kind: CatalogKind, id: number) { return this.http.delete(`${this.api}/admin/${kind}/${id}`); }
  adminAudience(a: { role: string; tradeId: number | null; governorate: string }) {
    const params: Record<string, string | number> = {};
    if (a.role) params['role'] = a.role;
    if (a.tradeId !== null) params['tradeId'] = a.tradeId;
    if (a.governorate) params['governorate'] = a.governorate;
    return this.http.get<{ count: number }>(`${this.api}/admin/broadcasts/audience`, { params });
  }
  adminBroadcasts() { return this.http.get<AdminBroadcast[]>(`${this.api}/admin/broadcasts`); }
  adminSendBroadcast(message: object) { return this.http.post<{ count: number }>(`${this.api}/admin/broadcasts`, message); }
  adminTeam() { return this.http.get<StaffMember[]>(`${this.api}/admin/team`); }
  adminAddStaff(email: string, role: string) { return this.http.post(`${this.api}/admin/team`, { email, role }); }
  adminRemoveStaff(id: string) { return this.http.delete(`${this.api}/admin/team/${id}`); }
  adminWords() { return this.http.get<BannedWord[]>(`${this.api}/admin/words`); }
  adminAddWord(text: string, kind: number) { return this.http.post(`${this.api}/admin/words`, { text, kind }); }
  adminRemoveWord(id: number) { return this.http.delete(`${this.api}/admin/words/${id}`); }
  adminSupport(status: number, skip: number, take: number) {
    return this.http.get<{ total: number; items: AdminSupportRequest[] }>(`${this.api}/admin/support`, { params: { status, skip, take } });
  }
  adminAnswerSupport(id: string, message: string) { return this.http.post(`${this.api}/admin/support/${id}/reply`, { message }); }
  adminCloseSupport(id: string) { return this.http.post(`${this.api}/admin/support/${id}/close`, {}); }

  // ---- Contacter YedPro ----
  askSupport(request: { topic: number; message: string; name?: string; email?: string }) { return this.http.post(`${this.api}/support`, request); }
  mySupport() { return this.http.get<SupportRequest[]>(`${this.api}/support/mine`); }
  addToSupport(id: string, message: string) { return this.http.post(`${this.api}/support/${id}/messages`, { message }); }
}
