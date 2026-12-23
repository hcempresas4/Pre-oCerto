export type UserRole = 'consumer' | 'cooperator' | 'store' | 'admin';

export type AccountStatus = 'active' | 'pending' | 'suspended';

export type VerificationStatus = 'pending' | 'approved' | 'suspended';

export type StoreApplicationStatus =
  | 'pending'
  | 'under_review'
  | 'correction_requested'
  | 'approved'
  | 'rejected'
  | 'suspended';

export type PrivateDocType =
  | 'store_photo'
  | 'license_alvara'
  | 'owner_id'
  | 'legitimacy_doc'
  | 'price_evidence';

export type CooperatorAuthStatus = 'active' | 'revoked';

export type SubmissionStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'correction_requested';

export type SubmissionActionType = 'new' | 'edit';

export type AvailabilityStatus =
  | 'available'
  | 'low_stock'
  | 'out_of_stock'
  | 'needs_confirmation';

export type PublicationOrigin = 'admin' | 'verified_store' | 'cooperator' | 'specific_market';

export type CatalogStatus = 'pending' | 'active' | 'archived';

export type OfferStatus = 'pending' | 'active' | 'expired' | 'archived';

export type NotificationType =
  | 'system'
  | 'price_alert'
  | 'promo_alert'
  | 'availability'
  | 'account'
  | 'product_found'
  | 'submission_approved'
  | 'submission_rejected'
  | 'correction_requested'
  | 'product_to_confirm'
  | 'product_unavailable'
  | 'admin_notice';

export type RequestStatus = 'pending' | 'reviewing' | 'published' | 'rejected';

export type SoughtProductStatus = 'searching' | 'partially_fulfilled' | 'found';

export type ReportTargetType = 'product' | 'offer' | 'store';

export type ReportReasonType =
  | 'wrong_price'
  | 'nonexistent_product'
  | 'misleading_info'
  | 'wrong_store_info';

export type ReportStatus = 'pending' | 'under_review' | 'resolved' | 'dismissed';

export type AuditEntityType =
  | 'store'
  | 'store_application'
  | 'product'
  | 'offer'
  | 'cooperator_auth'
  | 'cooperator_submission'
  | 'category'
  | 'report'
  | 'sought_product'
  | 'market'
  | 'market_collaborator';

export type MarketStatus = 'active' | 'inactive';

export type MarketCollaboratorStatus = 'active' | 'suspended';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phone?: string;
  role: UserRole;
  accountStatus: AccountStatus;
  storeId?: string;
  cooperatorAuthId?: string;
  marketCollaboratorAuthId?: string;
  province?: string;
  municipality?: string;
  locationConsent: boolean;
  promoAlertsEnabled?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SpecificMarket {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  province: string;
  municipality: string;
  district?: string;
  neighborhood?: string;
  street?: string;
  buildingRef?: string;
  howToGetThere?: string;
  latitude?: number;
  longitude?: number;
  contactPhone?: string;
  contactEmail?: string;
  openingHours?: string;
  status: MarketStatus;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarketCollaboratorAuth {
  id: string;
  fullName: string;
  email: string;
  status: MarketCollaboratorStatus;
  assignedMarketIds: string[];
  authorizedByUid: string;
  authorizedByEmail?: string;
  claimedByUid?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InternalProductLocation {
  internalStoreName?: string;
  spaceNumber?: string;
  block?: string;
  floor?: string;
  corridor?: string;
  section?: string;
  internalReference?: string;
}

export interface AuthorizedCooperator {
  id: string;
  fullName: string;
  email: string;
  status: CooperatorAuthStatus;
  authorizedByUid: string;
  authorizedByEmail?: string;
  claimedByUid?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreApplication {
  id: string;
  ownerId: string;
  ownerEmail: string;
  commercialName: string;
  legalName: string;
  nif: string;
  phone: string;
  province: string;
  municipality: string;
  neighborhood?: string;
  address: string;
  openingHours?: string;
  description?: string;
  categoryIds?: string[];
  status: StoreApplicationStatus;
  reviewNote?: string;
  reviewedByUid?: string;
  reviewedByEmail?: string;
  reviewedAt?: unknown;
  approvedStoreId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateDocument {
  id: string;
  ownerId: string;
  docType: PrivateDocType;
  fileName: string;
  mimeType?: string;
  dataUrl?: string;
  externalUrl?: string;
  createdAt?: unknown;
}

export interface CooperatorSubmission {
  id: string;
  cooperatorUid: string;
  cooperatorName: string;
  cooperatorEmail: string;
  actionType: SubmissionActionType;
  targetOfferId?: string;
  targetProductId?: string;
  previousPriceKz?: number;
  status: SubmissionStatus;
  productName: string;
  categoryId: string;
  subcategory?: string;
  brand: string;
  model: string;
  referenceCode?: string;
  equivalenceKey: string;
  sizeOrCapacity?: string;
  specifications?: Record<string, string | number | boolean>;
  imageDataUrl?: string;
  imageUrl?: string;
  evidenceDataUrl?: string;
  normalPriceKz: number;
  promoPriceKz?: number;
  hasPromotion: boolean;
  storeName: string;
  province: string;
  municipality: string;
  address: string;
  storePhone?: string;
  allowPhoneDisplay: boolean;
  collectedAt: string;
  availabilityStatus: AvailabilityStatus;
  reviewNote?: string;
  reviewedByUid?: string;
  reviewedByEmail?: string;
  reviewedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PriceHistoryEntry {
  id: string;
  offerId: string;
  productId: string;
  productName?: string;
  storeId: string;
  storeName?: string;
  previousPriceKz?: number;
  newPriceKz: number;
  promoPriceKz?: number;
  changedByUid: string;
  changedByRole: UserRole;
  note?: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  entityType: AuditEntityType;
  entityId: string;
  action: string;
  status?: string;
  previousStatus?: string;
  newStatus?: string;
  actorUid: string;
  actorRole: UserRole;
  actorEmail?: string;
  reason?: string;
  changesSummary?: string;
  createdAt?: unknown;
}

export interface ManagedCategory {
  id: string;
  name: string;
  shortName: string;
  description?: string;
  imageUrl?: string;
  iconKey?: string;
  parentCategoryId?: string;
  level?: number;
  subcategories: string[];
  nestedSubcategories?: Record<string, string[]>;
  active: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SoughtProduct {
  id: string;
  groupKey: string;
  displayName: string;
  rawQueries?: string[];
  brand?: string;
  model?: string;
  sizeOrCapacity?: string;
  characteristics?: string;
  categoryId?: string;
  referenceImageUrl?: string;
  province?: string;
  municipality?: string;
  searchCount: number;
  interestedCount: number;
  status: SoughtProductStatus;
  matchedProductId?: string;
  matchedOfferId?: string;
  matchedStoreName?: string;
  matchedPriceKz?: number;
  lastInterestAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SoughtWatcher {
  userId: string;
  soughtId: string;
  queryText: string;
  province?: string;
  municipality?: string;
  notified: boolean;
  notifiedAt?: unknown;
  matchedProductId?: string;
  matchedOfferId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Report {
  id: string;
  reporterUid: string;
  reporterEmail?: string;
  reporterName?: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reasonType: ReportReasonType;
  description: string;
  status: ReportStatus;
  resolutionNote?: string;
  resolvedByUid?: string;
  resolvedByEmail?: string;
  resolvedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FavoriteItem {
  userId: string;
  productId: string;
  productName: string;
  brand?: string;
  model?: string;
  categoryId: string;
  imageUrl?: string;
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SearchHistoryEntry {
  id: string;
  userId: string;
  term: string;
  categoryId?: string;
  province?: string;
  municipality?: string;
  createdAt?: unknown;
}

export interface UserNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  read: boolean;
  relatedId?: string;
  targetView?: string;
  targetId?: string;
  soughtId?: string;
  imageUrl?: string;
  priceKz?: number;
  normalPriceKz?: number;
  storeName?: string;
  marketId?: string;
  marketName?: string;
  promoEndAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PromoInterest {
  id: string;
  groupKey: string;
  displayName: string;
  brand?: string;
  model?: string;
  sizeOrCapacity?: string;
  categoryId?: string;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface PromoInterestWatcher {
  userId: string;
  interestId: string;
  queryText: string;
  groupKey: string;
  province?: string;
  municipality?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Store {
  id: string;
  name: string;
  legalName?: string;
  nif?: string;
  description?: string;
  province: string;
  municipality: string;
  neighborhood?: string;
  address: string;
  phone?: string;
  openingHours?: string;
  latitude?: number;
  longitude?: number;
  coverImageUrl?: string;
  categoryIds?: string[];
  ownerId: string;
  verificationStatus: VerificationStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  subcategory?: string;
  subSubcategory?: string;
  brand: string;
  model: string;
  referenceCode?: string;
  equivalenceKey: string;
  sizeOrCapacity?: string;
  imageUrl?: string;
  specifications?: Record<string, string | number | boolean>;
  ownerStoreId?: string;
  marketId?: string;
  marketName?: string;
  publicationOrigin: PublicationOrigin;
  status: CatalogStatus;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Offer {
  id: string;
  productId: string;
  equivalenceKey: string;
  storeId: string;
  storeName: string;
  storeAddress?: string;
  storePhone?: string;
  isStoreVerified?: boolean;
  categoryId?: string;
  subcategory?: string;
  subSubcategory?: string;
  marketId?: string;
  marketName?: string;
  internalStoreName?: string;
  spaceNumber?: string;
  block?: string;
  floor?: string;
  corridor?: string;
  section?: string;
  internalReference?: string;
  province: string;
  municipality: string;
  normalPriceKz: number;
  promoPriceKz?: number;
  hasPromotion: boolean;
  promoStartAt?: string;
  promoEndAt?: string;
  availabilityStatus: AvailabilityStatus;
  publicationOrigin: PublicationOrigin;
  status: OfferStatus;
  createdBy: string;
  collectedAt?: string;
  lastConfirmedAt?: unknown;
  expiresConfirmAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShoppingListItem {
  productId: string;
  equivalenceKey: string;
  productName: string;
  brand?: string;
  sizeOrCapacity?: string;
  imageUrl?: string;
  quantity: number;
}

export interface ShoppingList {
  id: string;
  userId: string;
  name: string;
  items: ShoppingListItem[];
  transportPerStoreKz?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductRequest {
  id?: string;
  userId: string;
  title: string;
  brand?: string;
  model?: string;
  categoryId: string;
  province?: string;
  municipality?: string;
  details?: string;
  status: RequestStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategorySpecField {
  key: string;
  label: string;
  unit?: string;
  example: string;
  criticalForEquivalence: boolean;
}

export interface CategoryDefinition {
  id: string;
  name: string;
  shortName: string;
  description: string;
  imageUrl: string;
  iconKey: string;
  subcategories: string[];
  nestedSubcategories?: Record<string, string[]>;
  specFields: CategorySpecField[];
  schemaExample: {
    name: string;
    brand: string;
    model: string;
    sizeOrCapacity: string;
    equivalenceKey: string;
    specs: Record<string, string>;
  };
  active?: boolean;
  sortOrder?: number;
}

export interface OfferWithProduct {
  offer: Offer;
  product?: Product;
  store?: Store;
  effectivePriceKz: number;
  savingsKz: number;
  savingsPercent: number;
  promoActive?: boolean;
  promoExpired?: boolean;
  promoScheduled?: boolean;
  distanceKm?: number;
  distanceApprox?: boolean;
}

export interface LocationPreference {
  province: string;
  municipality: string;
  source: 'manual' | 'gps' | 'none';
  latitude?: number;
  longitude?: number;
}

export type AppRoute =
  | { view: 'home' }
  | {
      view: 'search';
      query?: string;
      categoryId?: string;
      subcategory?: string;
      marketId?: string;
      environment?: 'all' | 'general' | 'specific_market';
      onlyPromo?: boolean;
    }
  | { view: 'promotions'; categoryId?: string; marketId?: string }
  | { view: 'categories' }
  | { view: 'markets' }
  | { view: 'market'; marketId: string }
  | { view: 'market_panel'; marketId?: string }
  | { view: 'product'; productId: string }
  | { view: 'compare'; equivalenceKey?: string; productId?: string }
  | { view: 'store'; storeId: string }
  | { view: 'favorites' }
  | { view: 'shopping_lists' }
  | { view: 'history' }
  | { view: 'notifications' }
  | { view: 'profile' }
  | { view: 'store_apply' }
  | { view: 'store_panel'; prefillSought?: SoughtProduct }
  | { view: 'cooperator_panel'; prefillSought?: SoughtProduct }
  | { view: 'admin_panel' };
