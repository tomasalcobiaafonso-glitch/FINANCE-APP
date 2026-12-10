import { Sidebar } from "@/components/sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-10 lg:py-8">{children}</main>
    </div>
  );
}
