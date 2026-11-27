import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <div className="title-brand text-metal text-7xl opacity-40">404</div>
      <h1 className="title-brand mt-4 text-xl text-fg">Lost in the fjords</h1>
      <p className="mt-2 text-sm text-fg-muted">That page doesn&apos;t exist. Head back to the lobby.</p>
      <Link to="/" className="btn-primary mt-6">Back to lobby</Link>
    </div>
  );
}
