// Public display and discovery metadata. A descriptor carries no access grant.
const metric = (id, unit, arabicLabel, description, arabicDescription) => ({
  id, unit, source: '/summary/' + id,
  label: { en: id[0].toUpperCase() + id.slice(1).replaceAll('_', ' '), ar: arabicLabel },
  description: { en: description, ar: arabicDescription },
});

export const reportDescriptors = {
  attendance_summary: {
    title: ['Attendance summary', 'ملخص الحضور'],
    filters: [],
    metrics: [
      metric("clocked_in_days", "days", "أيام تسجيل الحضور", "Employee-local dates with a clock-in inside the window, summed across employees.", "عدد التواريخ المحلية التي بدأ فيها تسجيل الحضور خلال الفترة، مجموعاً لكل الموظفين."),
      metric("recorded_hours", "hours", "الساعات المسجلة", "Closed clock intervals clipped to the window, including breaks.", "زمن سجلات الدوام المغلقة داخل الفترة، شاملاً الاستراحات."),
      metric("open_logs", "logs", "السجلات المفتوحة", "Unclosed logs overlapping this window as of execution.", "السجلات غير المغلقة المتداخلة مع الفترة وقت التنفيذ."),
      metric("break_minutes", "minutes", "دقائق الاستراحة المسجلة", "Closed recorded break minutes overlapping the window.", "الدقائق الواقعة داخل الفترة من الاستراحات المسجلة والمغلقة."),
      metric("approved_leave_requests", "requests", "طلبات الإجازة المعتمدة", "Approved requests intersecting the window.", "طلبات الإجازة المعتمدة التي تتقاطع مع الفترة."),
      metric("missing_clock_ins", "shifts", "مناوبات تستلزم مراجعة الحضور", "Finished scheduled shifts starting in the window with no linked or overlapping log and no approved leave on any local shift date. A review signal only.", "مناوبات مجدولة مكتملة بدأت ضمن الفترة بلا سجل مرتبط أو متداخل وبلا إجازة معتمدة في أي يوم محلي للمناوبة. مؤشر للمراجعة فقط."),
    ],
  },
  team_roster: {
    title: ['Team roster', 'جدول المناوبات'],
    filters: [],
    metrics: [
      metric("shifts", "shifts", "المناوبات", "Confirmed scheduled shifts overlapping the window.", "المناوبات المجدولة المؤكدة المتداخلة مع الفترة."),
      metric("shift_hours", "hours", "ساعات المناوبة", "Scheduled employee-hours clipped to the window. Concurrent employees contribute separately.", "ساعات المناوبات ضمن الفترة، وتُحسب لكل موظف على حدة حتى عند التزامن."),
      metric("scheduled_breaks", "breaks", "الاستراحات المجدولة", "Planned break intervals intersecting the window.", "فترات الاستراحة المخططة المتقاطعة مع الفترة."),
      metric("scheduled_break_minutes", "minutes", "دقائق الاستراحات المجدولة", "Planned break minutes clipped to the window.", "الدقائق الواقعة داخل الفترة من الاستراحات المخططة."),
      metric("exceptions", "shifts", "الاستثناءات", "Shifts carrying one or more saved override codes.", "المناوبات التي تحمل رمز استثناء محفوظاً واحداً على الأقل."),
    ],
  },
  leave_summary: {
    title: ['Leave summary', 'ملخص الإجازات'],
    filters: ['status'],
    metrics: [
      metric("approved", "requests", "معتمد", "Approved requests overlapping the window.", "طلبات معتمدة تتداخل مع الفترة."),
      metric("pending", "requests", "قيد المراجعة", "Pending requests overlapping the window.", "طلبات معلقة تتداخل مع الفترة."),
      metric("rejected", "requests", "مرفوض", "Rejected requests overlapping the window.", "طلبات مرفوضة تتداخل مع الفترة."),
      metric("request_days", "days", "أيام الطلبات", "Inclusive calendar days intersecting the window across selected requests. Overlaps count per request. These are not worked or absent days.", "أيام تقويمية تشمل الطرفين داخل الفترة، ويُحسب التداخل لكل طلب على حدة. لا تدل على أيام عمل أو غياب."),
    ],
  },
};

export const reportIds = Object.keys(reportDescriptors);
export const leaveStatuses = ['approved', 'pending', 'rejected'];
export function reportParameterNames(id) {
  return ['from', 'to', 'timezone', 'scope', 'employeeId', 'page', 'pageSize', ...reportDescriptors[id].filters];
}

export function publicMetricDefinitions(id) {
  return Object.fromEntries(reportDescriptors[id].metrics.map(m => [m.id, m.description.en]));
}
