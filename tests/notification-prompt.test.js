const {test} = require('node:test');
const assert = require('node:assert/strict');
const {eligible} = require('../notification-prompt');
const base = {installed:true,supported:true,permission:'default',remindAfter:0,now:1000};
test('invites installed supported apps with no permission',()=>assert.equal(eligible(base),true));
test('does not invite ordinary browser visits or unsupported devices',()=>{
 assert.equal(eligible({...base,installed:false}),false);
 assert.equal(eligible({...base,supported:false}),false);
});
test('does not invite users with permission',()=>assert.equal(eligible({...base,permission:'granted'}),false));
test('respects reminder deadline including exact boundary',()=>{
 assert.equal(eligible({...base,remindAfter:1001}),false);
 assert.equal(eligible({...base,remindAfter:1000}),true);
});
test('blocked users can receive settings guidance',()=>assert.equal(eligible({...base,permission:'denied'}),true));
