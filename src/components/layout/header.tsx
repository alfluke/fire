"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Package } from "lucide-react";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function AppHeader() {
  const pathname = usePathname();

  return (
    <header className="border-b bg-card">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8">
        <Link href="/" className="flex items-center gap-2 font-bold text-lg">
          <Package className="h-6 w-6 text-primary" />
          <span>{APP_NAME}</span>
        </Link>
        <nav className="flex items-center gap-4 text-sm font-medium">
          <Link
            href="/"
            className={cn(
              "text-muted-foreground transition-colors hover:text-foreground",
              pathname === "/" && "text-foreground"
            )}
          >
            Playground
          </Link>
          <Link
            href="/docs"
            className={cn(
              "text-muted-foreground transition-colors hover:text-foreground",
              pathname === "/docs" && "text-foreground"
            )}
          >
            Docs
          </Link>
        </nav>
      </div>
    </header>
  );
}
