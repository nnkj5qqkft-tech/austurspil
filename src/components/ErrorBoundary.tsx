import { Component, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface Props { children: ReactNode; label?: string }
interface State { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('[Austurspil]', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center" role="alert">
        <div className="mb-4 grid h-12 w-12 place-items-center cut cut-sm border border-crimson/50 bg-crimson/10 font-display text-xl font-extrabold italic text-crimson">!</div>
        <h2 className="title-brand text-xl text-fg">{this.props.label ?? 'This screen'} hit a snag</h2>
        <p className="mt-2 text-sm text-fg-muted">Something went wrong while rendering. Your saved progress is safe.</p>
        <pre className="mt-4 max-w-full overflow-x-auto rounded-lg bg-ink-850 px-3 py-2 text-left font-mono text-xs text-fg-faint">{this.state.error.message}</pre>
        <div className="mt-6 flex gap-2">
          <button className="btn-primary" onClick={() => this.setState({ error: null })}>Try again</button>
          <Link className="btn-ghost" to="/" onClick={() => this.setState({ error: null })}>Back to lobby</Link>
        </div>
      </div>
    );
  }
}
