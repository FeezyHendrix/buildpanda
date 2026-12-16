import type { ComponentType, ReactNode } from "react";
import { router } from "@/navigation";
import { Button, EmptyState, Spinner } from "@/components/atoms";
import { Page } from "./page";
import { useProjectAccess } from "@/lib/project-access-provider";
import { refreshProjectAccess } from "@/lib/project-access-store";
import { useModuleFlags } from "@/lib/module-flags";
import { routePermission } from "@/lib/mobile-routes";
import type { AccessRequirement } from "@/lib/access-requirement";
export function PermissionGate({ permission, when = true, children }: {
    permission: AccessRequirement;
    when?: boolean;
    children: ReactNode;
}) {
    const { allows } = useProjectAccess();
    return when && allows(permission) ? children : null;
}
export function AccessUnavailable() {
    const { status } = useProjectAccess();
    return <Page title="Project access" showSync={false}>
    {status === "loading" ? <Spinner /> : null}
    {status === "loading" ? null : <EmptyState icon="lock-closed-outline" title={status === "ready" ? "You do not have permission to open this view." : "Connect to verify your project permissions."} description={status === "ready" ? undefined : "Offline access lasts up to 24 hours after verification."}/>}
    <Button onPress={() => { void refreshProjectAccess(); }}>Refresh access</Button>
    <Button variant="ghost" onPress={() => router.replace("/select-project")}>Choose a project</Button>
    <Button variant="ghost" onPress={() => router.replace("/(tabs)/account")}>Account</Button>
  </Page>;
}
export function ModuleOff() {
    return <Page title="Switched off" onBack={() => router.replace("/(tabs)/overview")}>
    <EmptyState icon="lock-closed-outline" title="This tool is switched off" description="BuildPanda has turned it off for now. Anything you saved stays on this device."/>
  </Page>;
}
/** The child never mounts (or reads its cache) until the route is authorized. */
export function withProjectPermission(Screen: ComponentType, path: string) {
    const policy = routePermission(path);
    return function ProtectedScreen() {
        const { allows, generation } = useProjectAccess();
        const { isOn } = useModuleFlags();
        if (!allows(policy))
            return <AccessUnavailable />;
        if (!isOn(path === "/(tabs)" ? "/files" : path))
            return <ModuleOff />;
        return <Screen key={generation}/>;
    };
}
