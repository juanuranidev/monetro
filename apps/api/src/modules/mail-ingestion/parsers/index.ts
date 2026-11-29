import type { BankParser } from './bank-parser.js';
import { santanderParser } from './santander/santander.parser.js';

export const bankParsers: BankParser[] = [santanderParser];
