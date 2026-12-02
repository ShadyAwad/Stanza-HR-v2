import assert from 'node:assert/strict';
import {BusinessFixtures} from './business-scenario-fixtures';

const fixtures=new BusinessFixtures();
try {
 await fixtures.setup('workspace-sources');
 const create=async(tenant:string,requester:string,summary:string)=>{
  const result=await fixtures.db.query(
   "INSERT INTO support_tickets(tenant_id,requester_id,issue_type,summary,description,urgency) VALUES($1,$2,'it_help',$3,'Synthetic chart source scope verification','normal') RETURNING id",
   [tenant,requester,summary],
  );
  return result.rows[0].id;
 };
 const adminTicket=await create(fixtures.primary,fixtures.admin.id,'Administrator source fixture');
 const employeeTicket=await create(fixtures.primary,fixtures.employee.id,'Employee source fixture');
 const foreignTicket=await create(fixtures.foreignTenant,fixtures.foreign.id,'Foreign source fixture');
 const admin=await fixtures.ok(fixtures.admin,'/api/support');
 assert(admin.tickets.some((ticket:any)=>ticket.id===adminTicket));
 assert(!admin.tickets.some((ticket:any)=>ticket.id===foreignTicket));
 const employee=await fixtures.ok(fixtures.employee,'/api/support');
 assert(employee.tickets.some((ticket:any)=>ticket.id===employeeTicket));
 assert(!employee.tickets.some((ticket:any)=>ticket.id===adminTicket));
 const restricted=await fixtures.ok(fixtures.employee,'/api/support?requesterId='+fixtures.admin.id);
 assert.deepEqual(restricted.tickets,[]);
 const foreign=await fixtures.ok(fixtures.foreign,'/api/support?tenantId='+fixtures.primary);
 assert(foreign.tickets.some((ticket:any)=>ticket.id===foreignTicket));
 assert(!foreign.tickets.some((ticket:any)=>ticket.id===adminTicket));
 const equipment=await fixtures.ok(fixtures.employee,'/api/me/assets');
 assert.deepEqual(equipment.assets,[]);
 assert.equal((await fixtures.api(null,'/api/support')).status,401);
 assert.equal((await fixtures.api(null,'/api/me/assets')).status,401);
 console.log('PASS actual chart sources: populated support records, legitimate empty assigned equipment, own-user scope, foreign tenant exclusion and unauthenticated rejection');
} finally {
 await fixtures.cleanup();
}
