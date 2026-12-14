import { Controller, Get, Query } from '@nestjs/common';
import {
  type AccountBalance,
  type CardSpendingQuery,
  type CashProjectionQuery,
  cashProjectionQuerySchema,
  type CategoryInflationData,
  type CategoryInflationQuery,
  categoryInflationQuerySchema,
  type RealSalaryData,
  type RealSalaryQuery,
  realSalaryQuerySchema,
  cardSpendingQuerySchema,
  type DashboardQuery,
  dashboardQuerySchema,
  type YearlyQuery,
  yearlyQuerySchema,
} from '@monetro/shared';
import { todayInBuenosAires } from '@monetro/shared';
import { Decimal } from 'decimal.js';
import { sql } from 'drizzle-orm';
import { UserId } from '../../common/user-id.decorator.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { CurrenciesApi, ExchangeRatesApi } from '../currencies/index.js';
import { FixedDepositsApi } from '../fixed-deposits/index.js';
import { RecurringExpensesApi } from '../recurring-expenses/index.js';
import { cashProjection } from './dashboard.cash-projection.js';
import { followInflation, InflationApi } from '../inflation/index.js';
import { categoriesUsage } from './categories-usage.js';
import { capitalByMonth, fixedDepositsValueAt } from './dashboard.capital.js';
import { cardSpending, dashboardData, yearlyData } from './dashboard.queries.js';
import { realSalary } from './dashboard.salary.js';
import { fixedDepositsForDashboard } from './dashboard.fixed-deposits.js';

/** Solo lectura: consulta las tablas de los demás módulos con SQL directo. */
@Controller('reporting')
export class ReportingController {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly currencies: CurrenciesApi,
    private readonly fixedDeposits: FixedDepositsApi,
    private readonly recurring: RecurringExpensesApi,
    private readonly inflation: InflationApi,
    private readonly exchangeRates: ExchangeRatesApi,
  ) {}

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

  /** Saldo de hoy y proyección de caja por días y por mes, con lo ya comprometido y los supuestos pedidos. */
  @Get('cash-projection')
  cashProjection(
    @UserId() userId: string,
    @Query({ schema: cashProjectionQuerySchema }) query: CashProjectionQuery,
  ) {
    const rate = query.convert === 'true' ? this.currencies.dollarRate() : null;
    return cashProjection(
      this.db,
      { recurring: this.recurring },
      userId,
      query,
      rate?.sell ?? null,
    );
  }

  /** Datos de todas las cards del dashboard, convertidos a la moneda pedida. */
  @Get('dashboard')
  async dashboard(
    @UserId() userId: string,
    @Query({ schema: dashboardQuerySchema }) query: DashboardQuery,
  ) {
    const rate = query.convert === 'true' ? this.currencies.dollarRate() : null;
    const today = todayInBuenosAires();
    const [data, deposits] = await Promise.all([
      dashboardData(this.db, userId, query, rate),
      this.fixedDeposits.list(userId),
    ]);
    // Capital mes a mes: siempre los 12 meses del año del período (los futuros salen vacíos).
    const year = query.to.slice(0, 4);
    const capital = await capitalByMonth(
      this.db,
      this.fixedDeposits,
      userId,
      { currency: query.currency, from: `${year}-01-01`, until: `${year}-12-01`, today },
      rate,
    );
    // Balance histórico: el saldo de las cuentas más el valor de todos los plazos fijos, cada uno una vez.
    const fixed = await fixedDepositsValueAt(
      this.db,
      this.fixedDeposits,
      userId,
      { currency: query.currency, today },
      rate?.sell ?? null,
      data.balances.map((b) => b.date),
    );
    const balances = data.balances.map((b) => ({
      ...b,
      balance: new Decimal(b.balance).plus(fixed.get(b.date) ?? 0).toFixed(2),
    }));
    return {
      ...data,
      balances,
      capital,
      fixedDeposits: fixedDepositsForDashboard(deposits, query.currency, rate?.sell ?? null, today),
    };
  }

  /** Uso de cada categoría: movimientos, último uso y reglas que la asignan. */
  @Get('categories')
  categories(@UserId() userId: string) {
    return categoriesUsage(this.db, userId);
  }

  /** Gastos con tarjeta entre dos meses: por mes y por categoría. */
  @Get('card-spending')
  cardSpending(
    @UserId() userId: string,
    @Query({ schema: cardSpendingQuerySchema }) query: CardSpendingQuery,
  ) {
    return cardSpending(
      this.db,
      userId,
      query,
      query.convert === 'true' ? this.currencies.dollarRate() : null,
    );
  }

  /** Año calendario de una moneda: meses, saldo al cierre y la categoría pedida. */
  @Get('yearly')
  yearly(@UserId() userId: string, @Query({ schema: yearlyQuerySchema }) query: YearlyQuery) {
    return yearlyData(
      this.db,
      this.fixedDeposits,
      userId,
      query,
      query.convert === 'true' ? this.currencies.dollarRate() : null,
    );
  }

  /** Lo que se pagó en una categoría cada mes del año, contra lo que habría costado siguiendo el IPC. */
  @Get('category-inflation')
  async categoryInflation(
    @UserId() userId: string,
    @Query({ schema: categoryInflationQuerySchema }) query: CategoryInflationQuery,
  ): Promise<CategoryInflationData> {
    const yearly = await yearlyData(
      this.db,
      this.fixedDeposits,
      userId,
      { ...query, convert: 'false' },
      null,
    );
    const { points, lastIpcMonth, summary } = followInflation(
      yearly.months.map((m) => ({ month: m.month, paid: m.categoryExpense })),
      this.inflation.ipc(),
    );
    return {
      currency: yearly.currency,
      year: yearly.year,
      firstYear: yearly.firstYear,
      categoryId: yearly.categoryId,
      lastIpcMonth,
      months: points,
      summary,
    };
  }

  /** Cobros de una categoría por mes del año, en pesos y en dólares del día de cobro, contra el IPC. */
  @Get('real-salary')
  realSalary(
    @UserId() userId: string,
    @Query({ schema: realSalaryQuerySchema }) query: RealSalaryQuery,
  ): Promise<RealSalaryData> {
    return realSalary(this.db, this.exchangeRates, this.inflation.ipc(), userId, query);
  }
}
