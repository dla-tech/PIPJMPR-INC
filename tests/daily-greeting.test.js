const {test}=require('node:test');
const assert=require('node:assert/strict');
const {details,services}=require('../daily-greeting');
test('greetings and annual exceptions use Puerto Rico dates',()=>{
 assert.equal(details(new Date('2026-12-11T12:00:00-04:00')).title,'¡Feliz Navidad!');
 assert.equal(details(new Date('2026-11-26T12:00:00-04:00')).title,'Dad gracias a Dios en todo tiempo');
 assert.equal(details(new Date('2027-11-25T12:00:00-04:00')).title,'Dad gracias a Dios en todo tiempo');
 assert.equal(details(new Date('2026-11-25T12:00:00-04:00')).title,'Dios te bendiga');
 assert.equal(details(new Date('2026-12-31T23:59:59-04:00')).special,true);
 assert.equal(details(new Date('2027-01-01T23:59:59-04:00')).special,true);
 assert.equal(details(new Date('2027-01-02T00:00:00-04:00')).special,false);
});
test('tomorrow crosses month and year boundaries',()=>{
 assert.equal(details(new Date('2026-12-31T23:00:00-04:00')).key,'2027-01-01');
 assert.equal(details(new Date('2026-12-12T02:00:00Z')).key,'2026-12-12');
});
test('only tomorrow services, excluding cancellations and nonservices',()=>{
 const items=[
 {summary:'Culto de oración',start:{dateTime:'2026-12-12T19:00:00-04:00'}},
 {summary:'Escuela Bíblica',start:{date:'2026-12-12'}},
 {summary:'NO HAY CULTO',start:{date:'2026-12-12'}},
 {summary:'Limpieza del templo',start:{date:'2026-12-12'}},
 {summary:'Culto cancelado',status:'cancelled',start:{date:'2026-12-12'}},
 {summary:'Culto anterior',start:{date:'2026-12-11'}}];
 assert.deepEqual(services(items,'2026-12-12').map(e=>e.summary),['Culto de oración','Escuela Bíblica']);
});

test('family altar is included for tomorrow, but cancelled and other dates are excluded',()=>{
 const items=[
  {summary:'Altar familiar',start:{date:'2026-12-12'}},
  {summary:'Altar familiar',status:'cancelled',start:{date:'2026-12-12'}},
  {summary:'Altar familiar',start:{date:'2026-12-19'}}
 ];
 assert.deepEqual(services(items,'2026-12-12'),[items[0]]);
});
