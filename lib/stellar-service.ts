import { Horizon } from "stellar-sdk";

import { eq, desc, sum, count } from "drizzle-orm";
import { db } from "~/server/db";
import {
  profitTrackerWalletsTable,
  profitTrackerTransactionsTable,
} from "~/server/db/schema/other";

const server = new Horizon.Server("https://horizon.stellar.org");
// Types for Stellar API responses
export interface StellarTransaction {
  id: string;
  created_at: string;
  type: string;
  successful: boolean;
  operation_count: number;
  source_account: string;
}

export interface StellarOperation {
  id: string;
  type: string;
  type_i: number;
  created_at: string;
  transaction_hash: string;
  source_account: string;
  from?: string;
  to?: string;
  asset_type?: string;
  asset_code?: string;
  asset_issuer?: string;
  amount?: string;
  buying_asset_type?: string;
  buying_asset_code?: string;
  buying_asset_issuer?: string;
  selling_asset_type?: string;
  selling_asset_code?: string;
  selling_asset_issuer?: string;
  offer_id?: string;
  liquidity_pool_id?: string;
  reserves_deposited?: string[];
  shares_received?: string;
  reserves_received?: string[];
  shares_redeemed?: string;
}

export interface StellarBalance {
  balance: string;
  limit?: string;
  buying_liabilities: string;
  selling_liabilities: string;
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  is_authorized?: boolean;
  is_authorized_to_maintain_liabilities?: boolean;
  is_clawback_enabled?: boolean;
}

export interface StellarAccount {
  id: string;
  account_id: string;
  sequence: string;
  subentry_count: number;
  home_domain?: string;
  last_modified_ledger: number;
  last_modified_time: string;
  thresholds: {
    low_threshold: number;
    med_threshold: number;
    high_threshold: number;
  };
  flags: {
    auth_required: boolean;
    auth_revocable: boolean;
    auth_immutable: boolean;
    auth_clawback_enabled: boolean;
  };
  balances: StellarBalance[];
  signers: Array<{
    weight: number;
    key: string;
    type: string;
  }>;
  data: Record<string, string>;
}

// Configuration constants
const STELLAR_HORIZON_URL = "https://horizon.stellar.org";
const HOLLOWVOX_ASSET_CODE = "HOLLOWVOX";
const HOLLOWVOX_ISSUER =
  "GAUDPOA3YKO35IWSA4CMQPKE3MQSK53RPNFWTTP7UCP7QYTMSMEIEJLF";

export class StellarService {
  private readonly baseUrl = STELLAR_HORIZON_URL;
  private readonly requestCache = new Map<
    string,
    { data: any; expires: number }
  >();
  private readonly cacheTimeout = 30 * 1000; // 30 seconds

  private async makeRequest<T>(endpoint: string): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const cacheKey = url;
    const now = Date.now();

    // Check cache first
    const cached = this.requestCache.get(cacheKey);
    if (cached && now < cached.expires) {
      return cached.data;
    }

    console.log("Fetching from Stellar API:", url);

    try {
      const response = await fetch(url, {
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(
          `Stellar API error: ${response.status} ${response.statusText}`
        );
      }

      const data = await response.json();

      // Cache the response
      // this.requestCache.set(cacheKey, {
      //   data,
      //   expires: now + this.cacheTimeout,
      // });

      return data;
    } catch (error) {
      console.error(`Error fetching from Stellar API (${url}):`, error);
      throw error;
    }
  }

  async getAccount(accountId: string): Promise<StellarAccount> {
    return this.makeRequest<StellarAccount>(`/accounts/${accountId}`);
  }

  async getAccountTransactions(
    accountId: string,
    limit = 200,
    cursor?: string
  ): Promise<{ records: StellarTransaction[]; _links: any }> {
    const trades = server.trades().forAccount(accountId).call();
    console.log(trades);
    let endpoint = `/accounts/${accountId}/transactions?order=desc&limit=${limit}`;
    if (cursor) {
      endpoint += `&cursor=${cursor}`;
    }
    return this.makeRequest(endpoint);
  }

  async getAccountOperations(
    accountId = "GC3XYCFXLX26RS34VMEZNVOMWXHBQ3AKPVPAEKK3OSRHB4X56CPXTU52",
    limit = 200,
    cursor?: string
  ): Promise<{ _embedded: { records: StellarOperation[] }; _links: any }> {
    let endpoint = `/accounts/${accountId}/operations?order=desc&limit=${limit}`;
    if (cursor) {
      endpoint += `&cursor=${cursor}`;
    }
    return this.makeRequest(endpoint);
  }

  async getAccountBalances(accountId: string): Promise<Record<string, number>> {
    const account = await this.getAccount(accountId);
    const balances: Record<string, number> = {};

    for (const balance of account.balances) {
      if (balance.asset_type === "native") {
        balances["XLM"] = parseFloat(balance.balance);
      } else if (balance.asset_code && balance.asset_issuer) {
        const key = `${balance.asset_code}:${balance.asset_issuer}`;
        balances[key] = parseFloat(balance.balance);
      }
    }

    return balances;
  }

  async getAccountTrades(
    accountId: string,
    limit = 200,
    cursor?: string
  ): Promise<{ records: any[]; _links: any }> {
    let endpoint = `/accounts/${accountId}/trades?order=desc&limit=${limit}`;
    if (cursor) {
      endpoint += `&cursor=${cursor}`;
    }
    return this.makeRequest(endpoint);
  }

  async analyzeWalletActivity(walletAddress: string): Promise<{
    currentBalances: Record<string, number>;
    totalHollowvoxSold: number; // Trading volume: total HOLLOWVOX tokens sold
    totalXlmReceived: number; // PRIMARY METRIC: total XLM earned from sales
    averageSellPrice: number; // Price per HOLLOWVOX token
    estimatedProfit: number; // Same as totalXlmReceived - actual profit in XLM
    actionFundAllocation: number;
    impactFundAllocation: number;
    totalLiquidityProvided: number;
    transactionCount: number;
    lastTransactionDate: string | null;
    recentTransactions: Array<{
      id: string;
      date: string;
      type: string;
      hollowvoxAmount: number;
      xlmAmount: number;
      price: number;
      counterparty?: string;
      poolShares?: number;
    }>;
    error?: string;
  }> {
    try {
      // Get current balances
      const currentBalances = await this.getAccountBalances(walletAddress);

      // Analyze HOLLOWVOX trades (get all history for complete aggregation)
      const tradeAnalysis = await this.analyzeHollowvoxTrades(
        walletAddress,
        true
      );

      const {
        totalHollowvoxSold,
        totalXlmReceived,
        averageSellPrice,
        tradeCount,
        lastTradeDate,
        trades,
      } = tradeAnalysis;
      // console.log("tradeAnalysis", tradeAnalysis);

      // Convert trades to the expected format
      const recentTransactions = trades.map((trade) => ({
        id: trade.id,
        date: trade.date,
        type: "sell" as const,
        hollowvoxAmount: trade.hollowvoxAmount,
        xlmAmount: trade.xlmAmount,
        price: trade.price,
        counterparty: trade.counterparty,
      }));

      let totalLiquidityProvided = 0;
      let transactionCount = 0;
      let lastTransactionDate: string | null = null;

      for (const operation of recentTransactions) {
        transactionCount++;

        if (!lastTransactionDate) {
          lastTransactionDate = operation.date;
        }

        // Track liquidity provision (for LP wallets)
        // @ts-ignore
        if (operation.type === "liquidity_deposit") {
          // @ts-ignore
          const shares = operation.poolShares || 0;
          totalLiquidityProvided += shares;
        }
      }

      // Calculate metrics - Primary focus on XLM earnings
      const estimatedProfit = totalXlmReceived; // Profit = XLM earned from HOLLOWVOX sales

      // Calculate fund allocations based on XLM earnings
      const actionFundAllocation = estimatedProfit * 0.1; // 10% for $ACTION purchases
      const impactFundAllocation = estimatedProfit * 0.1; // 10% for Impact Fund

      return {
        currentBalances,
        totalHollowvoxSold,
        totalXlmReceived,
        averageSellPrice,
        estimatedProfit,
        actionFundAllocation,
        impactFundAllocation,
        totalLiquidityProvided,
        transactionCount,
        lastTransactionDate,
        recentTransactions: recentTransactions.slice(0, 10), // Latest 10 transactions
      };
    } catch (error) {
      console.error(`Error analyzing wallet ${walletAddress}:`, error);
      return {
        currentBalances: {},
        totalHollowvoxSold: 0,
        totalXlmReceived: 0,
        averageSellPrice: 0,
        estimatedProfit: 0,
        actionFundAllocation: 0,
        impactFundAllocation: 0,
        totalLiquidityProvided: 0,
        transactionCount: 0,
        lastTransactionDate: null,
        recentTransactions: [],
        error:
          error instanceof Error ? error.message : "Unknown error occurred",
      };
    }
  }

  async analyzeHollowvoxTrades(
    walletAddress: string,
    getAllHistory = false
  ): Promise<{
    totalHollowvoxSold: number;
    totalXlmReceived: number;
    averageSellPrice: number;
    tradeCount: number;
    lastTradeDate: string | null;
    trades: Array<{
      id: string;
      date: string;
      hollowvoxAmount: number;
      xlmAmount: number;
      price: number;
      counterparty: string;
    }>;
  }> {
    try {
      let allTrades: any[] = [];
      let cursor: string | undefined = undefined;
      let hasMore = true;

      // Fetch all trades using pagination if getAllHistory is true
      while (hasMore) {
        const tradesBuilder = server
          .trades()
          .forAccount(walletAddress)
          .limit(200)
          .order("desc");

        if (cursor) {
          tradesBuilder.cursor(cursor);
        }

        const trades = await tradesBuilder.call();

        if (trades.records.length === 0) {
          break;
        }

        allTrades = [...allTrades, ...trades.records];

        // Get cursor for next page
        const lastRecord = trades.records[trades.records.length - 1];
        cursor = lastRecord?.paging_token;

        // Stop if we got less than 200 records (last page) or if not getting all history
        if (trades.records.length < 200 || !getAllHistory) {
          break;
        }

        console.log(
          `Fetched ${trades.records.length} trades, total: ${allTrades.length}`
        );
      }

      console.log(allTrades.length, "total trades found");
      // console.log(trades.records);

      // Filter for HOLLOWVOX trades only
      const hollowvoxTrades = allTrades.filter((trade) => {
        const isBaseHollowvox =
          trade.base_asset_code === HOLLOWVOX_ASSET_CODE &&
          trade.base_asset_issuer === HOLLOWVOX_ISSUER;
        const isCounterHollowvox =
          trade.counter_asset_code === HOLLOWVOX_ASSET_CODE &&
          trade.counter_asset_issuer === HOLLOWVOX_ISSUER;

        return isBaseHollowvox || isCounterHollowvox;
      });

      let totalHollowvoxSold = 0;
      let totalXlmReceived = 0;
      let lastTradeDate: string | null = null;
      const analyzedTrades: Array<{
        id: string;
        date: string;
        hollowvoxAmount: number;
        xlmAmount: number;
        price: number;
        counterparty: string;
      }> = [];

      for (const trade of hollowvoxTrades) {
        // Check if this account was selling HOLLOWVOX

        const isSellingHollowvox =
          (trade.base_asset_code === HOLLOWVOX_ASSET_CODE &&
            trade.base_asset_issuer === HOLLOWVOX_ISSUER &&
            trade.base_account === walletAddress) ||
          (trade.counter_asset_code === HOLLOWVOX_ASSET_CODE &&
            trade.counter_asset_issuer === HOLLOWVOX_ISSUER &&
            trade.counter_account === walletAddress &&
            !trade.base_is_seller);

        if (isSellingHollowvox) {
          let hollowvoxAmount = 0;
          let xlmAmount = 0;
          let counterparty = "";

          if (trade.base_asset_code === HOLLOWVOX_ASSET_CODE) {
            // HOLLOWVOX was the base asset being sold
            hollowvoxAmount = parseFloat(trade.base_amount);
            counterparty = trade.counter_account;

            if (trade.counter_asset_type === "native") {
              xlmAmount = parseFloat(trade.counter_amount);
            }
          } else {
            // HOLLOWVOX was the counter asset being sold
            hollowvoxAmount = parseFloat(trade.counter_amount);
            counterparty = trade.base_account;

            if (trade.base_asset_type === "native") {
              xlmAmount = parseFloat(trade.base_amount);
            }
          }

          totalHollowvoxSold += hollowvoxAmount;
          totalXlmReceived += xlmAmount;

          if (!lastTradeDate) {
            lastTradeDate = trade.ledger_close_time;
          }

          const price = hollowvoxAmount > 0 ? xlmAmount / hollowvoxAmount : 0;

          analyzedTrades.push({
            id: trade.id,
            date: trade.ledger_close_time,
            hollowvoxAmount,
            xlmAmount,
            price,
            counterparty,
          });
        }
      }

      const averageSellPrice =
        totalHollowvoxSold > 0 ? totalXlmReceived / totalHollowvoxSold : 0;

      return {
        totalHollowvoxSold,
        totalXlmReceived,
        averageSellPrice,
        tradeCount: analyzedTrades.length,
        lastTradeDate,
        trades: analyzedTrades.sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        ),
      };
    } catch (error) {
      console.error(
        `Error analyzing HOLLOWVOX trades for ${walletAddress}:`,
        error
      );
      return {
        totalHollowvoxSold: 0,
        totalXlmReceived: 0,
        averageSellPrice: 0,
        tradeCount: 0,
        lastTradeDate: null,
        trades: [],
      };
    }
  }

  // Optimized method using database storage and cursor tracking
  async analyzeWalletActivityOptimized(walletAddress: string): Promise<{
    currentBalances: Record<string, number>;
    totalHollowvoxSold: number;
    totalXlmReceived: number;
    averageSellPrice: number;
    estimatedProfit: number;
    actionFundAllocation: number;
    impactFundAllocation: number;
    totalLiquidityProvided: number;
    transactionCount: number;
    lastTransactionDate: string | null;
    recentTransactions: Array<{
      id: string;
      date: string;
      type: string;
      hollowvoxAmount: number;
      xlmAmount: number;
      price: number;
      counterparty?: string;
      poolShares?: number;
    }>;
    error?: string;
  }> {
    try {
      // Get current balances
      const currentBalances = await this.getAccountBalances(walletAddress);

      // Check wallet sync status
      const wallet = await db
        .select()
        .from(profitTrackerWalletsTable)
        .where(eq(profitTrackerWalletsTable.address, walletAddress))
        .limit(1);

      let walletRecord = wallet[0];

      // If wallet doesn't exist, this will be handled by the caller
      if (!walletRecord) {
        console.log(`Wallet ${walletAddress} not found in database`);
        return await this.analyzeWalletActivity(walletAddress); // Fallback to original method
      }

      // Sync trades from Stellar (incremental or full)
      await this.syncTradesFromStellar(walletAddress);

      // Calculate aggregated metrics from database
      const aggregatedData = await this.getAggregatedMetricsFromDB(
        walletAddress
      );

      // Get recent transactions from database
      const recentTransactions = await db
        .select()
        .from(profitTrackerTransactionsTable)
        .where(eq(profitTrackerTransactionsTable.walletAddress, walletAddress))
        .orderBy(desc(profitTrackerTransactionsTable.transactionDate))
        .limit(20);

      const formattedTransactions = recentTransactions.map((tx) => ({
        id: tx.id,
        date: tx.transactionDate.toISOString(),
        type: tx.transactionType as "trade" | "payment" | "liquidity",
        hollowvoxAmount: Number(tx.hollowvoxAmount || 0),
        xlmAmount: Number(tx.xlmAmount || 0),
        price: Number(tx.price || 0),
        counterparty: tx.counterparty || undefined,
        poolShares: tx.poolShares ? Number(tx.poolShares) : undefined,
      }));

      return {
        currentBalances,
        ...aggregatedData,
        recentTransactions: formattedTransactions,
      };
    } catch (error) {
      console.error(
        `Error in optimized wallet analysis for ${walletAddress}:`,
        error
      );
      // Fallback to original method on error
      return await this.analyzeWalletActivity(walletAddress);
    }
  }

  // Sync trades from Stellar to database
  private async syncTradesFromStellar(walletAddress: string): Promise<void> {
    const wallet = await db
      .select()
      .from(profitTrackerWalletsTable)
      .where(eq(profitTrackerWalletsTable.address, walletAddress))
      .limit(1);

    if (!wallet[0]) return;

    const walletRecord = wallet[0];
    const isHistoricalSyncComplete = walletRecord.isHistoricalSyncComplete;
    const lastSyncCursor = walletRecord.lastSyncCursor;

    let cursor: string | undefined = undefined;
    let fetchAllHistory = false;

    if (!isHistoricalSyncComplete) {
      // First time sync - get all history
      fetchAllHistory = true;
      console.log(`Starting historical sync for wallet ${walletAddress}`);
    } else if (lastSyncCursor) {
      // Incremental sync from last cursor
      cursor = lastSyncCursor;
      console.log(
        `Incremental sync for wallet ${walletAddress} from cursor ${cursor}`
      );
    }

    let allTrades: any[] = [];
    let hasMore = true;
    let newTradesCount = 0;

    // Fetch trades using pagination
    while (hasMore) {
      const tradesBuilder = server
        .trades()
        .forAccount(walletAddress)
        .limit(200)
        .order("desc");

      if (cursor) {
        tradesBuilder.cursor(cursor);
      }

      const trades = await tradesBuilder.call();

      if (trades.records.length === 0) {
        break;
      }

      // Filter for HOLLOWVOX trades only
      const hollowvoxTrades = trades.records.filter((trade) => {
        const isBaseHollowvox =
          trade.base_asset_code === HOLLOWVOX_ASSET_CODE &&
          trade.base_asset_issuer === HOLLOWVOX_ISSUER;
        const isCounterHollowvox =
          trade.counter_asset_code === HOLLOWVOX_ASSET_CODE &&
          trade.counter_asset_issuer === HOLLOWVOX_ISSUER;

        return isBaseHollowvox || isCounterHollowvox;
      });

      // Process and store new trades
      for (const trade of hollowvoxTrades) {
        const isSellingHollowvox =
          (trade.base_asset_code === HOLLOWVOX_ASSET_CODE &&
            trade.base_asset_issuer === HOLLOWVOX_ISSUER &&
            trade.base_account === walletAddress) ||
          (trade.counter_asset_code === HOLLOWVOX_ASSET_CODE &&
            trade.counter_asset_issuer === HOLLOWVOX_ISSUER &&
            trade.counter_account === walletAddress &&
            !trade.base_is_seller);

        if (isSellingHollowvox) {
          let hollowvoxAmount = 0;
          let xlmAmount = 0;
          let counterparty = "";

          if (trade.base_asset_code === HOLLOWVOX_ASSET_CODE) {
            hollowvoxAmount = parseFloat(trade.base_amount);
            counterparty = trade.counter_account || "";
            if (trade.counter_asset_type === "native") {
              xlmAmount = parseFloat(trade.counter_amount);
            }
          } else {
            hollowvoxAmount = parseFloat(trade.counter_amount);
            counterparty = trade.base_account || "";
            if (trade.base_asset_type === "native") {
              xlmAmount = parseFloat(trade.base_amount);
            }
          }

          const price = hollowvoxAmount > 0 ? xlmAmount / hollowvoxAmount : 0;

          // Insert trade into database
          try {
            await db
              .insert(profitTrackerTransactionsTable)
              .values({
                id: trade.id,
                walletAddress: walletAddress,
                transactionDate: new Date(trade.ledger_close_time),
                transactionType: "trade",
                hollowvoxAmount: hollowvoxAmount,
                xlmAmount: xlmAmount,
                price: price,
                counterparty: counterparty,
                stellarCursor: trade.paging_token,
              })
              .onConflictDoNothing();

            newTradesCount++;
          } catch (error) {
            console.error(`Error inserting trade ${trade.id}:`, error);
          }
        }
      }

      // Update cursor for next iteration
      const lastRecord = trades.records[trades.records.length - 1];
      cursor = lastRecord?.paging_token;

      // Stop if we got less than 200 records (last page) or if incremental sync
      if (
        trades.records.length < 200 ||
        (!fetchAllHistory && newTradesCount > 0)
      ) {
        break;
      }

      console.log(
        `Processed ${trades.records.length} trades, found ${hollowvoxTrades.length} HOLLOWVOX trades`
      );
    }

    // Update wallet sync status
    await db
      .update(profitTrackerWalletsTable)
      .set({
        lastSyncCursor: cursor,
        lastSyncDate: new Date(),
        isHistoricalSyncComplete: true,
        updatedAt: new Date(),
      })
      .where(eq(profitTrackerWalletsTable.address, walletAddress));

    console.log(
      `Sync complete for ${walletAddress}: ${newTradesCount} new trades processed`
    );
  }

  // Get aggregated metrics from database
  private async getAggregatedMetricsFromDB(walletAddress: string): Promise<{
    totalHollowvoxSold: number;
    totalXlmReceived: number;
    averageSellPrice: number;
    estimatedProfit: number;
    actionFundAllocation: number;
    impactFundAllocation: number;
    totalLiquidityProvided: number;
    transactionCount: number;
    lastTransactionDate: string | null;
  }> {
    // Get aggregated trade data
    const aggregates = await db
      .select({
        totalHollowvoxSold: sum(profitTrackerTransactionsTable.hollowvoxAmount),
        totalXlmReceived: sum(profitTrackerTransactionsTable.xlmAmount),
        transactionCount: count(profitTrackerTransactionsTable.id),
      })
      .from(profitTrackerTransactionsTable)
      .where(eq(profitTrackerTransactionsTable.walletAddress, walletAddress));

    // Get latest transaction date
    const latestTransaction = await db
      .select({
        lastTransactionDate: profitTrackerTransactionsTable.transactionDate,
      })
      .from(profitTrackerTransactionsTable)
      .where(eq(profitTrackerTransactionsTable.walletAddress, walletAddress))
      .orderBy(desc(profitTrackerTransactionsTable.transactionDate))
      .limit(1);

    const totalHollowvoxSold = Number(aggregates[0]?.totalHollowvoxSold || 0);
    const totalXlmReceived = Number(aggregates[0]?.totalXlmReceived || 0);
    const transactionCount = Number(aggregates[0]?.transactionCount || 0);
    const averageSellPrice =
      totalHollowvoxSold > 0 ? totalXlmReceived / totalHollowvoxSold : 0;

    // Primary metric: XLM earnings = actual profit
    const estimatedProfit = totalXlmReceived; // Profit = XLM earned from HOLLOWVOX sales
    const actionFundAllocation = estimatedProfit * 0.1; // 10% for $ACTION purchases
    const impactFundAllocation = estimatedProfit * 0.1; // 10% for Impact Fund
    const lastTransactionDate =
      latestTransaction[0]?.lastTransactionDate?.toISOString() || null;

    return {
      totalHollowvoxSold,
      totalXlmReceived,
      averageSellPrice,
      estimatedProfit,
      actionFundAllocation,
      impactFundAllocation,
      totalLiquidityProvided: 0, // TODO: Calculate from LP transactions
      transactionCount,
      lastTransactionDate,
    };
  }

  async updateAllWallets(walletAddresses: string[]): Promise<{
    success: boolean;
    message: string;
    updatedWallets: number;
    errors: Array<{ wallet: string; error: string }>;
  }> {
    const errors: Array<{ wallet: string; error: string }> = [];
    let updatedWallets = 0;

    for (const address of walletAddresses) {
      try {
        await this.analyzeWalletActivity(address);
        updatedWallets++;
      } catch (error) {
        errors.push({
          wallet: address,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return {
      success: errors.length === 0,
      message: `Updated ${updatedWallets} wallets${
        errors.length > 0 ? `, ${errors.length} failed` : ""
      }`,
      updatedWallets,
      errors,
    };
  }

  // Validate Stellar address format
  static isValidStellarAddress(address: string): boolean {
    return /^G[A-Z2-7]{55}$/.test(address);
  }

  // Get default wallet configurations
  static getDefaultWallets() {
    return [
      {
        address: "GC3XYCFXLX26RS34VMEZNVOMWXHBQ3AKPVPAEKK3OSRHB4X56CPXTU52",
        name: "Primary Trading Wallet",
        color: "#3b82f6",
        description: "Main HOLLOWVOX token sales and market making",
      },
      {
        address: "GAALODFU5N247F4GQMOSBSZWDYFA3VUBFUU4OCO6YTPPA4HM66VSEXZA",
        name: "Secondary Trading Wallet",
        color: "#10b981",
        description:
          "Additional HOLLOWVOX token sales wallet + Liquidity Provider",
      },
    ];
  }
}

export const stellarService = new StellarService();

export async function getStellarAssetBalance(
  accountId: string
): Promise<number> {
  try {
    const account = await stellarService.getAccount(accountId);
    const hollowvoxBalance = account.balances.find(
      (b) =>
        b.asset_type !== "native" &&
        b.asset_code === HOLLOWVOX_ASSET_CODE &&
        b.asset_issuer === HOLLOWVOX_ISSUER
    );
    return hollowvoxBalance ? parseFloat(hollowvoxBalance.balance) : 0;
  } catch (error) {
    console.error(`Failed to get balance for ${accountId}:`, error);
    return 0;
  }
}
