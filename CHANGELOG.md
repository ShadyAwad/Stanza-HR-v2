# Changelog

## 2.2.0 — 2026-12-11

Stability, Interface & User Experience

Official release date: December 11, 2026. The application improvements below are included in this release; deployment safeguards and deferred work are identified separately.

### Authentication and demo access
- Synthetic demo provisioning aligns the four visible shortcuts with their standard credentials while retaining separate account permissions.
- Login failures show the server-provided retry time; existing brute-force limits remain enforced.

### Sessions and reliability
- Confirmed expired or revoked sessions return to login while retaining the active appearance and language. Temporary network failures and permission denials remain distinct.
- Identity-scoped in-flight reads reduce duplicate requests without caching responses across accounts.

### Workspaces and navigation
- First-use synthetic demo Composer presets for Full Demo, HR/Hiring, Manager and Employee; authorized organisation overview, existing operational components, viewport-deferred reads and shared Attendance status. Saved layouts and explicit navigation remain unchanged.
- Modules use consistent workspace surfaces and shared Back/Forward navigation while retaining their own inner cards, deep links and browser history.
- Redundant profile-era Back controls were removed from Grievances, Payroll Details and Resignations; contextual detail navigation remains.
- Module headings include their corresponding icons; Communications, Grievances, Semantic Intelligence and Performance have distinct symbols, with a processor for Semantic Intelligence.

### Mobile layout and navigation
- Active navigation searches place matching results first and hide unrelated quick actions and recent items until the query is cleared.
- Blocking dialogs suppress floating mobile navigation so actions remain accessible; responsive module and Communications layouts avoid nested framing.

### Audit Trail
- Workspace routing parameters are separated from Audit filters. All modules omits the API module filter, including warm navigation, refresh and history restoration.

### Weekly Roster and attendance
- The roster retains one auto-save indicator, removes the duplicate Week View badge and presents one primary leave action per view. Scheduling and save behavior are unchanged.
- Scrollable roster tabs keep readable labels, an overflow hint, visible selection and RTL-aware keyboard navigation.

### Workflow actions and close controls
- Approve, Reject and withdrawal actions use consistent geometry, feedback and duplicate-submission protection. Negative actions retain semantic red states across themes.
- Dialog, widget and advanced-editor close controls reuse the established shared X appearance while retaining their original actions, confirmations and keyboard behavior.

### Appearance and scrollbars
- Rounded native scrollbars follow built-in and custom palettes, light/dark mode and RTL. The compact navigation rail intentionally keeps its scrollbar hidden while remaining scrollable.

### Release announcements and Help
- The fingerprint indicator and compact invitation remain unread until explicit dismissal or viewing the announcement. Opening the drawer never acknowledges a release.
- Acknowledgement is saved for the account in this browser. The temporary drawer entry disappears after acknowledgement; permanent Update history is available in Help.

### Application security
- Shared-demo identity protection normalizes equivalent route spellings before applying existing authorization checks. Tenant isolation and role boundaries remain enforced.

### Deployment safeguards
- Native ARM64-qualified deployment safeguards include sanitized traffic logging, bounded log rotation, concurrency admission and read-only container roots. Request-rate proposals remain in observation mode; additional infrastructure work is deferred.

Earlier releases have no authoritative versioned release-note archive. Git history remains the source for their changes.
