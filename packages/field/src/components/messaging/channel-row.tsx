import Ionicons from "@/components/atoms/icon";
import { router } from "@/navigation";
import { memo } from "react";
import type { Channel } from "@/api/messaging";
import { ListRow } from "@/components/molecules/list-row";
import { ICON_MUTED } from "@/constants/colors";
import { useChannelMembers } from "@/hooks/use-messaging";
import { conversationName } from "@/lib/messaging";
export const ChannelRow = memo(function ChannelRow({ channel, ownerId }: {
    channel: Channel;
    ownerId: string | undefined;
}) {
    const direct = channel.type === "dm" || channel.type === "group_dm";
    const members = useChannelMembers(channel.id, direct);
    const name = conversationName(channel, members.data ?? [], ownerId);
    const detail = channel.topic || (direct ? "Direct message" : channel.type === "org" ? "Workspace conversation" : "Project conversation");
    return (<ListRow
        aria-label={`Open ${name}${channel.unreadCount ? `, ${channel.unreadCount} unread` : ""}`}
        onPress={() => router.push({ pathname: "/messages/[id]", params: { id: channel.id } })}
        title={direct ? name : <><span className="text-ink-muted">#</span> {name}</>}
        titleClassName={channel.unreadCount ? "font-bold" : undefined}
        meta={detail}
        trailing={<span className="flex items-center gap-2">
            {channel.muted ? <Ionicons name="notifications-off-outline" size={18} color={ICON_MUTED}/> : null}
            {channel.unreadCount > 0 ? <span className="min-w-6 rounded-full bg-primary-500 px-2 text-center text-sm font-semibold leading-6 text-white">{channel.unreadCount > 99 ? "99+" : channel.unreadCount}</span> : null}
        </span>}
    />);
});
