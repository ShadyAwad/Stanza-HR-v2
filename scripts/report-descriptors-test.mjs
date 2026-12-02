import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {reportDescriptors, reportIds, reportParameterNames, leaveStatuses} from '../src/lib/report-descriptors.mjs';

const expected = {
  attendance_summary: {clocked_in_days:'days', recorded_hours:'hours', open_logs:'logs', break_minutes:'minutes', approved_leave_requests:'requests', missing_clock_ins:'shifts'},
  team_roster: {shifts:'shifts', shift_hours:'hours', scheduled_breaks:'breaks', scheduled_break_minutes:'minutes', exceptions:'shifts'},
  leave_summary: {approved:'requests', pending:'requests', rejected:'requests', request_days:'days'},
};
for (const [id, units] of Object.entries(expected)) {
  test(id + ' public descriptors', () => {
    const report = reportDescriptors[id];
    assert.match(report.title[0], /[A-Za-z]/);
    assert.match(report.title[1], /\p{Script=Arabic}/u);
    assert.deepEqual(report.metrics.map(m => m.id), Object.keys(units));
    const filters = id === 'leave_summary' ? ['status'] : [];
    assert.deepEqual(report.filters, filters);
    assert.deepEqual(reportParameterNames(id), ['from','to','timezone','scope','employeeId','page','pageSize', ...filters]);
    for (const metric of report.metrics) {
      assert.equal(metric.unit, units[metric.id]);
      assert.equal(metric.source, '/summary/' + metric.id);
      for (const field of [metric.label, metric.description]) {
        assert.match(field.en, /[A-Za-z]/);
        assert.match(field.ar, /\p{Script=Arabic}/u);
      }
    }
  });
}

test('default MCP shares report IDs and statuses while restricting targets', async () => {
  const fixture = JSON.parse(await readFile(new URL('./report-mcp-default-schemas.json', import.meta.url)));
  const {properties} = fixture.find(t => t.name === 'run_report').inputSchema;
  assert.deepEqual(reportIds, properties.reportId.enum);
  assert.deepEqual(leaveStatuses, properties.parameters.properties.status.enum);
  assert.deepEqual(properties.parameters.properties.scope.enum, ['self','team','company']);
  assert.equal(Object.hasOwn(properties.parameters.properties, 'employeeId'), false);
});

test('browser descriptor is standalone and the report panel never imports the service', async () => {
  const descriptor = 'src/lib/report-descriptors.mjs';
  const bundle = await build({entryPoints:[descriptor,'src/components/command-palette/ReportPanel.tsx'],outdir:'out',bundle:true,write:false,platform:'browser',format:'esm',metafile:true});
  assert.deepEqual(bundle.metafile.inputs[descriptor].imports, []);
  assert.ok(Object.keys(bundle.metafile.inputs).every(file => !/(?:^|\/)src\/server\/|node_modules\/pg\//.test(file)));
  for (const output of bundle.outputFiles) {
    assert.doesNotMatch(output.text, /pg_try_advisory_xact_lock|resolveScopedPermission|SELECT e\.id AS employee_id|SELECT s\.id,s\.employee_id/);
  }
});
