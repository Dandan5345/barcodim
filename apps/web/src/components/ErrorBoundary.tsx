import { Component, type ErrorInfo, type ReactNode } from "react";

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    void error;
    void info; /* Production telemetry can be connected here. */
  }
  override render() {
    if (this.state.failed)
      return (
        <main className="center-page">
          <h1>משהו השתבש</h1>
          <p>רעננו את העמוד ונסו שוב.</p>
          <button className="button primary" onClick={() => location.reload()}>
            רענון
          </button>
        </main>
      );
    return this.props.children;
  }
}
