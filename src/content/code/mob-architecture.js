// React Native: the same layers with a hook and a repository.
// The local database is the single source of truth; the network only refreshes it.
import { useEffect, useState } from "react";
import { useNavigation, useRoute } from "@react-navigation/native";

class ItemRepository {
  constructor(db, api) { this.db = db; this.api = api; }

  // db.watch stands for a reactive query (WatermelonDB, op-sqlite and others offer one).
  // It calls onChange on every change and returns an unsubscribe function.
  observe(q, onChange) {
    return this.db.watch("SELECT * FROM items WHERE title LIKE ?", [`%${q}%`], onChange);
  }

  async refresh(q) {
    const fresh = await this.api.search(q);   // throws when offline; the UI keeps the DB data
    await this.db.upsertAll("items", fresh);  // the DB emits, and new state flows down
  }
}

function useSearch(repo) {
  // Small UI state lives in the route params, which the navigator can persist and restore
  const { params } = useRoute();
  const navigation = useNavigation();
  const query = params?.query ?? "";

  // App data: always read from the database
  const [items, setItems] = useState([]);
  useEffect(() => repo.observe(query, setItems), [repo, query]);

  return {
    query,
    items,
    onQueryChanged: q => navigation.setParams({ query: q }),   // event goes up
    onRefresh: () => repo.refresh(query).catch(() => {}),
  };
}
