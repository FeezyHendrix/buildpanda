import { useRef, type ComponentType, type ReactNode } from "react";
import { router } from "@/navigation";
import { Button, EmptyState, Spinner } from "@/components/atoms";
import { Page } from "./page";
import { useProjectAccess } from "@/lib/project-access-provider";
import { accessFingerprint } from "@/lib/access-policy";
import { refreshProjectAccess } from "@/lib/project-access-store";
import { useModuleFlags } from "@/lib/module-flags";
import { routePermission } from "@/lib/mobile-routes";
import type { AccessRequirement } from "@/lib/access-requirement";
export function PermissionGate({ permission, when = true, children }: {
    permission: AccessRequirement;
    when?: boolean;
    children: ReactNode;
}) {
    const { allows, status } = useProjectAccess();
    const shown = useRef(false);
    // A recheck hides the whole route (RouteGate), so what is being typed here can wait for the answer.
    shown.current = when && (allows(permission) || (shown.current && status === "loading"));
    return shown.current ? children : null;
}
/**
 * Permissions are checked again each time the connection or the person comes back. Until the
 * answer arrives the route is hidden, not thrown away, so a half-filled form survives.
 */
export function RouteGate({ path, children }: {
    path: string;
    children: ReactNode;
}) {
    const { allows, status } = useProjectAccess();
    const opened = useRef(false);
    const allowed = allows(routePermission(path));
    opened.current = allowed || (opened.current && status === "loading");
    if (!opened.current)
        return <AccessUnavailable />;
    return <>
    <div className={allowed ? "contents" : "hidden"}>{children}</div>
    {allowed ? null : <div className="field-stack flex-1 items-center justify-center"><Spinner /></div>}
  </>;
}
export function AccessUnavailable() {
    const { status } = useProjectAccess();
    return <Page title="Project access" showSync={false}>
    {status === "loading" ? <Spinner /> : null}
    {status === "loading" ? null : <EmptyState icon="lock-closed-outline" title={status === "ready" ? "You do not have permission to open this view." : "Connect to verify your project permissions."} description={status === "ready" ? undefined : "Check your connection. This opens on its own when it returns."}/>}
    <Button onPress={() => { void refreshProjectAccess(); }}>Refresh access</Button>
    <Button variant="ghost" onPress={() => router.replace("/select-project")}>Choose a project</Button>
    <Button variant="ghost" onPress={() => router.replace("/(tabs)/account")}>Account</Button>
  </Page>;
}
export function ModuleOff() {
    return <Page title="Switched off" onBack={() => router.replace("/(tabs)/overview")}>
    <EmptyState icon="lock-closed-outline" title="This tool is switched off" description="BuildPanda has turned it off for now."/>
  </Page>;
}
const FORM_PATH = /\/(new|edit|upload|deliver|log-activity|fill|capture)(\/|$)/;
/**
 * The child never mounts (or reads its cache) until the route is authorized. After a recheck it
 * starts again with fresh data, unless it is a form or somebody typed in it and their grants are the same.
 */
export function withProjectPermission(Screen: ComponentType, path: string) {
    const policy = routePermission(path);
    return function ProtectedScreen() {
        const { allows, generation, status, snapshot } = useProjectAccess();
        const { isOn } = useModuleFlags();
        const typed = useRef(false);
        const held = useRef<{ generation: number; grants: string } | null>(null);
        if (snapshot && allows(policy)) {
            const grants = accessFingerprint(snapshot);
            const keep = held.current?.grants === grants && (typed.current || FORM_PATH.test(path));
            if (!held.current || (held.current.generation !== generation && !keep)) {
                held.current = { generation, grants };
                typed.current = false;
            }
        }
        else if (status !== "loading")
            held.current = null;
        if (!held.current)
            return <AccessUnavailable />;
        if (!isOn(path === "/(tabs)" ? "/files" : path))
            return <ModuleOff />;
        return <div className="contents" onInput={(event) => { if ((event.target as HTMLInputElement).type !== "search")
            typed.current = true; }}><Screen key={held.current.generation}/></div>;
    };
}
