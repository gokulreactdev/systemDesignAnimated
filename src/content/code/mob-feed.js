// React Native: cursor paging into a virtualized list.
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList } from "react-native";

function useFeed(api, pageSize = 20) {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("idle");   // idle | loading | error | done
  const cursor = useRef(null);                     // opaque cursor from the last page; null means "from the top"
  const busy = useRef(false);

  const loadMore = useCallback(async () => {
    if (busy.current || status === "done") return;
    busy.current = true;
    setStatus("loading");
    try {
      const page = await api.feed({ after: cursor.current, limit: pageSize });
      cursor.current = page.nextCursor;
      setItems(prev => [...prev, ...page.items]);
      setStatus(page.nextCursor ? "idle" : "done");
    } catch {
      setStatus("error");                          // the list shows a retry row
    } finally {
      busy.current = false;
    }
  }, [api, pageSize, status]);

  useEffect(() => { loadMore(); }, []);           // first page
  return { items, status, loadMore };
}

function FeedList({ api }) {
  const { items, status, loadMore } = useFeed(api);
  const footer =
    status === "error" ? <RetryRow onPress={loadMore} /> :
    status === "loading" ? <PostPlaceholder /> : null;

  // FlatList renders only the rows near the screen and asks for more half a screen early
  return (
    <FlatList
      data={items}
      keyExtractor={post => post.id}
      renderItem={({ item }) => <PostRow post={item} />}
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      ListFooterComponent={footer}
    />
  );
}
