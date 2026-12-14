// src/lib/worker-pg.ts
// Cloudflare Workers 專用的 pg：Workers 的連線只能在建立它的請求內使用，
// pg 內建的連線池會讓不同請求共用佇列與連線而出錯，所以每次操作都開新連線、用完就關。
// 真正的連線池由 Hyperdrive 負責。
import pg from "pg";

class WorkerPool extends pg.Pool {
  private config: pg.PoolConfig;

  constructor(config: pg.PoolConfig = {}) {
    super(config);
    this.config = config;
  }

  // 交易用：呼叫端以 release() 歸還時直接關閉連線
  // 只支援 Promise 用法（Payload 與 Drizzle 都不用 callback）
  async connect() {
    const client = new pg.Client(this.config) as unknown as pg.PoolClient;
    client.on("error", () => {});
    await client.connect();
    client.release = () => {
      void (client as unknown as pg.Client).end().catch(() => {});
    };
    return client;
  }

  // @ts-expect-error 同上，只支援 Promise 用法
  async query(...args: Parameters<pg.Client["query"]>) {
    const client = await this.connect();
    try {
      return await client.query(...args);
    } finally {
      client.release();
    }
  }
}

export const workerPg = { ...pg, Pool: WorkerPool } as any;
