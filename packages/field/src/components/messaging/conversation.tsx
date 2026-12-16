import { channelRequirement } from "@/lib/messaging-access";
import { useProjectAccess } from "@/lib/project-access-provider";
import Ionicons from "@/components/atoms/icon";
import { router, useFocusEffect } from "@/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, FlatList, TextInput, type ListRenderItemInfo } from "@/platform/browser";
import type { Message } from "@/api/messaging";
import { messagingApi } from "@/api/messaging";
import { Button, Spinner, Text } from "@/components/atoms";
import { Page } from "@/components/molecules/page";
import { ICON_INVERSE, ICON_MUTED } from "@/constants/colors";
import { useChannelMembers, useChannelMessages, useMessageThread, useMessagingActions, useMessagingChannel, useThreadRoot } from "@/hooks/use-messaging";
import { useFieldSession } from "@/lib/field-session";
import { conversationName, isSendableMessage, mergeMessages, messageDraftKey, MESSAGE_LIMIT, MESSAGE_PAGE_SIZE } from "@/lib/messaging";
import { goBack } from "@/lib/navigation";
import { queryStorage } from "@/lib/query-storage";
import { useSyncState } from "@/lib/sync-provider";
import { MessageBubble } from "./message-bubble";
const messageKey = (message: Message) => message.id;
const EMPTY_MESSAGES: Message[] = [];
function useActiveConversation() {
    const [focused, setFocused] = useState(false);
    const [foreground, setForeground] = useState(AppState.currentState !== "background");
    useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
    useEffect(() => {
        const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
        return () => subscription.remove();
    }, []);
    return focused && foreground;
}
const dayFormatter = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" });
const dayOf = (message: Message) => dayFormatter.format(new Date(message.createdAt));

export function Conversation({ channelId, threadId }: {
    channelId: string;
    threadId?: string;
}) {
    const { storageOwnerId, organizationId } = useFieldSession();
    const { allows } = useProjectAccess();
    const { isOnline } = useSyncState();
    const active = useActiveConversation();
    const channel = useMessagingChannel(channelId, active);
    const members = useChannelMembers(channelId, active);
    const timeline = useChannelMessages(channelId, active && !threadId);
    const thread = useMessageThread(threadId, active);
    const root = useThreadRoot(threadId, active);
    const query = threadId ? thread : timeline;
    const { send, markRead } = useMessagingActions(channelId);
    const draftKey = messageDraftKey(storageOwnerId, organizationId, channelId, threadId);
    const [body, setBody] = useState("");
    const [draftError, setDraftError] = useState("");
    const [history, setHistory] = useState<Message[]>([]);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [historyError, setHistoryError] = useState("");
    const [exhausted, setExhausted] = useState(false);
    const [atLatest, setAtLatest] = useState(true);
    const lastRead = useRef<string | undefined>(undefined);
    const sendLock = useRef(false);
    const scrollAfterSend = useRef(false);
    const list = useRef<FlatList<Message>>(null);
    const denied = !isOnline || (channel.data !== undefined && !allows(channelRequirement(channel.data))) || channel.accessDenied || query.accessDenied || Boolean(threadId && (root.accessDenied || (root.data && root.data.channelId !== channelId)));
    const canCompose = Boolean(allows(channelRequirement(channel.data, true)) && channel.data && !denied && !channel.data.archivedAt && (!threadId || (root.data && root.data.channelId === channelId)));
    const newest = query.data ?? EMPTY_MESSAGES;
    const messages = useMemo(() => mergeMessages(history, newest), [history, newest]);
    const reversed = useMemo(() => [...messages].reverse(), [messages]);
    const latestId = messages.at(-1)?.id;
    const name = conversationName(channel.data, members.data ?? [], storageOwnerId);
    useEffect(() => {
        if (denied)
            setHistory([]);
        else if (query.data)
            setHistory((previous) => mergeMessages(previous, query.data!));
    }, [query.data, denied]);
    const readMessage = markRead.mutate;
    useEffect(() => {
        if (!active || !isOnline || !atLatest || denied || !latestId || latestId === lastRead.current)
            return;
        lastRead.current = latestId;
        readMessage(latestId, { onError: () => { lastRead.current = undefined; } });
    }, [active, isOnline, atLatest, denied, latestId, query.dataUpdatedAt, readMessage]);
    useEffect(() => {
        if (!canCompose) {
            setBody("");
            return;
        }
        try {
            setBody(queryStorage.getItem(draftKey) ?? "");
        }
        catch {
            setBody("");
        }
    }, [draftKey, canCompose]);
    function changeBody(value: string) {
        if (!canCompose)
            return;
        setBody(value);
        try {
            queryStorage.setItem(draftKey, value);
            setDraftError("");
        }
        catch {
            setDraftError("Your draft could not be saved on this device. Keep this conversation open until it sends.");
        }
    }
    async function submit() {
        if (!canCompose || sendLock.current || !isOnline || !isSendableMessage(body) || denied || channel.data?.archivedAt)
            return;
        sendLock.current = true;
        try {
            const message = await send.mutateAsync({ body: body.trim(), threadId });
            scrollAfterSend.current = true;
            setHistory((previous) => mergeMessages(previous, [message]));
            changeBody("");
        }
        catch { /* The composer keeps its draft and displays the mutation error. */ }
        finally {
            sendLock.current = false;
        }
    }
    async function loadOlder() {
        const before = messages[0]?.id;
        if (!before || loadingOlder || !isOnline)
            return;
        setLoadingOlder(true);
        setHistoryError("");
        try {
            const page = await messagingApi.messages(channelId, before);
            setHistory((previous) => mergeMessages(page, previous));
            setExhausted(page.length < MESSAGE_PAGE_SIZE);
        }
        catch {
            setHistoryError("Couldn’t load older messages. Try again.");
        }
        finally {
            setLoadingOlder(false);
        }
    }
    const openThread = useCallback((message: Message) => {
        router.push({ pathname: "/messages/[id]", params: { id: channelId, thread: message.id } });
    }, [channelId]);
    const renderMessage = useCallback(({ item, index }: ListRenderItemInfo<Message>) => {
        const before = messages[index - 1];
        const newDay = !before || dayOf(before) !== dayOf(item);
        return <>
          {newDay ? <p className="pt-5 text-center text-sm font-medium text-ink-muted">{dayOf(item)}</p> : null}
          <MessageBubble message={item} showAuthor={newDay || before.authorId !== item.authorId} ownerId={storageOwnerId} onReply={threadId || !canCompose ? undefined : openThread}/>
        </>;
    }, [messages, storageOwnerId, threadId, openThread, canCompose]);
    return (<Page title={threadId ? "Thread" : name} description={threadId ? name : channel.data?.topic || undefined} onBack={goBack} scroll={false} showSync={false} footer={canCompose ? <div className="field-stack gap-2">
        {!isOnline ? <Text tone="secondary" className="text-xs">Offline · Draft saved here. Reconnect to send.</Text> : null}
        {send.error ? <Text role="alert" tone="danger" className="text-sm">Message not confirmed. Your draft is saved. Check the conversation before trying again.</Text> : null}
        {draftError ? <Text role="alert" tone="danger" className="text-xs">{draftError}</Text> : null}
        <div className="field-stack flex-row items-end gap-2">
          <TextInput aria-label={threadId ? "Write a reply" : "Write a message"} placeholder={threadId ? "Write a reply…" : "Write a message…"} placeholderTextColor={ICON_MUTED} multiline maxLength={MESSAGE_LIMIT} editable={!send.isPending} value={body} onChangeText={changeBody} className="max-h-36 min-h-12 flex-1 border border-border bg-surface px-4 py-3 text-base text-ink outline-none placeholder:text-grey-450 focus:border-black-500"/>
          <button role="button" aria-label={threadId ? "Send reply" : "Send message"} aria-disabled={!isOnline || !isSendableMessage(body) || send.isPending} aria-busy={send.isPending} disabled={!isOnline || !isSendableMessage(body) || send.isPending} onClick={() => { void submit(); }} className="h-12 w-12 bg-primary-500 disabled:bg-grey-300" type="button">
            {send.isPending ? <Spinner tone="current"/> : <Ionicons name="arrow-up" size={24} color={ICON_INVERSE}/>}
          </button>
        </div>
      </div> : undefined}>
      {denied ? <div className="field-stack gap-4 py-12"><Text variant="heading" weight="semibold" className="text-lg">Conversation unavailable</Text><Text tone="secondary">{isOnline ? "This conversation is no longer available to your account." : "Connect to verify conversation membership and load messages."}</Text><Button onPress={() => router.replace("/(tabs)/messages")}>Back to messages</Button></div> : <>
        {channel.data?.archivedAt ? <Text tone="secondary" className="pb-3 text-sm">Archived conversation · Read only</Text> : null}
        {query.error || channel.error || root.error ? <div className="field-stack gap-2 pb-3"><Text tone="secondary" className="text-xs">Couldn’t refresh this conversation. Showing saved messages.</Text><Button variant="secondary" onPress={() => {
                    void query.refetch();
                    void channel.refetch();
                    if (threadId)
                        void root.refetch();
                }}>Try again</Button></div> : null}
        <FlatList ref={list} data={reversed} inverted keyExtractor={messageKey} renderItem={renderMessage} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ ...{ paddingTop: 12, paddingBottom: 12 } }} maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 60 }} onContentSizeChange={() => {
                // Wait for the new row's layout; scrolling before React commits leaves it below the viewport on iOS.
                if (scrollAfterSend.current) {
                    scrollAfterSend.current = false;
                    list.current?.scrollToOffset({ offset: 0, animated: false });
                }
            }} onScroll={(event) => setAtLatest(event.nativeEvent.contentOffset.y < 60)} scrollEventThrottle={100} ListEmptyComponent={<div className="field-stack items-center gap-3 py-10">{query.isPending || channel.isPending ? <Spinner /> : <><Text variant="heading" weight="semibold" className="text-lg">{threadId ? "No replies yet" : "Start the conversation"}</Text><Text tone="secondary" className="text-center text-sm">{!isOnline ? "Connect to load messages. Your saved draft will stay here." : "Share an update with your team."}</Text></>}</div>} ListFooterComponent={<div className="field-stack">
            {threadId && root.data ? <MessageBubble message={root.data} ownerId={storageOwnerId}/> : null}
            {!threadId && !exhausted && newest.length === MESSAGE_PAGE_SIZE ? <div className="field-stack pb-4"><Button variant="secondary" loading={loadingOlder} disabled={!isOnline} onPress={() => { void loadOlder(); }}>Load older messages</Button></div> : null}
            {historyError ? <Text tone="danger" className="pb-4 text-sm">{historyError}</Text> : null}
          </div>}/>
        {!atLatest ? <Button variant="secondary" onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })}>Latest messages</Button> : null}
      </>}
    </Page>);
}
