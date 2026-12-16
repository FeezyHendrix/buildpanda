import {useMessagingChannels} from '@/hooks/use-messaging';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { Redirect, router } from '@/navigation';
import { useAuthGate } from '@/lib/use-auth-gate';
import { useFieldSession } from '@/lib/field-session';
import { useProjectAccess } from '@/lib/project-access-provider';
import { routePermission } from '@/lib/mobile-routes';
import { useModuleFlags } from '@/lib/module-flags';
import { captureAccess } from '@/lib/feature-access';
import { AccessUnavailable, PermissionGate } from '@/components/molecules/permission-gate';
import { VoiceCaptureSheet } from '@/components/molecules/voice-capture-sheet';
import { ConnectionBanner } from '@/components/molecules/connection-banner';
import Icon from '@/components/atoms/icon';
const tabs = [
    { path: 'overview', title: 'Home', icon: 'home-outline', activeIcon: 'home' },
    { path: 'tools', title: 'Tools', icon: 'grid-outline', activeIcon: 'grid' },
    { path: 'files', title: 'Files', icon: 'folder-outline', activeIcon: 'folder' },
    { path: 'messages', title: 'Messages', icon: 'chatbubble-outline', activeIcon: 'chatbubble' },
] as const;
function TabLink({ tab, unread }: { tab: typeof tabs[number]; unread: number }) {
    return (<NavLink to={`/${tab.path}`} className="relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-ink-muted active:bg-surface-alt aria-[current=page]:text-primary-500">
      {({ isActive }) => (<>
          <Icon name={isActive ? tab.activeIcon : tab.icon} size={25}/>
          {tab.title}
          {tab.path === 'messages' && unread > 0 ? <span aria-label={`${unread} unread messages`} className="absolute left-1/2 top-2 ml-1.5 min-w-5 rounded-full border-2 border-surface bg-primary-500 px-1 text-center text-2xs font-bold leading-4 text-white">{unread > 99 ? '99+' : unread}</span> : null}
        </>)}
    </NavLink>);
}
export default function TabsLayout() {
    const { user, isResolving } = useAuthGate();
    const { projectId, isReady } = useFieldSession();
    const { allows } = useProjectAccess();
    const { isOn } = useModuleFlags();
    const {unread}=useMessagingChannels();
    const { pathname } = useLocation();
    const [recording, setRecording] = useState(false);
    if (isResolving || !isReady)
        return null;
    if (!user || !projectId)
        return <Redirect href="/"/>;
    return <div className="field-stack flex min-h-0 flex-1 flex-col">{pathname === '/account' ? <Outlet /> : (allows(routePermission(pathname === '/files' ? 'index' : pathname)) ? <Outlet /> : <AccessUnavailable />)}<nav aria-label="Field tools" className="flex shrink-0 flex-row border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">{tabs.slice(0, 2).filter(tab => allows(routePermission(tab.path)) && isOn(tab.path)).map(tab => <TabLink key={tab.path} tab={tab} unread={unread}/>)}{allows(captureAccess) && isOn('/capture') ? <button type="button" aria-label="Capture a site record" onClick={() => setRecording(true)} className="mx-1 my-1.5 h-[52px] w-14 bg-primary-500 text-white active:bg-primary-800"><Icon name="mic" size={26}/></button> : null}{tabs.slice(2).filter(tab => allows(routePermission(tab.path === 'files' ? 'index' : tab.path)) && isOn(tab.path)).map(tab => <TabLink key={tab.path} tab={tab} unread={unread}/>)}</nav><ConnectionBanner /><PermissionGate permission={captureAccess}><VoiceCaptureSheet visible={recording} onClose={() => setRecording(false)} onRecorded={result => { setRecording(false); router.push(`/capture?uri=${encodeURIComponent(result.uri)}&seconds=${result.durationSeconds}`); }}/></PermissionGate></div>;
}
