import { useRouteError } from "react-router-dom";
import { ErrorFallback } from "@/components/atoms/error-fallback";

/** What a route shows when it throws: the app's error screen, with a reload. */
export function RouterErrorPage() {
  const routeError = useRouteError();
  const error =
    routeError instanceof Error
      ? routeError
      : new Error(
          typeof (routeError as { statusText?: string; message?: string })?.statusText === "string"
            ? (routeError as { statusText: string }).statusText
            : typeof (routeError as { message?: string })?.message === "string"
              ? (routeError as { message: string }).message
              : "An unexpected error occurred",
        );
  return <ErrorFallback error={error} reset={() => window.location.reload()} />;
}
RouterErrorPage.displayName = "RouterErrorPage";
