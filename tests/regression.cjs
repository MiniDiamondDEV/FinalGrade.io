// Run with Playwright installed: node tests/regression.cjs
// Optional FG_CHROMIUM_PATH selects an existing Chromium executable.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const server=require('http').createServer((req,res)=>{res.end(require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html')))}).listen(8765);
server.unref();
(async()=>{
const browser=await chromium.launch({headless:true, executablePath:process.env.FG_CHROMIUM_PATH || undefined, args:['--no-sandbox','--disable-gpu']});const page=await browser.newPage({viewport:{width:1365,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::'))errors.push(m.text())});
await page.goto('http://localhost:8765');
await page.evaluate(()=>{localStorage.setItem('fg_intro_seen_v26410','1');localStorage.setItem('gradeCalculatorData_v2',JSON.stringify({categories:[{name:'Practice',weight:100,assignments:[{name:'Flag regression',gradedPts:'85',totalPts:'100',multiplierPts:'1'},{name:'Second assignment',gradedPts:'95',totalPts:'100',multiplierPts:'1'}]},{name:'Practice',weight:0,assignments:[{name:'Duplicate category target',gradedPts:'70',totalPts:'100',multiplierPts:'1'}]}],settings:{}}))});
await page.reload();await page.waitForTimeout(3800);await page.evaluate(()=>window.navigateToView('teacher'));
const state=()=>page.locator('#teacherView .assignment').first().evaluate(row=>({value:row.querySelector('.graded-pts-input').value,locked:row.querySelector('.graded-pts-input').readOnly,backup:row.dataset.scoreBeforeFlag,flag:row.querySelector('.status-dropdown-main').value}));
const flag=async value=>{await page.locator('#teacherView .assignment').first().locator('.status-dropdown-main').selectOption(value,{force:true});await page.waitForTimeout(80)};
const score=async value=>{await page.locator('#teacherView .assignment').first().evaluate((row,value)=>{const input=row.querySelector('.graded-pts-input');input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))},value);await page.waitForTimeout(80)};
assert.equal(await page.locator('#taskbarSaveBtn').isVisible(),false);
await flag('Missing');assert.deepEqual(await state(),{value:'0',locked:true,backup:'85',flag:'Missing'});assert.equal(await page.locator('#taskbarSaveBtn').isVisible(),true);
await flag('Cheated');assert.equal((await state()).backup,'85');await page.evaluate(()=>window.manualSaveGradebook());assert.equal(await page.locator('#taskbarSaveBtn').isVisible(),false);
await page.reload();await page.waitForTimeout(3800);await page.evaluate(()=>window.navigateToView('teacher'));assert.equal((await state()).backup,'85');await flag('');assert.equal((await state()).value,'85');assert.equal((await state()).locked,false);
await score('85D');assert.equal((await state()).value,'85');assert.equal((await state()).locked,true);await page.evaluate(()=>window.manualSaveGradebook());await page.reload();await page.waitForTimeout(3800);await page.evaluate(()=>window.navigateToView('teacher'));assert.equal((await state()).locked,true);await flag('Incomplete');assert.equal((await state()).value,'85');assert.equal((await state()).locked,false);
await score('72');assert.equal((await state()).flag,'Incomplete');await score('M');assert.equal((await state()).backup,'72');await flag('Incomplete');assert.equal((await state()).value,'72');await flag('TurnedIn');assert.equal((await state()).value,'72');
await flag('Late');await page.locator('.assignment').first().locator('.status-dropdown-secondary').selectOption('Dropped',{force:true});await flag('Missing');await flag('Late');await page.waitForTimeout(350);assert.equal((await state()).value,'72');assert.equal((await state()).locked,false);
await flag('Missing');await page.evaluate(()=>window.manualSaveGradebook());await page.evaluate(()=>window.navigateToView('student'));await page.locator('[data-student-section="assignments"]').click();assert.equal(await page.locator('.ic-assignment-list-score').filter({hasText:/missing.*0\/100/i}).count(),1);

await page.evaluate(()=>window.navigateToView('teacher'));
await page.locator('#taskbarSettingsBtn').click();assert.equal(await page.locator('#taskbarSettingsMenu').isVisible(),true);await page.locator('#taskbarSettingsMenu [data-taskbar-action="settings"]').click();assert.equal(await page.locator('#settingsView').isVisible(),true);await page.getByRole('tab',{name:'Assignment Details'}).click();assert.equal(await page.locator('#studentAssignmentDisplaySettings').isVisible(),true);
await page.evaluate(()=>window.navigateToView('teacher'));
await page.locator('#bulkDeleteAssignmentsBtn').click();assert.equal(await page.locator('#removeAssignmentsBulkModal').isVisible(),true);await page.locator('.assignment-checkbox').last().check();await page.locator('#confirmDeleteAssignmentsBtn').click();assert.equal(await page.locator('#teacherView .assignment').count(),2);assert.equal(await page.locator('#teacherView .category').first().locator('.assignment').count(),2);
await page.locator('#viewAllAssignmentsBtn').click();
const managerClose = page.getByRole('button', {name:'Close all grade assignments'});
await managerClose.focus();
await page.keyboard.press('Enter');
await page.locator('#removeAssignmentsModal').waitFor({state:'hidden'});

const launchTransfer = page.getByRole('button', {name:'Import / Export Assignments'});
const transfer = page.getByRole('dialog', {name:'Import / Export Assignments'});
const transferCategory = transfer.getByLabel('Category');
const transferFormat = transfer.getByLabel('Format');
const transferData = transfer.locator('textarea');
const rows = page.locator('#teacherView .category');
const assignmentData = (categoryIndex, assignmentIndex) => rows.nth(categoryIndex).locator('.assignment').nth(assignmentIndex).evaluate(row => ({
  name: row.querySelector('.assn-name-input').value,
  dueDate: row.querySelector('.due-date-input').value,
  totalPts: row.querySelector('.total-pts-input').value,
  multiplier: row.querySelector('.multiplier-pts-input').value,
  score: row.querySelector('.graded-pts-input').value
}));
await launchTransfer.click();
assert.deepEqual(await transferCategory.locator('option').allTextContents(), ['Practice (category 1)', 'Practice (category 2)']);
await transferCategory.selectOption('1');
await transferData.fill('Valid | | 20 | 1\nBad date | 2027-02-29 | 20 | 1');
await transfer.getByRole('button', {name:'Review import'}).click();
assert.match(await transfer.getByRole('status').textContent(), /Line 2.*valid due date/);
assert.equal(await rows.nth(1).locator('.assignment').count(), 0);
const pipe = 'Assignment Name | Due Date | Total Pts | Multiplier\n"Lab | Part ""2""" | 2027-02-28 | 0 | 0\nReading | | | ';
await transferData.fill(pipe);
await transfer.getByRole('button', {name:'Review import'}).click();
assert.equal(await transfer.getByRole('list', {name:'Import preview'}).locator('li').count(), 2);
assert.equal(await rows.nth(1).locator('.assignment').count(), 0);
await transfer.getByRole('button', {name:'Import 2 assignments'}).click();
await transfer.waitFor({state:'hidden'});
assert.deepEqual(await assignmentData(1, 0), {name:'Lab | Part "2"',dueDate:'2027-02-28',totalPts:'0',multiplier:'0',score:''});
assert.deepEqual(await assignmentData(1, 1), {name:'Reading',dueDate:'',totalPts:'',multiplier:'1',score:''});
assert.equal(await rows.first().locator('.assignment').count(), 2);
assert.equal(await page.locator('#taskbarSaveBtn').isVisible(), true);

await launchTransfer.click();
await transferCategory.selectOption('1');
await transfer.getByText('Export', {exact:true}).click();
assert.equal(await transferData.inputValue(), 'Assignment Name | Due Date | Total Pts | Multiplier\n"Lab | Part ""2""" | 2027-02-28 | 0 | 0\nReading |  |  | 1\n');
await transferFormat.selectOption('json');
const exportedJSON = await transferData.inputValue();
assert.deepEqual(JSON.parse(exportedJSON), [
  {name:'Lab | Part "2"',dueDate:'2027-02-28',totalPts:0,multiplier:0},
  {name:'Reading',dueDate:'',totalPts:null,multiplier:1}
]);
const downloaded = page.waitForEvent('download');
await transfer.getByRole('button', {name:'Download'}).click();
const exportFile = await downloaded;
assert.equal(exportFile.suggestedFilename(), 'assignments.json');
assert.equal(require('node:fs').readFileSync(await exportFile.path(), 'utf8'), exportedJSON);
await transfer.getByText('Import', {exact:true}).click();
await transfer.getByLabel('Open assignment file').setInputFiles({
  name:'assignments.json',mimeType:'application/json',buffer:Buffer.from(exportedJSON)
});
await transfer.getByRole('status').filter({hasText:'File loaded'}).waitFor();
await transferCategory.selectOption('0');
await transfer.getByRole('button', {name:'Review import'}).click();
await transfer.getByRole('button', {name:'Import 2 assignments'}).click();
await transfer.waitFor({state:'hidden'});
assert.deepEqual(await assignmentData(0, 2), await assignmentData(1, 0));
assert.deepEqual(await assignmentData(0, 3), await assignmentData(1, 1));
await page.evaluate(()=>window.manualSaveGradebook());
await page.reload();await page.waitForTimeout(3800);await page.evaluate(()=>window.navigateToView('teacher'));
assert.deepEqual(await assignmentData(0, 2), {name:'Lab | Part "2"',dueDate:'2027-02-28',totalPts:'0',multiplier:'0',score:''});
assert.deepEqual(await assignmentData(0, 3), {name:'Reading',dueDate:'',totalPts:'',multiplier:'1',score:''});

await page.setViewportSize({width:390,height:844});
await launchTransfer.click();
const transferBounds = await transfer.boundingBox();
assert(transferBounds.x >= 0 && transferBounds.x + transferBounds.width <= 390);
await page.keyboard.press('Escape');
await transfer.waitFor({state:'hidden'});
assert.equal(await launchTransfer.evaluate(element => element === document.activeElement), true);
await page.locator('#taskbarSettingsBtn').click();const r=await page.locator('#taskbarSettingsMenu').boundingBox();assert(r.x>=0&&r.x+r.width<=390);
assert.deepEqual(errors,[]);console.log('PASS assignment transfers, score flags/save/reload, duplicate-name deletion, student scores, settings, menus and mobile; no runtime errors');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
