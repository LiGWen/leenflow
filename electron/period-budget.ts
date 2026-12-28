import { randomUUID } from 'node:crypto';
import type { Policy } from '../shared/routing';
import { charge, reported, type Charge, type Meter } from '../shared/usage';

// Only requests made while a period limit is enabled are retained. The random
// reference lets a manual invoice update a charge without storing a prompt.
export type PeriodEntry = { id: string; date: string; cost?: Charge };
export function localDay(now: Date) {
  return [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
}
export function readPeriods(raw: PeriodEntry[] = [], now = new Date()) {
  if (!Array.isArray(raw) || raw.length > 50000 || raw.some(row =>
    !row || typeof row.id !== 'string' || row.id.length !== 36 ||
    typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
    (row.cost !== undefined && !charge(row.cost))
  ) || new Set(raw.map(r=>r.id)).size !== raw.length) throw Error('周期用量记录无效。');
  return raw.filter(row=>row.date.slice(0,7) >= localDay(now).slice(0,7));
}
export function reservePeriod(rows: PeriodEntry[], policy: Policy, estimate: number | undefined, now = new Date()) {
  const date = localDay(now);
  for (const [limit, prefix, label] of [[policy.daily,date,'每日'],[policy.monthly,date.slice(0,7),'每月']] as const) {
    if (!limit) continue;
    let spent = 0;
    for (const row of rows) {
      if (!row.date.startsWith(prefix)) continue;
      if (!row.cost || row.cost.currency !== policy.currency)
        throw Error(`${label}预算：存在进行中、费用未知或币种不符的请求，请等待或核对账单。`);
      spent += row.cost.amount;
    }
    if (spent >= limit || spent + (estimate ?? 0) > limit + 1e-10)
      throw Error(`已达到或预计超过${label}费用预算。`);
  }
  if(rows.length>=50000)throw Error('当月周期用量记录已达上限。');
  return { id: randomUUID(), date };
}
export function settlePeriod(rows: PeriodEntry[], meter: Meter) {
  if (!meter.periodId) return rows;
  return rows.map(row=>row.id===meter.periodId ? {...row,cost:charge(meter.invoice)??reported(meter)} : row);
}
