/**
 * Security-awareness training bank. All organisations, people and domains
 * are fictional (example.com-style), so nothing here imitates a real brand.
 * Each item explains the red flags (or the signals that make it safe) so the
 * quiz teaches, not just scores.
 */
export type TrainingCategory =
  | 'credential-theft'
  | 'invoice-fraud'
  | 'ceo-fraud'
  | 'delivery-scam'
  | 'prize-scam'
  | 'malicious-attachment'
  | 'legitimate';

export interface TrainingItem {
  id: string;
  category: TrainingCategory;
  difficulty: 'easy' | 'medium' | 'hard';
  from: string;
  subject: string;
  body: string;
  isPhishing: boolean;
  /** Red flags for phishing items, or reassuring signals for legitimate ones. */
  signals: string[];
  explanation: string;
}

export const TRAINING_BANK: TrainingItem[] = [
  {
    id: 't01', category: 'credential-theft', difficulty: 'easy', isPhishing: true,
    from: 'Northwind Bank Security <alerts@northwind-bank-secure.example>',
    subject: 'Unusual sign-in - account on hold',
    body: 'Dear Customer,\n\nWe detected an unusual sign-in. Your account is on hold until you confirm your details within 24 hours:\nhttp://northwind-verify.example/login\n\nNorthwind Security Team',
    signals: ['Generic "Dear Customer" greeting', '24-hour deadline creates pressure', 'Look-alike domain (northwind-bank-secure) instead of the bank\'s real one', 'Login link over plain HTTP'],
    explanation: 'Banks never ask you to "confirm details" through an email link. Open the bank\'s app or type its address yourself.'
  },
  {
    id: 't02', category: 'legitimate', difficulty: 'easy', isPhishing: false,
    from: 'Priya Raman <priya.raman@contoso.example>',
    subject: 'Notes from Tuesday\'s sprint review',
    body: 'Hi team,\n\nThanks for a great review. Notes are in the shared Sprint 14 folder on our usual drive. Action items are assigned in the tracker - shout if anything is unclear.\n\nPriya',
    signals: ['Known colleague on the company domain', 'References an internal meeting you attended', 'No link, no request for credentials or money'],
    explanation: 'Specific internal context, the real company domain and no unusual request are all normal signs.'
  },
  {
    id: 't03', category: 'ceo-fraud', difficulty: 'medium', isPhishing: true,
    from: 'Daniel Okafor (CEO) <d.okafor.office@freemail.example>',
    subject: 'Quick favour - confidential',
    body: 'Are you at your desk? I need you to buy 6 gift cards for a client today. Keep this between us, I\'m in meetings all day so reply by email only. I\'ll reimburse you.\n\nDaniel',
    signals: ['Executive writing from a personal free-mail address', 'Gift-card request', 'Secrecy ("keep this between us")', 'Blocks verification ("reply by email only")'],
    explanation: 'Classic CEO / gift-card fraud. Verify any unusual payment request by phone or chat using contact details you already have.'
  },
  {
    id: 't04', category: 'legitimate', difficulty: 'medium', isPhishing: false,
    from: 'Fabrikam IT <it-notices@fabrikam.example>',
    subject: 'Planned maintenance Saturday 22:00-23:00',
    body: 'Hello,\n\nThe VPN will be unavailable on Saturday from 22:00 to 23:00 for scheduled maintenance. No action is needed on your part. Details are posted on the IT status page of the intranet.\n\nFabrikam IT Service Desk',
    signals: ['Company domain', 'Informational - explicitly "no action needed"', 'Points you to the intranet rather than a link'],
    explanation: 'Informational notices that don\'t ask you to click, log in or pay are typically safe.'
  },
  {
    id: 't05', category: 'invoice-fraud', difficulty: 'hard', isPhishing: true,
    from: 'Accounts - Litware Supplies <accounts@litware-supplies.example>',
    subject: 'Updated bank details for invoice INV-20431',
    body: 'Hello,\n\nPlease note our bank has changed. Kindly make payment for INV-20431 to the new account below from today. The previous account is no longer active.\n\nAccount: 0091 2231 4478\n\nRegards,\nLitware Accounts',
    signals: ['Sudden change of supplier bank details', 'Pressure to pay "from today"', 'No phone verification offered'],
    explanation: 'Payment-redirection fraud. Always confirm bank-detail changes with the supplier by phone using a number from your own records.'
  },
  {
    id: 't06', category: 'delivery-scam', difficulty: 'easy', isPhishing: true,
    from: 'ParcelSwift <noreply@parcelswift-track.example>',
    subject: 'Delivery failed: pay $1.99 redelivery fee',
    body: 'We could not deliver your package. To reschedule, pay the $1.99 redelivery fee within 48 hours: https://bit.ly/ps-redeliver\n\nOtherwise the parcel will be returned.',
    signals: ['Small "redelivery fee" to harvest card details', 'Shortened link hides the destination', 'Deadline pressure', 'You may not be expecting any parcel'],
    explanation: 'Tiny fees are a lure to capture card data. Check deliveries in the courier\'s official app.'
  },
  {
    id: 't07', category: 'legitimate', difficulty: 'hard', isPhishing: false,
    from: 'Tailspin Travel <bookings@tailspintravel.example>',
    subject: 'Your booking TT-88213 is confirmed',
    body: 'Hi Alex,\n\nYour trip to Lisbon (12-15 March) is confirmed. Booking reference TT-88213. You can manage it any time by signing in to your Tailspin account.\n\nSafe travels,\nTailspin Travel',
    signals: ['Addresses you by name', 'Matches a booking you actually made', 'Suggests signing in yourself rather than via a link', 'No payment request'],
    explanation: 'Confirmation emails for something you initiated, with accurate details and no urgent request, are normally genuine.'
  },
  {
    id: 't08', category: 'prize-scam', difficulty: 'easy', isPhishing: true,
    from: 'Rewards Center <winner@lucky-rewards.example>',
    subject: 'Congratulations! You have won a smartphone',
    body: 'CONGRATULATIONS!!! You have been selected as our monthly winner. Claim your prize now by entering your card details to cover shipping: http://claim-prize.example/now',
    signals: ['You never entered a competition', 'Excessive capitals and exclamation marks', 'Asks for card details to "cover shipping"'],
    explanation: 'If you didn\'t enter, you didn\'t win. Prize lures exist to collect payment details.'
  },
  {
    id: 't09', category: 'malicious-attachment', difficulty: 'medium', isPhishing: true,
    from: 'HR Department <hr@contoso-hr-portal.example>',
    subject: 'Salary revision 2026 - see attached',
    body: 'Dear Employee,\n\nPlease review the attached salary revision document. Enable editing and enable content to view your figures.\n\nAttachment: Salary_Revision_2026.docm',
    signals: ['Look-alike HR domain, not the real company domain', 'Macro-enabled .docm attachment', '"Enable content" instruction runs macros', 'Generic greeting'],
    explanation: 'Asking you to "enable content" is how macro malware gets in. Get HR documents from the official HR portal.'
  },
  {
    id: 't10', category: 'legitimate', difficulty: 'medium', isPhishing: false,
    from: 'Woodgrove Payroll <payroll@woodgrove.example>',
    subject: 'Your November payslip is available',
    body: 'Hi Sam,\n\nYour November payslip is now available in the Employee Self-Service portal. For your security we never attach payslips or ask for your password by email.\n\nWoodgrove Payroll',
    signals: ['Real company domain', 'Directs you to the known portal', 'States it will never ask for your password'],
    explanation: 'Legitimate HR/payroll notices point to the portal you already use and don\'t ask for credentials.'
  },
  {
    id: 't11', category: 'credential-theft', difficulty: 'hard', isPhishing: true,
    from: 'Contoso SharePoint <no-reply@contoso.sharepoint-docs.example>',
    subject: 'Mira shared "Q4 Budget Final.xlsx" with you',
    body: 'Mira Chen has shared a file with you.\n\nQ4 Budget Final.xlsx\nOpen: https://contoso.sharepoint-docs.example/auth?session=8f2a\n\nThis link requires you to sign in with your work account.',
    signals: ['Domain is sharepoint-docs.example - the company name is only a subdomain', 'Unexpected share of a sensitive file', 'Link leads to a sign-in page'],
    explanation: 'Fake document-share notices lead to cloned login pages. Check the actual registered domain, and open shared files from the app directly.'
  },
  {
    id: 't12', category: 'legitimate', difficulty: 'easy', isPhishing: false,
    from: 'Adventure Works Newsletter <news@adventure-works.example>',
    subject: 'November product updates',
    body: 'Hi there,\n\nHere\'s what\'s new this month: offline mode, faster sync and a refreshed dashboard. Read the full release notes on our blog.\n\nYou are receiving this because you subscribed. Unsubscribe any time in your account settings.',
    signals: ['Newsletter you subscribed to', 'No request for data or payment', 'Clear unsubscribe information'],
    explanation: 'Routine newsletters with no urgency or data request are low risk - still hover over links before clicking.'
  },
  {
    id: 't13', category: 'credential-theft', difficulty: 'medium', isPhishing: true,
    from: 'IT Helpdesk <helpdesk@it-support-desk.example>',
    subject: 'Mailbox storage full - action required',
    body: 'Your mailbox has exceeded its storage limit and incoming mail will be blocked. Validate your account now to increase storage:\nhttp://203.0.113.45/mailbox/validate\n\nIT Helpdesk',
    signals: ['Link points to a raw IP address', 'Threat that mail will be blocked', 'External "helpdesk" domain'],
    explanation: 'IT teams don\'t ask you to "validate" accounts through links to IP addresses. Contact your helpdesk through official channels.'
  },
  {
    id: 't14', category: 'legitimate', difficulty: 'hard', isPhishing: false,
    from: 'Contoso Security Team <security@contoso.example>',
    subject: 'Reminder: phishing awareness week',
    body: 'Hi all,\n\nThis week is phishing awareness week. Remember: we will never ask for your password by email. Report anything suspicious with the "Report phish" button in your mail client.\n\nContoso Security',
    signals: ['Internal security team on the real domain', 'No link, no credential request', 'Encourages reporting rather than clicking'],
    explanation: 'Security reminders that give advice and ask for nothing are a good sign - phishing always wants an action from you.'
  }
];
