// JSON stdin/stdout adapter for the existing Animation pack.
import { readFileSync } from 'node:fs';
import { planInteriorDirection } from './interiorHybridDirector.ts';
try {
  const input = JSON.parse(readFileSync(0,'utf8'));
  process.stdout.write(JSON.stringify(planInteriorDirection(input)) + '\n');
} catch (error) {
  process.stdout.write(JSON.stringify({status:'HOLD',reason:String(error.message || error)}) + '\n');
  process.exitCode=2;
}
