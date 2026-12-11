// Source-bundled notes. Set status/date only when the release is officially published.
export type ReleaseEntry = {version:string;status:'candidate'|'released';date:string|null;title:{en:string;ar:string};sections:readonly {en:string;ar:string;items:readonly {en:string;ar:string}[]}[]};
export const RELEASE_VERSION = '2.2.0';
export const releases: readonly ReleaseEntry[] = [
  {
    "version": "2.2.0",
    "status": "released",
    "date": "2026-12-11",
    "title": {
      "en": "Stability, Interface & User Experience",
      "ar": "الاستقرار والواجهة وتجربة المستخدم"
    },
    "sections": [
      {
        "en": "Authentication and demo access",
        "ar": "تسجيل الدخول وحسابات العرض",
        "items": [
          {
            "en": "Synthetic demo provisioning aligns the four visible shortcuts with their standard credentials while retaining separate account permissions.",
            "ar": "توحّد تهيئة بيانات العرض اختصارات الحسابات الأربعة مع بيانات الدخول المعتادة مع الحفاظ على صلاحيات كل حساب."
          },
          {
            "en": "Login failures show the server-provided retry time; existing brute-force limits remain enforced.",
            "ar": "تعرض أخطاء الدخول وقت إعادة المحاولة الذي يرسله الخادم مع استمرار حماية محاولات الدخول المتكررة."
          }
        ]
      },
      {
        "en": "Sessions and reliability",
        "ar": "الجلسات والاستقرار",
        "items": [
          {
            "en": "Confirmed expired or revoked sessions return to login while retaining the active appearance and language. Temporary network failures and permission denials remain distinct.",
            "ar": "تعود الجلسات المؤكد انتهاؤها أو إلغاؤها إلى صفحة الدخول مع الاحتفاظ بالمظهر واللغة، مع التمييز عن أعطال الشبكة المؤقتة ورفض الصلاحيات."
          },
          {
            "en": "Identity-scoped in-flight reads reduce duplicate requests without caching responses across accounts.",
            "ar": "تقلل مشاركة القراءات الجارية ضمن هوية الحساب الطلبات المكررة دون تخزين الاستجابات بين الحسابات."
          }
        ]
      },
      {
        "en": "Workspaces and navigation",
        "ar": "مساحات العمل والتنقل",
        "items": [
          {
            "en": "New demo workspaces start with role-appropriate Composer layouts, a natural-language navigation trigger and authorized operational components. Workforce metrics use the existing organisation overview. Saved layouts and returning-user navigation are preserved.",
            "ar": "تبدأ مساحات العرض الجديدة بتخطيطات Composer المناسبة للدور وزر للتنقل باللغة الطبيعية ومكونات تشغيلية مصرح بها. تستخدم مؤشرات القوى العاملة بيانات المؤسسة الحالية مع الحفاظ على التخطيطات المحفوظة وتنقل المستخدم العائد."
          },
          {
            "en": "Modules use consistent workspace surfaces and shared Back/Forward navigation while retaining their own inner cards, deep links and browser history.",
            "ar": "تستخدم الوحدات أسطحاً متناسقة وتنقل الرجوع والتقدم المشترك مع الاحتفاظ بالبطاقات الداخلية والروابط المباشرة وسجل المتصفح."
          },
          {
            "en": "Redundant profile-era Back controls were removed from Grievances, Payroll Details and Resignations; contextual detail navigation remains.",
            "ar": "أزيلت أزرار الرجوع القديمة إلى الملف من الشكاوى وتفاصيل الرواتب والاستقالات مع الاحتفاظ بتنقل التفاصيل."
          },
          {
            "en": "Module headings include their corresponding icons. Communications, Grievances, Semantic Intelligence and Performance use distinct symbols; Semantic Intelligence uses a processor.",
            "ar": "تتضمن عناوين الوحدات أيقوناتها، وللتواصل والشكاوى والذكاء الدلالي والأداء رموز مميزة مع استخدام المعالج للذكاء الدلالي."
          }
        ]
      },
      {
        "en": "Mobile layout and navigation",
        "ar": "تخطيط الهاتف والتنقل",
        "items": [
          {
            "en": "Active navigation searches place matching results first and hide unrelated quick actions and recent items until the query is cleared.",
            "ar": "تظهر نتائج البحث النشط أولاً وتختفي الإجراءات السريعة والعناصر الأخيرة غير المرتبطة حتى مسح الاستعلام."
          },
          {
            "en": "Blocking dialogs suppress floating mobile navigation so actions remain accessible; responsive module and Communications layouts avoid nested framing.",
            "ar": "تخفي الحوارات المانعة شريط الهاتف العائم لإبقاء الإجراءات متاحة، وتتجنب تخطيطات الوحدات والتواصل الإطارات المتداخلة."
          }
        ]
      },
      {
        "en": "Audit Trail",
        "ar": "سجل التدقيق",
        "items": [
          {
            "en": "Workspace routing parameters are separated from Audit filters. All modules omits the API module filter, including warm navigation, refresh and history restoration.",
            "ar": "فُصلت معاملات تنقل مساحة العمل عن مرشحات التدقيق، ولا يرسل خيار كل الوحدات مرشح الوحدة إلى الواجهة البرمجية، بما يشمل التنقل السريع والتحديث واستعادة السجل."
          }
        ]
      },
      {
        "en": "Weekly Roster and attendance",
        "ar": "الجدول الأسبوعي والحضور",
        "items": [
          {
            "en": "The roster retains one auto-save indicator, removes the duplicate Week View badge and presents one primary leave action per view. Scheduling and save behavior are unchanged.",
            "ar": "يحتفظ الجدول بمؤشر حفظ تلقائي واحد ويزيل شارة العرض الأسبوعي المكررة ويعرض إجراء إجازة رئيسياً واحداً لكل عرض دون تغيير الجدولة أو الحفظ."
          },
          {
            "en": "Scrollable roster tabs keep readable labels, an overflow hint, visible selection and RTL-aware keyboard navigation.",
            "ar": "تحافظ تبويبات الجدول القابلة للتمرير على وضوح النص ومؤشر التمرير وظهور التحديد وتنقل لوحة المفاتيح باتجاه RTL."
          }
        ]
      },
      {
        "en": "Workflow actions and close controls",
        "ar": "إجراءات العمل وأزرار الإغلاق",
        "items": [
          {
            "en": "Approve, Reject and withdrawal actions use consistent geometry, feedback and duplicate-submission protection. Negative actions retain semantic red states across themes.",
            "ar": "تستخدم إجراءات الموافقة والرفض والسحب أبعاداً وتغذية راجعة وحماية من الإرسال المكرر متناسقة، وتحافظ الإجراءات السلبية على اللون الأحمر الدلالي عبر السمات."
          },
          {
            "en": "Dialog, widget and advanced-editor close controls reuse the established shared X appearance while retaining their original actions, confirmations and keyboard behavior.",
            "ar": "تعيد أزرار إغلاق الحوارات واللوحات والمحرر المتقدم استخدام شكل X المشترك مع الحفاظ على الإجراءات والتأكيدات وسلوك لوحة المفاتيح."
          }
        ]
      },
      {
        "en": "Appearance and scrollbars",
        "ar": "المظهر وأشرطة التمرير",
        "items": [
          {
            "en": "Rounded native scrollbars follow built-in and custom palettes, light/dark mode and RTL. The compact navigation rail intentionally keeps its scrollbar hidden while remaining scrollable.",
            "ar": "تتبع أشرطة التمرير الأصلية المستديرة السمات واللوحات المخصصة والوضعين الفاتح والداكن وRTL، بينما يخفي شريط التنقل المختصر مؤشر التمرير عمداً مع بقائه قابلاً للتمرير."
          }
        ]
      },
      {
        "en": "Release announcements and Help",
        "ar": "إشعارات الإصدارات والمساعدة",
        "items": [
          {
            "en": "The fingerprint indicator and compact invitation remain unread until explicit dismissal or viewing the announcement. Opening the drawer never acknowledges a release.",
            "ar": "يبقى مؤشر البصمة والإشعار المختصر غير مقروءين حتى التجاهل الصريح أو عرض الإعلان، ولا يؤدي فتح قائمة التنقل إلى الإقرار بالإصدار."
          },
          {
            "en": "Acknowledgement is saved for the account in this browser. The temporary drawer entry disappears after acknowledgement; permanent Update history is available in Help.",
            "ar": "يُحفظ الإقرار للحساب في هذا المتصفح، ويختفي إدخال الإصدار المؤقت بعده، ويبقى سجل التحديثات متاحاً دائماً داخل المساعدة."
          }
        ]
      },
      {
        "en": "Application security",
        "ar": "أمان التطبيق",
        "items": [
          {
            "en": "Shared-demo identity protection normalizes equivalent route spellings before applying existing authorization checks. Tenant isolation and role boundaries remain enforced.",
            "ar": "توحّد حماية هويات العرض المشتركة صيغ المسارات المتكافئة قبل تطبيق فحوص التفويض القائمة، مع استمرار عزل الشركات وحدود الأدوار."
          }
        ]
      },
      {
        "en": "Deployment safeguards",
        "ar": "ضوابط حماية النشر",
        "items": [
          {
            "en": "Native ARM64-qualified deployment safeguards include sanitized traffic logging, bounded log rotation, concurrency admission and read-only container roots. Request-rate proposals remain in observation mode; additional infrastructure work is deferred.",
            "ar": "تشمل ضوابط النشر المختبرة على أجهزة ARM64 الأصلية سجلات مرور منقحة وتدويراً محدوداً وقبولاً للطلبات وفق التزامن وجذور حاويات للقراءة فقط. تبقى مقترحات معدلات الطلبات في وضع المراقبة، وتؤجَّل أعمال البنية التحتية الإضافية."
          }
        ]
      }
    ]
  }
];
export function releaseViewedKey(owner:string){return 'stanza.releases.viewed.v1:'+owner;}
