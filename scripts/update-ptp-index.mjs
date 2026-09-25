import fs from 'fs';

const indexPath = '/Users/patelhetnileshbhai/Desktop/ptp_readings/txt/index.txt';
const content = fs.readFileSync(indexPath, 'utf8');
const lines = content.split('\n');

let idx = 1;
const updatedLines = [];
let camCount = 0;
let pendingCount = 0;

for (const line of lines) {
  if (line.includes('[Source:')) {
    const ptpId = 'ptp' + (idx < 10 ? '0' + idx : idx);
    idx++;
    const isCam = /\[Source:\s*Cambridge IELTS (?:[1-9]|1\d|2[0-1]),\s*Test\s*\d+\]/i.test(line);
    const sourceMatch = line.match(/\[Source:\s*([^\]]+)\]/);
    const passagesPart = line.substring(line.indexOf('->'));
    
    if (isCam) {
      camCount++;
      updatedLines.push(`- ${ptpId} [Status: ALREADY_IN_DB - SKIP] [Source: ${sourceMatch[1]}] ${passagesPart}`);
    } else {
      pendingCount++;
      updatedLines.push(`- ${ptpId} [Status: PENDING] [Source: ${sourceMatch[1]}] ${passagesPart}`);
    }
  }
}

console.log(`Processed: Cambridge=${camCount}, Pending=${pendingCount}, Total=${camCount + pendingCount}`);

const header = [
  '================================================================================',
  'PTP READINGS MASTER INDEX & INGESTION TRACKER',
  '================================================================================',
  'TOTAL PAPERS: ' + (camCount + pendingCount),
  '  - ALREADY_IN_DB - SKIP : ' + camCount + ' papers (Cambridge IELTS 1 through 21, Tests 1-4)',
  '  - PENDING INGESTION     : ' + pendingCount + ' papers (Official Guide, Practice Tests Plus, Trainers, Recent Actuals)',
  '',
  'SUMMARY OF PENDING PAPERS BY SOURCE:',
  '  * The Official Cambridge Guide to IELTS : 8 papers (ptp81 - ptp88)',
  '  * IELTS Practice Tests Plus 1          : 5 papers (ptp105 - ptp109)',
  '  * IELTS Practice Tests Plus 2          : 6 papers (ptp110 - ptp115)',
  '  * IELTS Practice Tests Plus 3          : 7 papers (ptp116 - ptp121)',
  '  * Cambridge IELTS Trainer 1            : 5 papers (ptp122 - ptp126)',
  '  * IELTS Recent Actual Tests Vol 1-5    : 30 papers (ptp93 - ptp104, ptp127 - ptp144)',
  "  * Barron's IELTS Practice Exams        : 2 papers (ptp40, ptp42)",
  '  * British Council - Road to IELTS       : 1 paper (ptp10)',
  '  * IELTS Recent Actual / Past Papers    : 171 papers (ptp11, ptp41, ptp43-ptp76, ptp145-ptp319)',
  '================================================================================',
  ''
].join('\n');

fs.writeFileSync(indexPath, header + updatedLines.join('\n') + '\n', 'utf8');
console.log('Successfully updated', indexPath);
