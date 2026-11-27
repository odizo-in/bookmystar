
Object.defineProperty(exports, "__esModule", { value: true });

const {
  Decimal,
  objectEnumValues,
  makeStrictEnum,
  Public,
  getRuntime,
  skip
} = require('./runtime/index-browser.js')


const Prisma = {}

exports.Prisma = Prisma
exports.$Enums = {}

/**
 * Prisma Client JS version: 5.22.0
 * Query Engine version: 605197351a3c8bdd595af2d2a9bc3025bca48ea2
 */
Prisma.prismaVersion = {
  client: "5.22.0",
  engine: "605197351a3c8bdd595af2d2a9bc3025bca48ea2"
}

Prisma.PrismaClientKnownRequestError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientKnownRequestError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)};
Prisma.PrismaClientUnknownRequestError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientUnknownRequestError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientRustPanicError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientRustPanicError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientInitializationError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientInitializationError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientValidationError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientValidationError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.NotFoundError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`NotFoundError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.Decimal = Decimal

/**
 * Re-export of sql-template-tag
 */
Prisma.sql = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`sqltag is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.empty = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`empty is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.join = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`join is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.raw = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`raw is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.validator = Public.validator

/**
* Extensions
*/
Prisma.getExtensionContext = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`Extensions.getExtensionContext is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.defineExtension = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`Extensions.defineExtension is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}

/**
 * Shorthand utilities for JSON filtering
 */
Prisma.DbNull = objectEnumValues.instances.DbNull
Prisma.JsonNull = objectEnumValues.instances.JsonNull
Prisma.AnyNull = objectEnumValues.instances.AnyNull

Prisma.NullTypes = {
  DbNull: objectEnumValues.classes.DbNull,
  JsonNull: objectEnumValues.classes.JsonNull,
  AnyNull: objectEnumValues.classes.AnyNull
}



/**
 * Enums
 */

exports.Prisma.UserScalarFieldEnum = {
  id: 'id',
  email: 'email',
  phone: 'phone',
  passwordHash: 'passwordHash',
  role: 'role',
  status: 'status',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.FanProfileScalarFieldEnum = {
  id: 'id',
  userId: 'userId',
  name: 'name',
  avatar: 'avatar',
  bio: 'bio',
  totalSpent: 'totalSpent',
  bookingsCount: 'bookingsCount',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CreatorProfileScalarFieldEnum = {
  id: 'id',
  userId: 'userId',
  name: 'name',
  handle: 'handle',
  avatar: 'avatar',
  bio: 'bio',
  category: 'category',
  isVerified: 'isVerified',
  verificationStatus: 'verificationStatus',
  totalEarnings: 'totalEarnings',
  rating: 'rating',
  reviewCount: 'reviewCount',
  dob: 'dob',
  age: 'age',
  idDocName: 'idDocName',
  idDocUrl: 'idDocUrl',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CreatorSocialLinksScalarFieldEnum = {
  id: 'id',
  creatorId: 'creatorId',
  instagram: 'instagram',
  youtube: 'youtube',
  twitter: 'twitter',
  linkedin: 'linkedin'
};

exports.Prisma.CreatorMediaScalarFieldEnum = {
  id: 'id',
  creatorId: 'creatorId',
  type: 'type',
  url: 'url',
  title: 'title',
  description: 'description',
  uploadedAt: 'uploadedAt'
};

exports.Prisma.CreatorKYCScalarFieldEnum = {
  id: 'id',
  creatorId: 'creatorId',
  idDocType: 'idDocType',
  idDocUrl: 'idDocUrl',
  idDocName: 'idDocName',
  status: 'status',
  rejectionReason: 'rejectionReason',
  reviewedBy: 'reviewedBy',
  reviewedAt: 'reviewedAt',
  submittedAt: 'submittedAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CategoryScalarFieldEnum = {
  id: 'id',
  name: 'name',
  slug: 'slug',
  icon: 'icon',
  description: 'description',
  creatorCount: 'creatorCount',
  createdAt: 'createdAt'
};

exports.Prisma.CallPricingScalarFieldEnum = {
  id: 'id',
  creatorId: 'creatorId',
  video10: 'video10',
  video15: 'video15',
  video30: 'video30',
  video60: 'video60',
  voice10: 'voice10',
  voice15: 'voice15',
  voice30: 'voice30',
  voice60: 'voice60',
  videoEnabled: 'videoEnabled',
  voiceEnabled: 'voiceEnabled',
  updatedAt: 'updatedAt'
};

exports.Prisma.CreatorAvailabilityScalarFieldEnum = {
  id: 'id',
  creatorId: 'creatorId',
  dayOfWeek: 'dayOfWeek',
  startTime: 'startTime',
  endTime: 'endTime',
  isActive: 'isActive',
  maxAdvanceDays: 'maxAdvanceDays'
};

exports.Prisma.AvailabilityExceptionScalarFieldEnum = {
  id: 'id',
  creatorId: 'creatorId',
  date: 'date',
  isBlackout: 'isBlackout',
  customStartTime: 'customStartTime',
  customEndTime: 'customEndTime'
};

exports.Prisma.BookingScalarFieldEnum = {
  id: 'id',
  bookingRef: 'bookingRef',
  fanId: 'fanId',
  creatorId: 'creatorId',
  callType: 'callType',
  durationMinutes: 'durationMinutes',
  scheduledDate: 'scheduledDate',
  scheduledTime: 'scheduledTime',
  amount: 'amount',
  gstAmount: 'gstAmount',
  commissionAmount: 'commissionAmount',
  creatorEarnings: 'creatorEarnings',
  bookingStatus: 'bookingStatus',
  paymentStatus: 'paymentStatus',
  paymentMethod: 'paymentMethod',
  transactionId: 'transactionId',
  meetingLink: 'meetingLink',
  notes: 'notes',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.BookingSlotLockScalarFieldEnum = {
  id: 'id',
  creatorId: 'creatorId',
  date: 'date',
  timeSlot: 'timeSlot',
  lockedByFanId: 'lockedByFanId',
  expiresAt: 'expiresAt',
  createdAt: 'createdAt'
};

exports.Prisma.PaymentScalarFieldEnum = {
  id: 'id',
  bookingId: 'bookingId',
  orderId: 'orderId',
  paymentId: 'paymentId',
  signature: 'signature',
  amount: 'amount',
  currency: 'currency',
  method: 'method',
  status: 'status',
  rawResponse: 'rawResponse',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.EscrowTransactionScalarFieldEnum = {
  id: 'id',
  bookingId: 'bookingId',
  creatorId: 'creatorId',
  fanId: 'fanId',
  grossAmount: 'grossAmount',
  commissionRate: 'commissionRate',
  commissionAmount: 'commissionAmount',
  netCreatorAmount: 'netCreatorAmount',
  status: 'status',
  releaseDate: 'releaseDate',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CommissionSettingsScalarFieldEnum = {
  id: 'id',
  commissionRatePercent: 'commissionRatePercent',
  minPayoutAmount: 'minPayoutAmount',
  gstRatePercent: 'gstRatePercent',
  requireVerificationForBooking: 'requireVerificationForBooking',
  updatedAt: 'updatedAt'
};

exports.Prisma.CreatorWalletScalarFieldEnum = {
  id: 'id',
  creatorId: 'creatorId',
  totalEarned: 'totalEarned',
  escrowBalance: 'escrowBalance',
  availableBalance: 'availableBalance',
  withdrawnAmount: 'withdrawnAmount',
  updatedAt: 'updatedAt'
};

exports.Prisma.PayoutRequestScalarFieldEnum = {
  id: 'id',
  payoutRef: 'payoutRef',
  creatorId: 'creatorId',
  amount: 'amount',
  method: 'method',
  destination: 'destination',
  utrRef: 'utrRef',
  status: 'status',
  rejectionReason: 'rejectionReason',
  requestedAt: 'requestedAt',
  processedAt: 'processedAt'
};

exports.Prisma.GrievanceScalarFieldEnum = {
  id: 'id',
  ticketRef: 'ticketRef',
  bookingId: 'bookingId',
  submitterId: 'submitterId',
  category: 'category',
  priority: 'priority',
  status: 'status',
  subject: 'subject',
  description: 'description',
  internalNotes: 'internalNotes',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.GrievanceMessageScalarFieldEnum = {
  id: 'id',
  grievanceId: 'grievanceId',
  senderId: 'senderId',
  message: 'message',
  createdAt: 'createdAt'
};

exports.Prisma.ReviewScalarFieldEnum = {
  id: 'id',
  bookingId: 'bookingId',
  fanId: 'fanId',
  creatorId: 'creatorId',
  rating: 'rating',
  comment: 'comment',
  isFlagged: 'isFlagged',
  flagReason: 'flagReason',
  isHidden: 'isHidden',
  createdAt: 'createdAt'
};

exports.Prisma.InvoiceScalarFieldEnum = {
  id: 'id',
  invoiceRef: 'invoiceRef',
  bookingId: 'bookingId',
  fanId: 'fanId',
  creatorId: 'creatorId',
  subtotal: 'subtotal',
  gstAmount: 'gstAmount',
  totalAmount: 'totalAmount',
  gstin: 'gstin',
  invoicePdfUrl: 'invoicePdfUrl',
  createdAt: 'createdAt'
};

exports.Prisma.NotificationScalarFieldEnum = {
  id: 'id',
  userId: 'userId',
  title: 'title',
  message: 'message',
  type: 'type',
  isRead: 'isRead',
  link: 'link',
  createdAt: 'createdAt'
};

exports.Prisma.AnnouncementScalarFieldEnum = {
  id: 'id',
  title: 'title',
  message: 'message',
  targetAudience: 'targetAudience',
  senderId: 'senderId',
  createdAt: 'createdAt'
};

exports.Prisma.AdminRoleScalarFieldEnum = {
  id: 'id',
  roleName: 'roleName',
  description: 'description',
  permissions: 'permissions',
  createdAt: 'createdAt'
};

exports.Prisma.AdminPermissionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  description: 'description',
  module: 'module'
};

exports.Prisma.AuditLogScalarFieldEnum = {
  id: 'id',
  adminId: 'adminId',
  action: 'action',
  targetType: 'targetType',
  targetId: 'targetId',
  details: 'details',
  reason: 'reason',
  ipAddress: 'ipAddress',
  timestamp: 'timestamp'
};

exports.Prisma.CallSessionScalarFieldEnum = {
  id: 'id',
  bookingId: 'bookingId',
  roomName: 'roomName',
  startedAt: 'startedAt',
  endedAt: 'endedAt',
  actualDurationSec: 'actualDurationSec',
  terminationReason: 'terminationReason',
  postCallRating: 'postCallRating',
  postCallComment: 'postCallComment',
  createdAt: 'createdAt'
};

exports.Prisma.RefundScalarFieldEnum = {
  id: 'id',
  paymentId: 'paymentId',
  bookingId: 'bookingId',
  amount: 'amount',
  reason: 'reason',
  status: 'status',
  razorpayRefundId: 'razorpayRefundId',
  createdAt: 'createdAt'
};

exports.Prisma.SortOrder = {
  asc: 'asc',
  desc: 'desc'
};

exports.Prisma.QueryMode = {
  default: 'default',
  insensitive: 'insensitive'
};
exports.Role = exports.$Enums.Role = {
  FAN: 'FAN',
  CREATOR: 'CREATOR',
  ADMIN: 'ADMIN'
};

exports.UserStatus = exports.$Enums.UserStatus = {
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
  DEACTIVATED: 'DEACTIVATED'
};

exports.VerificationStatus = exports.$Enums.VerificationStatus = {
  NOT_SUBMITTED: 'NOT_SUBMITTED',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED'
};

exports.MediaType = exports.$Enums.MediaType = {
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO'
};

exports.CallType = exports.$Enums.CallType = {
  VIDEO: 'VIDEO',
  VOICE: 'VOICE'
};

exports.BookingStatus = exports.$Enums.BookingStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  CONFIRMED: 'CONFIRMED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  NO_SHOW: 'NO_SHOW',
  RESCHEDULED: 'RESCHEDULED'
};

exports.PaymentStatus = exports.$Enums.PaymentStatus = {
  PAID: 'PAID',
  HELD: 'HELD',
  REFUNDED: 'REFUNDED',
  FAILED: 'FAILED'
};

exports.EscrowStatus = exports.$Enums.EscrowStatus = {
  HELD: 'HELD',
  DISBURSED: 'DISBURSED',
  REFUNDED: 'REFUNDED'
};

exports.PayoutStatus = exports.$Enums.PayoutStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  PROCESSED: 'PROCESSED'
};

exports.GrievancePriority = exports.$Enums.GrievancePriority = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL'
};

exports.GrievanceStatus = exports.$Enums.GrievanceStatus = {
  OPEN: 'OPEN',
  IN_REVIEW: 'IN_REVIEW',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED'
};

exports.Prisma.ModelName = {
  User: 'User',
  FanProfile: 'FanProfile',
  CreatorProfile: 'CreatorProfile',
  CreatorSocialLinks: 'CreatorSocialLinks',
  CreatorMedia: 'CreatorMedia',
  CreatorKYC: 'CreatorKYC',
  Category: 'Category',
  CallPricing: 'CallPricing',
  CreatorAvailability: 'CreatorAvailability',
  AvailabilityException: 'AvailabilityException',
  Booking: 'Booking',
  BookingSlotLock: 'BookingSlotLock',
  Payment: 'Payment',
  EscrowTransaction: 'EscrowTransaction',
  CommissionSettings: 'CommissionSettings',
  CreatorWallet: 'CreatorWallet',
  PayoutRequest: 'PayoutRequest',
  Grievance: 'Grievance',
  GrievanceMessage: 'GrievanceMessage',
  Review: 'Review',
  Invoice: 'Invoice',
  Notification: 'Notification',
  Announcement: 'Announcement',
  AdminRole: 'AdminRole',
  AdminPermission: 'AdminPermission',
  AuditLog: 'AuditLog',
  CallSession: 'CallSession',
  Refund: 'Refund'
};

/**
 * This is a stub Prisma Client that will error at runtime if called.
 */
class PrismaClient {
  constructor() {
    return new Proxy(this, {
      get(target, prop) {
        let message
        const runtime = getRuntime()
        if (runtime.isEdge) {
          message = `PrismaClient is not configured to run in ${runtime.prettyName}. In order to run Prisma Client on edge runtime, either:
- Use Prisma Accelerate: https://pris.ly/d/accelerate
- Use Driver Adapters: https://pris.ly/d/driver-adapters
`;
        } else {
          message = 'PrismaClient is unable to run in this browser environment, or has been bundled for the browser (running in `' + runtime.prettyName + '`).'
        }
        
        message += `
If this is unexpected, please open an issue: https://pris.ly/prisma-prisma-bug-report`

        throw new Error(message)
      }
    })
  }
}

exports.PrismaClient = PrismaClient

Object.assign(exports, Prisma)
