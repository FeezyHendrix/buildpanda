import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "@/components/atoms/avatar";
import { GlobalSearch } from "@/components/molecules/global-search";
import { NotificationsMenu } from "@/components/molecules/notifications-menu";
import { cn } from "@/lib/utils";
import logo from "@/assets/images/logo.svg";

interface NavbarUser {
  name: string;
  avatarUrl?: string | null;
}

type NavbarProps = {
  notificationCount?: number;
  showNotifications?: boolean;
  showLogo?: boolean;
  sticky?: boolean;
  searchPlaceholder?: string;
  leadingSlot?: ReactNode;
  centerSlot?: ReactNode;
  // Either is optional: a slim topbar (e.g. when the user lives in a sidebar)
  // can render with neither, leaving just search + notifications.
  userSlot?: ReactNode;
  user?: NavbarUser;
  className?: string;
};

function Navbar({
  user,
  notificationCount,
  showNotifications = true,
  showLogo = false,
  sticky = false,
  searchPlaceholder = "Search Build Panda",
  leadingSlot,
  centerSlot,
  userSlot,
  className,
}: NavbarProps) {
  return (
    <nav
      className={cn(
        "flex h-16 items-stretch justify-between border-b border-[#F6F6F6] bg-white px-4",
        "lg:grid lg:grid-cols-3 lg:px-8",
        sticky && "sticky top-0 z-40",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {showLogo && (
          <Link to="/" className="shrink-0">
            <img src={logo} alt="BuildPanda" className="h-8 lg:h-9" />
          </Link>
        )}
        {leadingSlot && (
          <>
            {showLogo && (
              <span
                className="hidden h-6 w-px shrink-0 bg-gray-200 sm:block"
                aria-hidden="true"
              />
            )}
            <div className="flex min-w-0 items-center">{leadingSlot}</div>
          </>
        )}
      </div>

      {/* Center — tab nav when provided, otherwise search */}
      <div className="hidden lg:flex lg:justify-center">
        {centerSlot ?? (
          <div className="flex items-center">
            <GlobalSearch className="w-72" placeholder={searchPlaceholder} />
          </div>
        )}
      </div>

      <div className="flex items-center justify-end">
        <div className="flex items-center gap-2 rounded-full p-1.5">
          {showNotifications && (
            <NotificationsMenu count={notificationCount} />
          )}
          {userSlot ??
            (user ? (
              <Avatar name={user.name} src={user.avatarUrl} size="sm" />
            ) : null)}
        </div>
      </div>
    </nav>
  );
}

Navbar.displayName = "Navbar";

export default Navbar;
export { Navbar, type NavbarProps, type NavbarUser };
