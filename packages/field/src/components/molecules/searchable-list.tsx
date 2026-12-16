import { useMemo, useState, type ReactElement, type ReactNode } from "react";
import { FlatList } from "@/platform/browser";
import { useSafeAreaInsets } from "@/platform/safe-area";
import { EmptyState, Spinner } from "@/components/atoms";
import { useStageScope } from "@/lib/stage-scope";
import { matchesSearch } from "@/lib/search";
import { SearchField } from "./search-field";
export function SearchableList<T extends {
    id: string;
}>({ data, fields, renderItem, placeholder, emptyTitle, emptyBody, loading, header, filters, cards = false, }: {
    data: readonly T[];
    fields: (item: T) => readonly (string | number | null | undefined)[];
    renderItem: (item: T) => ReactElement;
    placeholder: string;
    emptyTitle: string;
    emptyBody?: string;
    loading?: boolean;
    header?: ReactNode;
    /** Pills under the search field. */
    filters?: ReactNode;
    cards?: boolean;
}) {
    const insets = useSafeAreaInsets();
    const { stageId } = useStageScope();
    const [query, setQuery] = useState("");
    const rows = useMemo(() => data.filter((item) => matchesSearch(query, fields(item))), [data, fields, query]);
    return (
        <div className="-mx-4 -mt-4 flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-col gap-3 border-b border-line bg-surface px-4 py-3">
                <SearchField value={query} onChange={setQuery} placeholder={placeholder}/>
                {filters}
            </div>
            <FlatList
                className="overscroll-contain"
                style={{ flex: 1, minHeight: 0 }}
                data={rows}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => <div className={cards ? "px-4 pt-3" : "border-b border-hairline bg-surface"}>{renderItem(item)}</div>}
                contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
                ListHeaderComponent={header ? <div className="px-4 pt-4 empty:hidden">{header}</div> : null}
                ListEmptyComponent={loading ? <div className="flex justify-center py-12"><Spinner size="md"/></div> : (
                    <EmptyState title={query.trim() ? "No matches" : stageId ? "Nothing in this build stage" : emptyTitle} description={query.trim() ? `Nothing matches “${query.trim()}”. Try another search.` : stageId ? "Show all build stages to see the rest of the project." : emptyBody}/>
                )}
            />
        </div>
    );
}
