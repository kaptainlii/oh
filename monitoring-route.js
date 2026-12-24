// The case is anchored to the task's exam, while the calendar uses each
// active employee's most recent exam. These are intentionally different.
(function (root, make) {
  if (typeof module === 'object' && module.exports) {
    module.exports = make(require('./monitoring-ledger.js'));
  } else root.OHRoute = make(root.OHMonitoringLedger);
})(globalThis, function(ledger) {
  'use strict';
  function journey(data, action) {
    const exam=data.exams?.find(row=>row.id===action.exam_id)??null;
    const employee=exam&&data.employees?.find(row=>row.id===exam.employee_id)||null;
    const notices=Array.isArray(data.notices)?data.notices:null;
    const notice=exam&&notices?.find(row=>row.exam_id===exam.id)||null;
    const phase=!exam?'missing':!notices?'unavailable':!notice?'unnotified':
      notice.receipt_on?'received':'awaiting';
    return {employee,exam,notice,phase,taskPhase:action.status};
  }

  // The caller supplies only the already matched records. A name elsewhere
  // cannot affect the label in this department and job.
  function hazardLabeler(rows) {
    const frequencies=new Map();
    for(const {name} of rows)frequencies.set(name,(frequencies.get(name)||0)+1);
    return row=>frequencies.get(row.name)>1?row.name+' #'+row.id:row.name;
  }

  function currentPostHazardEmpty(data,employee,matches) {
    const user=data?.user;
    if(!['admin','viewer'].includes(user?.role)||!Array.isArray(data.hazards)||matches?.length!==0||
        employee?.status!=='active'||typeof employee.department!=='string'||!employee.department.trim()||
        typeof employee.job!=='string'||!employee.job.trim()||user.department&&user.department!==employee.department)return '';
    return '当前范围暂无同岗登记，不代表无危害。';
  }

  function calendar(data,snapshot) {
    if(snapshot?.status!=='ready'||!ledger||!Array.isArray(data?.exams)||!Array.isArray(data?.employees))return null;
    const first=Date.parse(snapshot.today+'T00:00:00Z');
    const days=Array.from({length:(snapshot.windowDays||30)+1},(_,i)=>({
      date:new Date(first+i*86400000).toISOString().slice(0,10),count:0
    }));
    const latest=new Map();
    for(const exam of data.exams){
      const id=String(exam.employee_id);
      if(!ledger.hasRecord(snapshot,'employees','soon',id))continue;
      const current=latest.get(id);
      if(!current||exam.exam_date>current.exam_date||
          exam.exam_date===current.exam_date&&Number(exam.id)>Number(current.id))latest.set(id,exam);
    }
    for(const exam of latest.values()){
      const day=days[(Date.parse(exam.next_due)-first)/86400000];
      if(!day)return null;
      day.count++;
    }
    const expected=snapshot.panels.checks.rows.find(row=>row.bucket==='soon').count;
    return expected===latest.size?days:null;
  }
  return Object.freeze({journey,calendar,hazardLabeler,currentPostHazardEmpty});
});
