import {reportDescriptors} from './report-descriptors.mjs';
const metrics=Object.values(reportDescriptors).flatMap(report=>report.metrics);
export const reportLabels:Record<string,string>={
  ...Object.fromEntries(metrics.map(m=>[m.id,m.label.ar])),
  "overtime":"الساعات الإضافية","productivity":"الإنتاجية","payroll":"الرواتب","salary":"الراتب","utilization":"معدل الاستخدام","absence rate":"معدل الغياب","coverage ratio":"نسبة التغطية",
  "employee_id": "معرّف الموظف",
  "id": "المعرّف",
  "override_codes": "رموز الاستثناء",
  "start_time": "وقت البدء",
  "end_time": "وقت الانتهاء",
  "start_date": "تاريخ البدء",
  "end_date": "تاريخ الانتهاء",
  "status": "الحالة",
  "time_logs": "سجلات الدوام",
  "attendance_breaks": "استراحات الحضور",
  "roster_shifts": "المناوبات المجدولة",
  "leave_requests": "طلبات الإجازة",
  "employee": "الموظف",
  "shift": "المناوبة",
  "request": "الطلب"
};
export const reportNotes:Record<string,string>={
  ...Object.fromEntries(metrics.map(m=>[m.id,m.description.ar])),
  "ABSENCE_UNAVAILABLE": "لا تتوفر تسوية بحسب سياسة العطلات وأيام الراحة. فقدان تسجيل الحضور لا يثبت الغياب.",
  "LATE_ARRIVALS_UNAVAILABLE": "لم تُطبّق عتبة معتمدة للتأخر.",
  "OPEN_LOGS": "تُستبعد السجلات غير المغلقة من الساعات المسجلة.",
  "PARTIAL_PERMISSION": "المؤشرات والإجماليات غير المكتملة بسبب الصلاحيات تظهر كقيم غير متاحة.",
  "STAFFING_ADEQUACY_UNAVAILABLE": "الساعات المجدولة تقيس التغطية المخططة. لا تتوفر مستويات التوظيف المطلوبة."
};
