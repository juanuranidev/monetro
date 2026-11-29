import { Controller, Get } from '@nestjs/common';
import type { AccountBalance } from '@monetro/shared';
import { sql } from 'drizzle-orm';
import { UserId } from '../../common/user-id.decorator.js';
import { type Db, InjectDb } from '../../database/database.module.js';

/** Solo lectura: consulta las tablas de los demás módulos con SQL directo. */
@Controller('reporting')
export class ReportingController {
  constructor(@InjectDb() private readonly db: Db) {}

  /**
   * Saldo = saldo inicial + ingresos − gastos confirmados de la cuenta.
   * Los consumos con tarjeta no cuentan: impactan en la cuenta recién cuando se paga el resumen.
   */
  @Get('account-balances')
  async accountBalances(@UserId() userId: string) {
    const { rows } = await this.db.execute<{ accountId: string; balance: string }>(sql`
      select a.id as "accountId",
             (a.initial_balance + coalesce(sum(
               case when t.type = 'income' then t.amount else -t.amount end
             ), 0))::text as balance
      from accounts a
      left join transactions t
        on t.account_id = a.id
       and t.deleted_at is null
       and t.status = 'confirmed'
       and t.credit_card_id is null
      where a.user_id = ${userId} and a.deleted_at is null
      group by a.id
    `);
    return rows satisfies AccountBalance[];
  }
}
