const fs = require('fs');
let code = fs.readFileSync('ui.js', 'utf8');

const domReplacements = [
  'btnOpenSettings', 'btnOpenReports', 'activeSellerBadge', 
  'tabReports', 'tabSettings', 'pinLockscreen', 
  'btnKeypadClear', 'btnKeypadUnlock', 'pinErrorMsg', 
  'chkEnablePin', 'pinInputGroup', 'setupPinCode', 
  'selectActiveSeller', 'btnEditSellers', 'setupDefaultLimit', 
  'setupWarnThreshold', 'setupPaymentPhone', 'setupQrFile', 
  'qrThumbnailPreview', 'btnClearQr', 'modalReports', 
  'btnCloseReports', 'reportTotalOutstanding', 'reportDebtorsCount', 
  'reportListContainer'
];

domReplacements.forEach(id => {
  const regex = new RegExp(id + ':\\s*document\\.getElementById\\([\'\"]' + id + '[\'\"]\\)', 'g');
  code = code.replace(regex, id + ': document.getElementById(\'' + id + '\') || document.createElement(\'div\')');
});

code = code.replace(/pinDigits:\s*\[[\s\S]*?\],/, 'pinDigits: [],');

fs.writeFileSync('ui.js', code);
console.log('Patched DOM references in ui.js');
