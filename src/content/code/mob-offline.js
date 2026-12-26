// React Native: an outbox and a sync loop over a local database.
import NetInfo from "@react-native-community/netinfo";
import { randomUUID } from "expo-crypto";

class SyncEngine {
  #running = null;

  constructor(db, api) {
    this.db = db;     // SQLite (expo-sqlite, op-sqlite) behind a small interface
    this.api = api;
  }

  // 1. Save locally and queue the change in one transaction
  async edit(itemId, field, value) {
    await this.db.transaction(async tx => {
      const item = await tx.update(itemId, field, value);
      await tx.enqueue({
        id: randomUUID(),              // lets the server skip a change it already applied
        itemId, field, value,
        baseRevision: item.revision,   // the server version this edit started from
        editedAt: Date.now(),
      });
    });
  }

  // 2. When online: push the outbox, then pull what changed elsewhere.
  //    Only one sync runs at a time: a second call joins the one already running.
  sync() {
    this.#running ??= this.#syncOnce().finally(() => { this.#running = null; });
    return this.#running;
  }

  async #syncOnce() {
    const pending = await this.db.outbox(100);
    if (pending.length > 0) {
      const result = await this.api.push(pending);                  // server resolves conflicts
      await this.db.apply(result.records, { removing: pending.map(c => c.id) });
    }
    const page = await this.api.pull(await this.db.cursor());
    await this.db.apply(page.records, { cursor: page.nextCursor });  // replays pending edits on top
  }
}

// Sync whenever the device comes back online
const engine = new SyncEngine(db, api);
NetInfo.addEventListener(state => { if (state.isConnected) engine.sync().catch(() => {}); });
