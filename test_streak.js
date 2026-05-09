const { subDays, format } = require('date-fns');
let currentDate = new Date('2026-05-09');
let i = 0;
let start = Date.now();
try {
  while (true) {
    const dateStr = format(currentDate, "yyyy-MM-dd");
    currentDate = subDays(currentDate, 1);
    i++;
  }
} catch (e) {
  console.log(`Took ${Date.now() - start}ms to do ${i} iterations. Error: ${e.message}`);
}
