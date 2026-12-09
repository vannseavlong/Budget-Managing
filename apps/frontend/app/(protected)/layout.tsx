import { ProtectedRoute } from '@/components/common/ProtectedRoute';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { Appbar } from '@/components/layout/Appbar';
import { ClientOnly } from '@/components/common/ClientOnly';
import { PeriodProvider } from '@/components/providers/period-provider';
import { RecurringRunner } from '@/components/recurring/RecurringRunner';

/**
 * Mobile-first app shell.
 *
 * One tree for every screen size (pages are mounted once, not once per
 * breakpoint). On mobile the document itself scrolls so the browser chrome
 * can collapse, the top bar is sticky and the bottom nav is fixed with
 * safe-area padding. From `md` up a sticky sidebar replaces both bars.
 */
export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute>
      {/* Creates due recurring transactions once per session */}
      <RecurringRunner />
      <div className="min-h-dvh bg-background md:flex">
        {/* Desktop / tablet sidebar */}
        <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:shrink-0">
          <ClientOnly
            fallback={
              <div className="w-56 lg:w-64 bg-card border-r">
                <div className="flex h-16 items-center px-6">
                  <div className="flex items-center space-x-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary"></div>
                    <span className="text-lg font-semibold text-foreground">
                      Money Manager
                    </span>
                  </div>
                </div>
              </div>
            }
          >
            <Sidebar />
          </ClientOnly>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile top bar */}
          <ClientOnly>
            <Topbar />
          </ClientOnly>

          {/* Leave room for the fixed bottom nav (+ iOS home indicator) */}
          <main className="flex-1 bg-background pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
            {/* One period shared by Tracker and Dashboard */}
            <PeriodProvider>{children}</PeriodProvider>
          </main>
        </div>

        {/* Mobile bottom navigation */}
        <ClientOnly>
          <Appbar />
        </ClientOnly>
      </div>
    </ProtectedRoute>
  );
}
