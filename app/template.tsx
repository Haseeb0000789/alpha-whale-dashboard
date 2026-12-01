// app/template.tsx
// Re-mounts on every top-level route change → subtle fade/slide-in per page.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-fade-up">{children}</div>;
}
